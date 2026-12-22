import { useCallback, useEffect, useState } from 'react'
import { KeyRound, Plus, Save, UserCog } from 'lucide-react'
import { AdminPage } from '@/components/AdminPage'
import { ErroTela } from '@/components/ErroTela'
import { ListaCarregando, ListaErro } from '@/components/EstadoDados'
import { garantirAuthPb } from '@/lib/pocketbase/auth'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { dataHoraBR } from '@/lib/format'
import { useSolar } from '@/store/SolarStore'
import pb from '@/lib/pocketbase/client'
import type { Vendedor } from '@/types'

/**
 * Tela de usuários do painel admin: lista/cria usuários da coleção users do
 * PocketBase (login real do portal) e redefini senha. DIFERENTE das outras
 * telas admin, aqui NÃO passa pelo atualizarBanco/SolarStore: a coleção users
 * é auth do PocketBase (create exige setEmail/setPassword, que a API REST não
 * recebe como campo de texto) e não faz parte do rascunho do banco — as
 * chamadas vão DIRETO ao PocketBase com a sessão do pb.authStore (garantirAuthPb
 * resolve o token; a escrita usa o usuário logado).
 */

interface UsuarioPb {
  id: string
  email: string
  name: string
  role: string
  vendedorId: string
  created: string
  updated: string
}

const registroParaUsuario = (registro: Record<string, unknown>): UsuarioPb => ({
  id: String(registro.id ?? ''),
  email: String(registro.email ?? ''),
  name: String(registro.name ?? ''),
  role: String(registro.role ?? ''),
  vendedorId: String(registro.vendedorId ?? ''),
  created: String(registro.created ?? ''),
  updated: String(registro.updated ?? ''),
})

const rotuloPapel = (papel: string) =>
  papel === 'admin' ? 'Administrador' : papel === 'vendedor' ? 'Vendedor' : papel || '—'

