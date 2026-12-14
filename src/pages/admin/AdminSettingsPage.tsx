import { useState } from 'react'
import { ImageUp, Save } from 'lucide-react'
import { AdminPage } from '@/components/AdminPage'
import { SolarLogo } from '@/components/SolarLogo'
import { mascaraCep, mascaraDocumento, mascaraTelefone } from '@/lib/format'
import { useSolar } from '@/store/SolarStore'
import { useColecoes } from '@/store/use-colecoes'
import type { Configuracoes } from '@/types'

export default function AdminSettingsPage() {
  const { banco, atualizarBanco, salvarLogo } = useSolar()
  // singleton de configurações vem da fase 2 do boot; nenhuma secundária aqui
  const [config, setConfig] = useState<Configuracoes>(banco.configuracoes)
  const [salvo, setSalvo] = useState(false)
  const [erroLogo, setErroLogo] = useState('')
  const [enviandoLogo, setEnviandoLogo] = useState(false)
  const alterar = (campo: keyof Configuracoes, valor: string | number) =>
    setConfig((atual) => ({ ...atual, [campo]: valor }))
  /** A logo é enviada como arquivo nativo do PocketBase (campo file `logoArquivo`). */
  const carregarLogo = async (arquivo: File) => {
    setErroLogo('')
    setEnviandoLogo(true)
    try {
      await salvarLogo(arquivo)
      setSalvo(true)
      window.setTimeout(() => setSalvo(false), 3000)
    } catch (e) {
      setErroLogo(e instanceof Error ? e.message : 'Não foi possível enviar a logo.')
    } finally {
      setEnviandoLogo(false)
    }
  }
  const removerLogo = async () => {
    setErroLogo('')
    setEnviandoLogo(true)
    try {
      await salvarLogo(null)
      alterar('logo', undefined)
      setSalvo(true)
      window.setTimeout(() => setSalvo(false), 3000)
    } catch (e) {
      setErroLogo(e instanceof Error ? e.message : 'Não foi possível remover a logo.')
    } finally {
      setEnviandoLogo(false)
    }
  }
  const salvar = () => {
    if (!config.nomeFantasia || !config.emailGestor || !/^\S+@\S+\.\S+$/.test(config.emailGestor))
      return alert('Informe nome fantasia e e-mail válido do gestor.')
    atualizarBanco((rascunho) => {
      rascunho.configuracoes = config
    })
    setSalvo(true)
    window.setTimeout(() => setSalvo(false), 3000)
  }
  const campos = [
    ['Nome fantasia', 'nomeFantasia'],
    ['Razão social', 'razaoSocial'],
    ['CNPJ', 'cnpj'],
    ['Telefones', 'telefones'],
    ['WhatsApp institucional', 'whatsapp'],
    ['E-mail do gestor', 'emailGestor'],
    ['Endereço', 'endereco'],
    ['Número', 'numero'],
    ['Bairro', 'bairro'],
    ['Cidade', 'cidade'],
    ['UF', 'uf'],
    ['CEP', 'cep'],
    ['Instagram', 'instagram'],
    ['Facebook', 'facebook'],
  ] as const
  return (
    <AdminPage
      titulo="Configurações do site"
      subtitulo="Identidade, contatos e conteúdos públicos. Ao salvar, as alterações ficam reativas em todo o portal."
      acao={
        <button
          onClick={salvar}
          className="btn-accent flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-bold"
        >
          <Save className="h-4 w-4" />
          Salvar configurações
        </button>
      }
    >
      {salvo && (
        <div className="mb-5 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          Configurações salvas e aplicadas imediatamente ao site público.
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <section className="surface p-5">
            <h2 className="font-bold text-brand">Empresa e contatos</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {campos.map(([rotulo, campo]) => (
                <label
                  key={campo}
                  className={`text-sm font-semibold ${['razaoSocial', 'endereco'].includes(campo) ? 'sm:col-span-2' : ''}`}
                >
                  {rotulo}
                  <input
                    value={String(config[campo])}
                    onChange={(e) => {
                      let valor = e.target.value
                      if (campo === 'cnpj') valor = mascaraDocumento(valor)
                      if (campo === 'whatsapp') valor = mascaraTelefone(valor)
                      if (campo === 'cep') valor = mascaraCep(valor)
                      if (campo === 'uf') valor = valor.toUpperCase().slice(0, 2)
                      alterar(campo, valor)
                    }}
                    type={campo === 'emailGestor' ? 'email' : 'text'}
                    className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                  />
                </label>
              ))}
            </div>
          </section>
          <section className="surface p-5">
            <h2 className="font-bold text-brand">Conteúdo público</h2>
            <div className="mt-5 space-y-4">
              <label className="block text-sm font-semibold">
                Aviso da faixa superior
                <input
                  value={config.avisoTopo}
                  onChange={(e) => alterar('avisoTopo', e.target.value)}
                  className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                />
              </label>
              <label className="block text-sm font-semibold">
                Título do banner
                <input
                  value={config.heroTitulo}
                  onChange={(e) => alterar('heroTitulo', e.target.value)}
                  className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                />
              </label>
              <label className="block text-sm font-semibold">
                Subtítulo do banner
                <textarea
                  value={config.heroSubtitulo}
                  onChange={(e) => alterar('heroSubtitulo', e.target.value)}
                  rows={3}
                  className="mt-2 w-full rounded-lg border p-3 font-normal"
                />
              </label>
              <label className="block text-sm font-semibold">
                Texto do rodapé
                <textarea
                  value={config.textoRodape}
                  onChange={(e) => alterar('textoRodape', e.target.value)}
                  rows={3}
                  className="mt-2 w-full rounded-lg border p-3 font-normal"
                />
              </label>
            </div>
          </section>
          <section className="surface p-5">
            <h2 className="font-bold text-brand">Regras comerciais</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['Margem mínima (%)', 'margemMinima'],
                ['Piso de negociação (%)', 'pisoNegociacaoPercentual'],
                ['Limite bonificação (R$)', 'limiteBonificacao'],
                ['Dias sem compra', 'diasSemCompra'],
              ].map(([rotulo, campo]) => (
                <label key={campo} className="text-sm font-semibold">
                  {rotulo}
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={Number(config[campo as keyof Configuracoes])}
                    onChange={(e) => alterar(campo as keyof Configuracoes, Number(e.target.value))}
                    className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                  />
                </label>
              ))}
            </div>
          </section>
        </div>
        <aside className="space-y-5">
          <section className="surface p-5">
            <h2 className="font-bold text-brand">Logo da empresa</h2>
            <div className="mt-4 grid min-h-40 place-items-center rounded-lg border border-dashed bg-slate-50 p-5">
              <SolarLogo src={banco.configuracoes.logo} className="h-28 w-full" />
            </div>
            {erroLogo && (
              <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {erroLogo}
              </p>
            )}
            <label
              className={`mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-bold text-brand ${enviandoLogo ? 'pointer-events-none opacity-60' : ''}`}
            >
              <ImageUp className="h-4 w-4" />
              {enviandoLogo ? 'Enviando…' : 'Enviar nova logo'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/svg+xml,image/webp"
                className="sr-only"
                disabled={enviandoLogo}
                onChange={(e) => {
                  const arquivo = e.target.files?.[0]
                  e.target.value = ''
                  if (arquivo) void carregarLogo(arquivo)
                }}
              />
            </label>
            <button
              onClick={() => void removerLogo()}
              disabled={enviandoLogo}
              className="mt-2 w-full text-xs font-bold text-slate-500"
            >
              Usar logo Solar padrão
            </button>
          </section>
          <section className="surface p-5">
            <h2 className="font-bold text-brand">Cores da marca</h2>
            <div className="mt-4 space-y-4">
              <label className="flex items-center justify-between text-sm font-semibold">
                Primária{' '}
                <span className="flex items-center gap-2">
                  <input
                    type="color"
                    value={config.corPrimaria}
                    onChange={(e) => alterar('corPrimaria', e.target.value.toUpperCase())}
                    className="h-10 w-12 rounded border"
                  />
                  <code>{config.corPrimaria}</code>
                </span>
              </label>
              <label className="flex items-center justify-between text-sm font-semibold">
                Acento{' '}
                <span className="flex items-center gap-2">
                  <input
                    type="color"
                    value={config.corAcento}
                    onChange={(e) => alterar('corAcento', e.target.value.toUpperCase())}
                    className="h-10 w-12 rounded border"
                  />
                  <code>{config.corAcento}</code>
                </span>
              </label>
              <div className="grid grid-cols-2 overflow-hidden rounded-lg border">
                <div className="h-12" style={{ background: config.corPrimaria }} />
                <div className="h-12" style={{ background: config.corAcento }} />
              </div>
            </div>
          </section>
        </aside>
      </div>
    </AdminPage>
  )
}
