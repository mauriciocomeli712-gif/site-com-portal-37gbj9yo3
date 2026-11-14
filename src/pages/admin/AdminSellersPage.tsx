import { useState } from 'react'
import { KeyRound, Pencil, Plus, Save, ToggleLeft, ToggleRight } from 'lucide-react'
import { AdminPage } from '@/components/AdminPage'
import { hashSenha, id, mascaraTelefone } from '@/lib/format'
import { useSolar } from '@/store/SolarStore'
import type { Vendedor } from '@/types'

const vazio: Vendedor = {
  id: '',
  nome: '',
  politicaComissaoId: '',
  contato: '',
  email: '',
  usuario: '',
  senhaHash: '',
  ativo: true,
  comissionaBonificacao: false,
  metaMensal: 0,
}
export default function AdminSellersPage() {
  const { banco, atualizarBanco } = useSolar()
  const [edicao, setEdicao] = useState<Vendedor | null>(null)
  const novo = () => setEdicao({ ...vazio, id: id('v'), senhaHash: hashSenha('Vendas@2025') })
  const salvar = () => {
    if (!edicao?.nome || !edicao.usuario || !edicao.email || !edicao.politicaComissaoId)
      return alert('Preencha nome, usuário, e-mail e política.')
    atualizarBanco((r) => {
      const i = r.vendedores.findIndex((v) => v.id === edicao.id)
      if (i >= 0) r.vendedores[i] = edicao
      else r.vendedores.push(edicao)
    })
    setEdicao(null)
  }
  const reset = (v: Vendedor) => {
    const senha = window.prompt(`Nova senha para ${v.nome}:`, `Vendas@2025`)
    if (!senha) return
    atualizarBanco((r) => {
      r.vendedores.find((x) => x.id === v.id)!.senhaHash = hashSenha(senha)
    })
    alert('Senha redefinida e armazenada com hash.')
  }
  const alternar = (v: Vendedor) => {
    if (!window.confirm(`${v.ativo ? 'Desativar' : 'Ativar'} ${v.nome}?`)) return
    atualizarBanco((r) => {
      r.vendedores.find((x) => x.id === v.id)!.ativo = !v.ativo
    })
  }
  return (
    <AdminPage
      titulo="Vendedores"
      subtitulo="Carteira, política, credenciais, meta, bonificação e situação de acesso."
      acao={
        <button
          onClick={novo}
          className="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold"
        >
          <Plus className="h-4 w-4" />
          Novo vendedor
        </button>
      }
    >
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {banco.vendedores.map((v) => (
          <article key={v.id} className="surface p-5">
            <div className="flex justify-between">
              <div className="grid h-11 w-11 place-items-center rounded-full bg-blue-50 font-bold text-blue-700">
                {v.nome
                  .split(' ')
                  .map((x) => x[0])
                  .slice(0, 2)
                  .join('')}
              </div>
              <button onClick={() => alternar(v)} title={v.ativo ? 'Desativar' : 'Ativar'}>
                {v.ativo ? (
                  <ToggleRight className="h-7 w-7 text-green-600" />
                ) : (
                  <ToggleLeft className="h-7 w-7 text-slate-400" />
                )}
              </button>
            </div>
            <h2 className="mt-4 font-bold text-brand">{v.nome}</h2>
            <p className="text-xs text-slate-400">
              @{v.usuario} · {v.email}
            </p>
            <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs">
              <strong>{banco.politicas.find((p) => p.id === v.politicaComissaoId)?.nome}</strong>
              <p className="mt-1 text-slate-500">
                {banco.clientes.filter((c) => c.vendedorPrincipal === v.id).length} clientes · meta{' '}
                {v.metaMensal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
              </p>
            </div>
            <p className="mt-3 text-xs">
              Bonificação:{' '}
              <strong>{v.comissionaBonificacao ? 'comissiona' : 'não comissiona'}</strong>
            </p>
            <div className="mt-4 flex gap-2">
              <button onClick={() => setEdicao(v)} className="rounded border p-2 text-brand">
                <Pencil className="h-4 w-4" />
              </button>
              <button
                onClick={() => reset(v)}
                className="flex items-center gap-1 rounded border px-3 text-xs font-bold"
              >
                <KeyRound className="h-3 w-3" />
                Senha
              </button>
            </div>
          </article>
        ))}
      </div>
      {edicao && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-lg bg-white p-6">
            <h2 className="text-xl font-bold text-brand">Cadastro do vendedor</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold sm:col-span-2">
                Nome
                <input
                  value={edicao.nome}
                  onChange={(e) => setEdicao({ ...edicao, nome: e.target.value })}
                  className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold">
                Usuário
                <input
                  value={edicao.usuario}
                  onChange={(e) => setEdicao({ ...edicao, usuario: e.target.value })}
                  className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold">
                WhatsApp
                <input
                  value={edicao.contato}
                  onChange={(e) =>
                    setEdicao({ ...edicao, contato: mascaraTelefone(e.target.value) })
                  }
                  className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold sm:col-span-2">
                E-mail
                <input
                  type="email"
                  value={edicao.email}
                  onChange={(e) => setEdicao({ ...edicao, email: e.target.value })}
                  className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold sm:col-span-2">
                Política
                <select
                  value={edicao.politicaComissaoId}
                  onChange={(e) => setEdicao({ ...edicao, politicaComissaoId: e.target.value })}
                  className="mt-2 h-11 w-full rounded-lg border bg-white px-3 font-normal"
                >
                  <option value="">Selecione</option>
                  {banco.politicas.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Meta mensal
                <input
                  type="number"
                  value={edicao.metaMensal}
                  onChange={(e) => setEdicao({ ...edicao, metaMensal: Number(e.target.value) })}
                  className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                />
              </label>
              <div className="space-y-2 pt-2 text-sm">
                <label className="flex gap-2">
                  <input
                    type="checkbox"
                    checked={edicao.ativo}
                    onChange={(e) => setEdicao({ ...edicao, ativo: e.target.checked })}
                  />
                  Ativo
                </label>
                <label className="flex gap-2">
                  <input
                    type="checkbox"
                    checked={edicao.comissionaBonificacao}
                    onChange={(e) =>
                      setEdicao({ ...edicao, comissionaBonificacao: e.target.checked })
                    }
                  />
                  Comissiona bonificação
                </label>
              </div>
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
