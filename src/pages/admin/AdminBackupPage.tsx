import { useState } from 'react'
import { AlertTriangle, Download } from 'lucide-react'
import { AdminPage } from '@/components/AdminPage'
import { downloadTexto } from '@/lib/format'
import { useSolar } from '@/store/SolarStore'
import { useColecoes } from '@/store/use-colecoes'

export default function AdminBackupPage() {
  const { banco } = useSolar()
  // backup exporta TUDO: todas as secundárias sob demanda antes do resumo
  useColecoes([
    'clientes',
    'condicoes',
    'documentos',
    'notificacoes',
    'avisos',
    'leads',
    'politicas',
  ])
  const [mensagem, setMensagem] = useState('')

  const exportar = () => {
    try {
      downloadTexto(
        JSON.stringify(banco, null, 2),
        `solar-backup-${new Date().toISOString().slice(0, 10)}.json`,
        'application/json',
      )
      setMensagem('Backup exportado com sucesso.')
    } catch (e) {
      setMensagem(`Falha na exportação: ${e instanceof Error ? e.message : 'erro desconhecido'}`)
    }
  }

  return (
    <AdminPage
      titulo="Backup da base"
      subtitulo="Exporte todos os dados do portal (produtos, clientes, documentos, configurações) em JSON."
    >
      <div className="grid gap-5 md:grid-cols-2">
        <section className="surface p-6">
          <Download className="h-9 w-9 text-accent" />
          <h2 className="mt-5 text-xl font-bold text-brand">Exportar base completa</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Inclui produtos, clientes, vendedores, políticas, tabelas, documentos, notificações,
            avisos, leads, configurações e sequências.
          </p>
          <button onClick={exportar} className="btn-accent mt-6 w-full rounded-lg py-3 font-bold">
            Baixar arquivo JSON
          </button>
        </section>
        <section className="surface p-6">
          <AlertTriangle className="h-9 w-9 text-amber-500" />
          <h2 className="mt-5 text-xl font-bold text-brand">Sobre a restauração</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Com o banco Skip Cloud, a base vive no servidor e é restaurada pelos administradores do
            PocketBase (coleção a coleção). Use o JSON exportado aqui como referência de conteúdo.
          </p>
        </section>
      </div>
      {mensagem && (
        <div className="mt-5 rounded-lg border bg-white px-4 py-3 text-sm">{mensagem}</div>
      )}
      <section className="surface mt-5 p-6">
        <h2 className="font-bold text-brand">Resumo da base atual</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['Produtos', banco.produtos.length],
            ['Clientes', banco.clientes.length],
            ['Vendedores', banco.vendedores.length],
            ['Documentos', banco.documentos.length],
            ['Notificações', banco.notificacoes.length],
            ['Avisos', banco.avisos.length],
          ].map(([rotulo, valor]) => (
            <div key={rotulo} className="rounded-lg bg-slate-50 p-4">
              <p className="text-xs text-slate-400">{rotulo}</p>
              <strong className="mt-1 block text-xl text-brand">{valor}</strong>
            </div>
          ))}
        </div>
      </section>
    </AdminPage>
  )
}
