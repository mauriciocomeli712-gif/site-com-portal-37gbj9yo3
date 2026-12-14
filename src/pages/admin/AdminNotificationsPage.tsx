import { Mail, RotateCcw } from 'lucide-react'
import { AdminPage } from '@/components/AdminPage'
import { ErroTela } from '@/components/ErroTela'
import { ListaCarregando, ListaErro } from '@/components/EstadoDados'
import { dataHoraBR } from '@/lib/format'
import { useSolar } from '@/store/SolarStore'
import { useColecoes } from '@/store/use-colecoes'

export default function AdminNotificationsPage() {
  const { banco, notificarDocumento } = useSolar()
  // fila de envios + documentos (botão de reenvio usa o primeiro)
  const { status, mensagemErro, tentarNovamente } = useColecoes(['notificacoes', 'documentos'])
  const abrir = (destinatario: string, assunto: string, corpo: string) =>
    window.open(
      `mailto:${encodeURIComponent(destinatario)}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo)}`,
      '_blank',
      'noopener,noreferrer',
    )
  return (
    <AdminPage
      titulo="Notificações por e-mail"
      subtitulo="Fila persistente de envios pretendidos. O navegador abre um mailto pré-formatado; não há envio automático sem servidor."
      acao={
        status === 'pronto' &&
        banco.documentos[0] && (
          <button
            onClick={() => void notificarDocumento(banco.documentos[0].id, 'manual')}
            className="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold"
          >
            <Mail className="h-4 w-4" />
            Notificar gestor por e-mail
          </button>
        )
      }
    >
      {status !== 'pronto' && (
        <div className="mb-5">
          {status === 'carregando' ? (
            <ListaCarregando linhas={5} />
          ) : (
            <ListaErro mensagem={mensagemErro} tentarNovamente={tentarNovamente} />
          )}
        </div>
      )}
      {status === 'pronto' && (
        <ErroTela onTentarNovamente={tentarNovamente}>
          <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-800">
            <strong>Funcionamento transparente:</strong> cada criação e mudança de status gera um
            registro abaixo. O mailto solicita ao aplicativo de e-mail do dispositivo que prepare a
            mensagem; o envio final depende da confirmação do usuário.
          </div>
          <section className="surface overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Data</th>
                    <th className="px-4 py-3">Documento</th>
                    <th className="px-4 py-3">Evento</th>
                    <th className="px-4 py-3">Destinatário</th>
                    <th className="px-4 py-3">Assunto</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {(banco.notificacoes ?? []).map((notificacao) => {
                    // registro malformado: pula com aviso no console em vez de crashar a tela
                    if (!notificacao?.id) {
                      console.warn('[Notificações] registro malformado ignorado:', notificacao)
                      return null
                    }
                    const evento = String(notificacao.tipoEvento ?? '').replace('_', ' ')
                    return (
                      <tr key={notificacao.id} className="border-t">
                        <td className="px-4 py-3 whitespace-nowrap">
                          {dataHoraBR(notificacao.data ?? 0)}
                        </td>
                        <td className="px-4 py-3 font-bold text-brand">
                          {notificacao.documentoNumero ?? '—'}
                        </td>
                        <td className="px-4 py-3 capitalize">{evento || '—'}</td>
                        <td className="px-4 py-3">{notificacao.destinatario ?? '—'}</td>
                        <td className="px-4 py-3">{notificacao.assunto ?? '—'}</td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700">
                            {notificacao.status ?? '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() =>
                              abrir(
                                String(notificacao.destinatario ?? ''),
                                String(notificacao.assunto ?? ''),
                                String(notificacao.corpo ?? ''),
                              )
                            }
                            className="flex items-center gap-1 text-xs font-bold text-accent"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reabrir e-mail
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                  {!(banco.notificacoes ?? []).length && (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-400">
                        Nenhuma notificação registrada.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </ErroTela>
      )}
    </AdminPage>
  )
}
