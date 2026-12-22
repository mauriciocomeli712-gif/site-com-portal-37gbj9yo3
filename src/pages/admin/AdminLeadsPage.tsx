import { useEffect, useState } from 'react'
import { AdminPage } from '@/components/AdminPage'
import { ListaCarregando, ListaErro } from '@/components/EstadoDados'
import { dataHoraBR } from '@/lib/format'
import pb from '@/lib/pocketbase/client'
import { getErrorMessage } from '@/lib/pocketbase/errors'

/** Registro da coleção leads como vem do PocketBase (somente leitura). */
interface LeadRegistro {
  id: string
  data?: string
  created?: string
  nome?: string
  empresa?: string
  telefone?: string
  email?: string
  mensagem?: string
  produtoCodigo?: string
  status?: string
}

const ROTULOS_STATUS: Record<string, string> = {
  novo: 'Novo',
  em_contato: 'Em contato',
  convertido: 'Convertido',
}

type Estado =
  | { situacao: 'carregando' }
  | { situacao: 'erro'; mensagem: string }
  | { situacao: 'pronto'; leads: LeadRegistro[] }

export default function AdminLeadsPage() {
  const [estado, setEstado] = useState<Estado>({ situacao: 'carregando' })
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    let cancelado = false
    setEstado({ situacao: 'carregando' })
    pb.collection('leads')
      .getFullList<LeadRegistro>({ sort: '-created' })
      .then((registros) => {
        if (!cancelado) setEstado({ situacao: 'pronto', leads: registros })
      })
      .catch((erro: unknown) => {
        if (!cancelado)
          setEstado({
            situacao: 'erro',
            mensagem: getErrorMessage(erro) || 'Não foi possível carregar os leads.',
          })
      })
    return () => {
      cancelado = true
    }
  }, [tentativa])

  return (
    <AdminPage
      titulo="Leads"
      subtitulo="Solicitações de orçamento recebidas pelo site, da mais recente para a mais antiga. Somente leitura."
    >
      {estado.situacao === 'carregando' && <ListaCarregando linhas={5} />}
      {estado.situacao === 'erro' && (
        <ListaErro mensagem={estado.mensagem} tentarNovamente={() => setTentativa((t) => t + 1)} />
      )}
      {estado.situacao === 'pronto' && (
        <section className="surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Data</th>
                  <th className="px-4 py-3">Nome</th>
                  <th className="px-4 py-3">Contato</th>
                  <th className="px-4 py-3">Mensagem</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {estado.leads.map((lead) => (
                  <tr key={lead.id} className="border-t align-top">
                    <td className="px-4 py-3 whitespace-nowrap">
                      {dataHoraBR(lead.data || lead.created || '')}
                    </td>
                    <td className="px-4 py-3 font-bold text-brand">
                      {lead.nome || '—'}
                      {lead.empresa && (
                        <span className="block text-xs font-normal text-slate-500">
                          {lead.empresa}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {lead.telefone && <span className="block">{lead.telefone}</span>}
                      {lead.email && <span className="block">{lead.email}</span>}
                      {!lead.telefone && !lead.email && '—'}
                    </td>
                    <td className="max-w-md whitespace-pre-line px-4 py-3">
                      {lead.mensagem || '—'}
                      {lead.produtoCodigo && (
                        <span className="mt-1 block text-xs text-slate-500">
                          Produto: {lead.produtoCodigo}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700">
                        {ROTULOS_STATUS[lead.status ?? ''] ?? lead.status ?? '—'}
                      </span>
                    </td>
                  </tr>
                ))}
                {estado.leads.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-400">
                      Nenhum lead recebido ainda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </AdminPage>
  )
}
