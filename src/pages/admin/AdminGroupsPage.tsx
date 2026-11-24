import { useState } from 'react'
import { AlertTriangle, Pencil, Plus, Save, Trash2 } from 'lucide-react'
import { AdminPage } from '@/components/AdminPage'
import { GrupoImagemUploader } from '@/pages/admin/GrupoImagemUploader'
import { id, percentual } from '@/lib/format'
import { mensagemErro, useSolar } from '@/store/SolarStore'
import type { GrupoFilho } from '@/types'

export default function AdminGroupsPage() {
  const { banco, atualizarBanco } = useSolar()
  const pais = Array.from(new Set(banco.gruposFilhos.map((item) => item.grupoPai)))
  const [edicao, setEdicao] = useState<GrupoFilho | null>(null)
  const [mensagem, setMensagem] = useState<{ tipo: 'erro' | 'ok'; texto: string } | null>(null)
  const novo = (pai = pais[0] ?? '') =>
    setEdicao({
      id: id('gf'),
      nome: '',
      grupoPai: pai,
      percentualComissao: null,
      ordemExibicao: banco.gruposFilhos.filter((item) => item.grupoPai === pai).length + 1,
      ativo: true,
    })
  const salvar = async () => {
    if (!edicao?.nome.trim() || !edicao.grupoPai.trim())
      return setMensagem({ tipo: 'erro', texto: 'Informe Grupo Pai e nome do Grupo Filho.' })
    try {
      await atualizarBanco((rascunho) => {
        const indice = rascunho.gruposFilhos.findIndex((item) => item.id === edicao.id)
        if (indice >= 0) rascunho.gruposFilhos[indice] = edicao
        else rascunho.gruposFilhos.push(edicao)
      })
    } catch (e) {
      return setMensagem({ tipo: 'erro', texto: mensagemErro(e) })
    }
    setEdicao(null)
    setMensagem({ tipo: 'ok', texto: 'Grupo salvo com sucesso.' })
  }
  const produtosDoGrupo = (nome: string) => banco.produtos.filter((p) => p.grupoFilho === nome)
  const filhosDoPai = (pai: string) => banco.gruposFilhos.filter((g) => g.grupoPai === pai)
  /**
   * O Grupo Pai existe como registro próprio somente quando alguém o cadastrou
   * com o mesmo nome (padrão dos grupos: nomes são as chaves, não ids). Sem esse
   * registro não há onde gravar o campo file `imagem` — a imagem do pai aparece
   * no site apenas depois de criar o registro do pai (uma vez, em qualquer grupo).
   */
  const idRegistroPai = (pai: string) => registroPai(pai)?.id ?? ''
  const registroPai = (pai: string) =>
    banco.gruposFilhos.find((item) => item.nome === pai) ??
    banco.gruposFilhos
      .filter((item) => item.grupoPai === pai)
      .sort((a, b) => a.ordemExibicao - b.ordemExibicao)[0]
  const excluir = async (grupo: GrupoFilho) => {
    const vinculados = produtosDoGrupo(grupo.nome)
    if (vinculados.length > 0)
      return setMensagem({
        tipo: 'erro',
        texto: `Existem ${vinculados.length} produto(s) no grupo ${grupo.nome} — mova-os antes de excluir.`,
      })
    if (!window.confirm(`Excluir o grupo ${grupo.nome}?`)) return
    try {
      await atualizarBanco((rascunho) => {
        rascunho.gruposFilhos = rascunho.gruposFilhos.filter((item) => item.id !== grupo.id)
      })
      setMensagem({ tipo: 'ok', texto: `Grupo ${grupo.nome} excluído.` })
    } catch (e) {
      setMensagem({ tipo: 'erro', texto: mensagemErro(e) })
    }
  }
  /** Exclui o Grupo Pai e todos os seus filhos após confirmação explícita; bloqueia com produtos. */
  const excluirPai = async (pai: string) => {
    const filhos = filhosDoPai(pai)
    const nomesFilhos = filhos.map((f) => f.nome)
    const vinculados = banco.produtos.filter(
      (p) => p.grupoPai === pai || nomesFilhos.includes(p.grupoFilho),
    )
    if (vinculados.length > 0)
      return setMensagem({
        tipo: 'erro',
        texto: `Existem ${vinculados.length} produto(s) no grupo ${pai} (ou nos seus filhos) — mova-os antes de excluir.`,
      })
    if (filhos.length > 0) {
      const lista = nomesFilhos.join(', ')
      const ok = window.confirm(
        `${pai} possui ${filhos.length} grupo(s) filho(s): ${lista}.\n\n` +
          'A exclusão apaga o grupo pai e TODOS os grupos filhos listados. Continuar?',
      )
      if (!ok) return
    } else if (!window.confirm(`Excluir o grupo pai ${pai}?`)) return
    try {
      await atualizarBanco((rascunho) => {
        rascunho.gruposFilhos = rascunho.gruposFilhos.filter(
          (item) => item.grupoPai !== pai && item.nome !== pai,
        )
      })
      setMensagem({ tipo: 'ok', texto: `Grupo pai ${pai} e seus filhos excluídos.` })
    } catch (e) {
      setMensagem({ tipo: 'erro', texto: mensagemErro(e) })
    }
  }
  return (
    <AdminPage
      titulo="Grupos de produtos"
      subtitulo="Hierarquia exata de dois níveis. Os percentuais do Grupo Filho alimentam o motor de comissão."
      acao={
        <button
          onClick={() => novo()}
          className="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold"
        >
          <Plus className="h-4 w-4" />
          Novo Grupo Filho
        </button>
      }
    >
      {mensagem && (
        <div
          role="status"
          className={`mb-4 flex items-start gap-2 rounded-lg px-4 py-3 text-sm font-semibold ${
            mensagem.tipo === 'erro' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'
          }`}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{mensagem.texto}</span>
          <button
            onClick={() => setMensagem(null)}
            className="ml-auto shrink-0 rounded px-2 text-xs font-bold"
            aria-label="Fechar mensagem"
          >
            ✕
          </button>
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-3">
        {pais.map((pai) => (
          <section key={pai} className="surface overflow-hidden">
            <header className="brand-primary flex items-center justify-between p-4 text-white">
              <div className="flex items-center gap-3">
                <GrupoImagemUploader
                  grupoId={idRegistroPai(pai)}
                  grupoNome={pai}
                  imagemUrl={registroPai(pai)?.imagemUrl}
                  tema="escuro"
                />
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                    Grupo Pai
                  </p>
                  <h2 className="mt-1 font-bold">{pai}</h2>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => novo(pai)}
                  className="grid h-9 w-9 place-items-center rounded-lg bg-white/10"
                  aria-label={`Adicionar filho a ${pai}`}
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  onClick={() => excluirPai(pai)}
                  className="grid h-9 w-9 place-items-center rounded-lg bg-white/10"
                  aria-label={`Excluir grupo pai ${pai}`}
                  title="Excluir grupo pai"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </header>
            <div className="divide-y">
              {banco.gruposFilhos
                .filter((item) => item.grupoPai === pai)
                .sort((a, b) => a.ordemExibicao - b.ordemExibicao)
                .map((grupo) => (
                  <article key={grupo.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <GrupoImagemUploader
                          grupoId={grupo.id}
                          grupoNome={grupo.nome}
                          imagemUrl={grupo.imagemUrl}
                          tema="claro"
                        />
                        <div>
                          <p className="font-semibold text-brand">{grupo.nome}</p>
                          <p className="mt-1 text-xs text-slate-400">
                            Ordem {grupo.ordemExibicao} · {grupo.ativo ? 'Ativo' : 'Inativo'}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-1">
                        <button
                          onClick={() => setEdicao(grupo)}
                          className="rounded border p-2 text-brand"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => excluir(grupo)}
                          className="rounded border p-2 text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {grupo.percentualComissao === null || grupo.percentualComissao === 0 ? (
                      <div className="mt-3 flex items-center gap-2 rounded-lg bg-yellow-50 px-3 py-2 text-xs font-bold text-yellow-800">
                        <AlertTriangle className="h-4 w-4" />
                        Comissão não definida
                      </div>
                    ) : (
                      <div className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-xs text-green-700">
                        Comissão: <strong>{percentual(grupo.percentualComissao)}</strong>
                      </div>
                    )}
                  </article>
                ))}
            </div>
          </section>
        ))}
      </div>
      {edicao && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-lg bg-white p-6">
            <h2 className="text-xl font-bold text-brand">Editar Grupo Filho</h2>
            <div className="mt-5 space-y-4">
              <label className="block text-sm font-semibold">
                Grupo Pai
                <input
                  list="pais-grupos"
                  value={edicao.grupoPai}
                  onChange={(e) => setEdicao({ ...edicao, grupoPai: e.target.value })}
                  className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                />
                <datalist id="pais-grupos">
                  {pais.map((pai) => (
                    <option key={pai} value={pai} />
                  ))}
                </datalist>
              </label>
              <label className="block text-sm font-semibold">
                Nome do Grupo Filho
                <input
                  value={edicao.nome}
                  onChange={(e) => setEdicao({ ...edicao, nome: e.target.value.toUpperCase() })}
                  className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                />
              </label>
              <div className="grid grid-cols-2 gap-4">
                <label className="text-sm font-semibold">
                  Comissão (%)
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={edicao.percentualComissao ?? ''}
                    onChange={(e) =>
                      setEdicao({
                        ...edicao,
                        percentualComissao: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                  />
                </label>
                <label className="text-sm font-semibold">
                  Ordem
                  <input
                    type="number"
                    min="1"
                    value={edicao.ordemExibicao}
                    onChange={(e) =>
                      setEdicao({ ...edicao, ordemExibicao: Number(e.target.value) })
                    }
                    className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                  />
                </label>
              </div>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={edicao.ativo}
                  onChange={(e) => setEdicao({ ...edicao, ativo: e.target.checked })}
                />
                Grupo ativo
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setEdicao(null)} className="rounded-lg border px-4 py-2">
                Cancelar
              </button>
              <button
                onClick={salvar}
                className="btn-accent flex items-center gap-2 rounded-lg px-4 py-2 font-bold"
              >
                <Save className="h-4 w-4" />
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminPage>
  )
}
