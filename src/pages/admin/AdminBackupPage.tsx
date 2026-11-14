import { useRef, useState } from 'react'
import { AlertTriangle, Download, RefreshCcw, Upload } from 'lucide-react'
import { AdminPage } from '@/components/AdminPage'
import { dataHoraBR, downloadTexto } from '@/lib/format'
import { useSolar } from '@/store/SolarStore'
import type { SolarDatabase } from '@/types'

export default function AdminBackupPage() {
  const { banco, definirBanco, restaurarDemo } = useSolar()
  const [mensagem, setMensagem] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  const exportar = () =>
    downloadTexto(
      JSON.stringify(banco, null, 2),
      `solar-backup-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json',
    )
  const importar = async (arquivo: File) => {
    try {
      const dados = JSON.parse(await arquivo.text()) as SolarDatabase
      const obrigatorios = [
        'produtos',
        'clientes',
        'vendedores',
        'documentos',
        'configuracoes',
        'tabelas',
      ]
      if (
        typeof dados !== 'object' ||
        obrigatorios.some((campo) => !(campo in dados)) ||
        !Array.isArray(dados.produtos)
      )
        throw new Error('Estrutura obrigatória ausente.')
      if (
        !window.confirm(
          `Importar backup com ${dados.produtos.length} produtos e ${dados.documentos.length} documentos? A base atual será substituída.`,
        )
      )
        return
      definirBanco(dados)
      setMensagem('Backup importado e validado com sucesso.')
    } catch (e) {
      setMensagem(`Falha na importação: ${e instanceof Error ? e.message : 'JSON inválido'}`)
    } finally {
      if (ref.current) ref.current.value = ''
    }
  }
  const restaurar = () => {
    if (
      !window.confirm(
        'Restaurar todos os dados de demonstração? As alterações locais serão perdidas e a sessão será encerrada.',
      )
    )
      return
    restaurarDemo()
  }
  return (
    <AdminPage
      titulo="Backup da base local"
      subtitulo="Exporte ou restaure todos os dados estruturados do navegador em JSON versionado."
    >
      <div className="grid gap-5 md:grid-cols-2">
        <section className="surface p-6">
          <Download className="h-9 w-9 text-accent" />
          <h2 className="mt-5 text-xl font-bold text-brand">Exportar base completa</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Inclui produtos, clientes, vendedores, políticas, tabelas, documentos, notificações,
            leads, configurações e sequências.
          </p>
          <button onClick={exportar} className="btn-accent mt-6 w-full rounded-lg py-3 font-bold">
            Baixar arquivo JSON
          </button>
        </section>
        <section className="surface p-6">
          <Upload className="h-9 w-9 text-accent" />
          <h2 className="mt-5 text-xl font-bold text-brand">Importar backup</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            O arquivo é validado antes da substituição. Uma confirmação explícita protege contra
            perda acidental.
          </p>
          <label className="mt-6 flex cursor-pointer justify-center rounded-lg border-2 border-dashed px-4 py-3 font-bold text-brand hover:bg-slate-50">
            Selecionar arquivo JSON
            <input
              ref={ref}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])}
            />
          </label>
        </section>
      </div>
      {mensagem && (
        <div className="mt-5 rounded-lg border bg-white px-4 py-3 text-sm">{mensagem}</div>
      )}
      <section className="surface mt-5 p-6">
        <h2 className="font-bold text-brand">Resumo da base atual</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['Schema', `v${banco.schemaVersion}`],
            ['Produtos', banco.produtos.length],
            ['Clientes', banco.clientes.length],
            ['Vendedores', banco.vendedores.length],
            ['Documentos', banco.documentos.length],
            ['Notificações', banco.notificacoes.length],
          ].map(([rotulo, valor]) => (
            <div key={rotulo} className="rounded-lg bg-slate-50 p-4">
              <p className="text-xs text-slate-400">{rotulo}</p>
              <strong className="mt-1 block text-xl text-brand">{valor}</strong>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-slate-400">
          Última atualização: {dataHoraBR(banco.atualizadoEm)}
        </p>
      </section>
      <section className="mt-5 rounded-lg border border-red-200 bg-red-50 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
            <div>
              <h2 className="font-bold text-red-800">Restaurar demonstração</h2>
              <p className="mt-1 text-sm text-red-700">
                Apaga as alterações locais e recarrega os dados iniciais.
              </p>
            </div>
          </div>
          <button
            onClick={restaurar}
            className="flex items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2.5 text-sm font-bold text-red-700"
          >
            <RefreshCcw className="h-4 w-4" />
            Restaurar dados
          </button>
        </div>
      </section>
    </AdminPage>
  )
}