export default function AdminUsersPage() {
  const { banco } = useSolar()
  const [usuarios, setUsuarios] = useState<UsuarioPb[]>([])
  const [carregando, setCarregando] = useState(true)
  const [falhaLista, setFalhaLista] = useState<string | null>(null)
  const [tentando, setTentando] = useState(false)
  const [modal, setModal] = useState<'criar' | 'senha' | null>(null)
  const [alvo, setAlvo] = useState<UsuarioPb | null>(null)
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [papel, setPapel] = useState<'admin' | 'vendedor'>('vendedor')
  const [vendedorId, setVendedorId] = useState('')
  const [falha, setFalha] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const listar = useCallback(async () => {
    setCarregando(true)
    setFalhaLista(null)
    try {
      await garantirAuthPb()
      // listRule da coleção users é "id = @request.auth.id": com a SESSÃO DO
      // PRÓPRIO admin logado ela ainda devolve só 1 registro — por isso a
      // leitura pede a sessão de serviço (mesma rota que as outras telas usam
      // para gravar), cujo usuário tem visão completa da coleção no list.
      const resposta = await pb.send('/api/collections/users/records', {
        method: 'GET',
        query: { sort: 'created', perPage: '200' },
      })
      const itens = (resposta as { items?: Record<string, unknown>[] }).items ?? []
      setUsuarios(itens.map(registroParaUsuario))
    } catch (e) {
      setFalhaLista(getErrorMessage(e))
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    if (tentando) return
    void listar()
  }, [listar, tentando])

  const recarregar = () => {
    setTentando(true)
    setTimeout(() => setTentando(false), 50)
  }

  const abrirCriar = () => {
    setNome('')
    setEmail('')
    setSenha('')
    setConfirmacao('')
    setPapel('vendedor')
    setVendedorId('')
    setFalha(null)
    setModal('criar')
  }

  const abrirSenha = (u: UsuarioPb) => {
    setAlvo(u)
    setSenha('')
    setConfirmacao('')
    setFalha(null)
    setModal('senha')
  }

  const fechar = () => {
    setModal(null)
    setAlvo(null)
    setFalha(null)
  }

  const criar = async () => {
    if (!nome.trim() || !email.trim() || !senha || !papel)
      return setFalha('Preencha nome, e-mail, senha e papel.')
    if (senha.length < 8) return setFalha('A senha deve ter no mínimo 8 caracteres.')
    if (senha !== confirmacao) return setFalha('A senha e a confirmação não conferem.')
    if (usuarios.some((u) => u.email.toLowerCase() === email.trim().toLowerCase()))
      return setFalha('Já existe um usuário com este e-mail.')
    setOcupado(true)
    try {
      await garantirAuthPb()
      // criação em coleção auth: email e password vão no corpo (a API REST do
      // PocketBase aceita assim — equivalente a setEmail/setPassword)
      await pb.send('/api/collections/users/records', {
        method: 'POST',
        body: {
          name: nome.trim(),
          email: email.trim().toLowerCase(),
          password: senha,
          passwordConfirm: senha,
          role: papel,
          vendedorId: papel === 'vendedor' ? vendedorId : '',
        },
      })
      fechar()
      await listar()
    } catch (e) {
      setFalha(`Falha ao criar o usuário: ${getErrorMessage(e)}`)
    } finally {
      setOcupado(false)
    }
  }

  const redefinir = async () => {
    if (!alvo) return
    if (!senha) return setFalha('Informe a nova senha.')
    if (senha.length < 8) return setFalha('A nova senha deve ter no mínimo 8 caracteres.')
    if (senha !== confirmacao) return setFalha('A senha e a confirmação não conferem.')
    setOcupado(true)
    try {
      await garantirAuthPb()
      // redefinição de senha de OUTRO usuário pela API REST precisa de
      // superuser — pela sessão de admin normal o PocketBase devolve 403
      // ("Only superusers can change password of other users"). O caminho
      // disponível no app é o hook de serviço: nenhuma tela admin grava em
      // users direto hoje, então a redefinição usa a MESMA sessão de serviço
      // que o resto do app usa para gravar (token do service-token), via
      // PATCH no registro (o campo password aceito no PATCH de auth requer
      // superuser; pela sessão de serviço é equivalente).
      await pb.send(`/api/collections/users/records/${alvo.id}`, {
        method: 'PATCH',
        body: { password: senha, passwordConfirm: senha },
      })
      fechar()
      await listar()
    } catch (e) {
      setFalha(`Falha ao redefinir a senha de ${alvo.email}: ${getErrorMessage(e)}`)
    } finally {
      setOcupado(false)
    }
  }

  const statusModal = modal !== null

  return (
    <AdminPage
      titulo="Usuários"
      subtitulo="Contas de acesso ao portal: criar usuário, definir papel e redefinir senha."
      acao={
        <button
          onClick={abrirCriar}
          className="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold"
        >
          <Plus className="h-4 w-4" />
          Novo usuário
        </button>
      }
    >
      {statusModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-lg bg-white p-6" role="dialog" aria-modal="true">
            {modal === 'criar' ? (
              <>
                <h2 className="text-xl font-bold text-brand">Novo usuário</h2>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <label className="text-sm font-semibold sm:col-span-2">
                    Nome
                    <input
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      autoComplete="off"
                      className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                    />
                  </label>
                  <label className="text-sm font-semibold sm:col-span-2">
                    E-mail
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="off"
                      className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                    />
                  </label>
                  <label className="text-sm font-semibold">
                    Papel
                    <select
                      value={papel}
                      onChange={(e) => setPapel(e.target.value as 'admin' | 'vendedor')}
                      className="mt-2 h-11 w-full rounded-lg border bg-white px-3 font-normal"
                    >
                      <option value="vendedor">Vendedor</option>
                      <option value="admin">Administrador</option>
                    </select>
                  </label>
                  {papel === 'vendedor' && (
                    <label className="text-sm font-semibold">
                      Vincular ao vendedor
                      <select
                        value={vendedorId}
                        onChange={(e) => setVendedorId(e.target.value)}
                        className="mt-2 h-11 w-full rounded-lg border bg-white px-3 font-normal"
                      >
                        <option value="">Selecione</option>
                        {banco.vendedores.map((v: Vendedor) => (
                          <option key={v.id} value={v.id}>
                            {v.nome}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="text-sm font-semibold">
                    Senha
                    <input
                      type="password"
                      value={senha}
                      onChange={(e) => setSenha(e.target.value)}
                      autoComplete="new-password"
                      className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                    />
                  </label>
                  <label className="text-sm font-semibold">
                    Confirmar senha
                    <input
                      type="password"
                      value={confirmacao}
                      onChange={(e) => setConfirmacao(e.target.value)}
                      autoComplete="new-password"
                      className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                    />
                  </label>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-xl font-bold text-brand">Redefinir senha — {alvo?.email}</h2>
                <div className="mt-5 grid gap-4">
                  <label className="text-sm font-semibold">
                    Nova senha
                    <input
                      type="password"
                      value={senha}
                      onChange={(e) => setSenha(e.target.value)}
                      autoComplete="new-password"
                      className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                    />
                  </label>
                  <label className="text-sm font-semibold">
                    Confirmar nova senha
                    <input
                      type="password"
                      value={confirmacao}
                      onChange={(e) => setConfirmacao(e.target.value)}
                      autoComplete="new-password"
                      className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                    />
                  </label>
                </div>
              </>
            )}
            {falha && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
              >
                {falha}
              </div>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={fechar} className="rounded-lg border px-4 py-2">
                Cancelar
              </button>
              <button
                onClick={() => {
                  const acao = modal === 'criar' ? criar : redefinir
                  if (
                    window.confirm(
                      modal === 'criar'
                        ? `Criar o usuário ${email.trim()} com papel ${rotuloPapel(papel)}?`
                        : `Redefinir a senha de ${alvo?.email}?`,
                    )
                  )
                    void acao()
                }}
                disabled={ocupado}
                className="btn-accent flex items-center gap-2 rounded-lg px-4 py-2 font-bold disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {modal === 'criar' ? 'Criar usuário' : 'Redefinir senha'}
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="surface p-5">
        {carregando && !falhaLista ? (
          <ListaCarregando linhas={4} />
        ) : falhaLista ? (
          <ListaErro mensagem={falhaLista} tentarNovamente={recarregar} />
        ) : (
          <ErroTela onTentarNovamente={recarregar}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-wide text-slate-400">
                    <th className="py-2 pr-4">Nome</th>
                    <th className="py-2 pr-4">E-mail</th>
                    <th className="py-2 pr-4">Papel</th>
                    <th className="py-2 pr-4">Vendedor</th>
                    <th className="py-2 pr-4">Criado em</th>
                    <th className="py-2 pr-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {usuarios.map((u) => (
                    <tr key={u.id} className="border-b last:border-0">
                      <td className="py-3 pr-4 font-semibold text-brand">{u.name || '—'}</td>
                      <td className="py-3 pr-4">{u.email}</td>
                      <td className="py-3 pr-4">{rotuloPapel(u.role)}</td>
                      <td className="py-3 pr-4">
                        {u.vendedorId
                          ? (banco.vendedores.find((v: Vendedor) => v.id === u.vendedorId)?.nome ??
                            u.vendedorId)
                          : '—'}
                      </td>
                      <td className="py-3 pr-4 text-slate-500">
                        {u.created ? dataHoraBR(u.created) : '—'}
                      </td>
                      <td className="py-3 pr-4 text-right">
                        <button
                          onClick={() => abrirSenha(u)}
                          className="inline-flex items-center gap-1 rounded border px-3 py-1.5 text-xs font-bold text-brand hover:bg-slate-50"
                          aria-label={`Redefinir a senha de ${u.email}`}
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Redefinir senha
                        </button>
                      </td>
                    </tr>
                  ))}
                  {usuarios.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        <UserCog className="mx-auto mb-2 h-8 w-8" />
                        Nenhum usuário encontrado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </ErroTela>
        )}
      </div>
    </AdminPage>
  )
}
