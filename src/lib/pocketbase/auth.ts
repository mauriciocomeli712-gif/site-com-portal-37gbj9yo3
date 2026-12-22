import type { RecordModel } from 'pocketbase'
import pb from '@/lib/pocketbase/client'

/**
 * Autenticação do cliente PocketBase.
 *
 * As coleções têm regras de escrita `@request.auth.id != ''` (migration 0001),
 * então toda gravação (create/update/delete) exige um token do PocketBase. O
 * login do portal (SolarStore) é próprio — valida contra a cópia de vendedores
 * e guarda a sessão no localStorage — e NÃO autentica no PocketBase; sem isso,
 * PATCH em registro existente devolve 404 "The requested resource wasn't
 * found" (o PocketBase esconde o registro quando a regra de update falha).
 *
 * A sessão de serviço vem da rota do servidor /backend/v1/service-token
 * (pocketbase/hooks/service-token.pb.js): o hook resolve o usuário de serviço
 * internamente e devolve { token, modelo } — nenhuma credencial mora no
 * bundle do front. Fica no localStorage para sobreviver ao F5.
 */

const CHAVE_TOKEN_PB = 'solar-pb-token'

/**
 * true se o token armazenado ainda vale PARA O SERVIDOR. A validade local
 * (pb.authStore.isValid) só confirma o FORMATO do token: um token expirado/
 * invalidado no PocketBase passa na checagem local e a gravação seguinte sai
 * anônima — PATCH/DELETE em registro existente devolve 404 ("The requested
 * resource wasn't found"). Por isso o token salvo é revalidado com authRefresh;
 * falhando, a sessão é descartada e o chamador reautentica.
 */
async function tokenValido(): Promise<boolean> {
  const salvo = localStorage.getItem(CHAVE_TOKEN_PB)
  if (!salvo) return false
  try {
    const { token, modelo } = JSON.parse(salvo) as { token: string; modelo: RecordModel | null }
    pb.authStore.save(token, modelo)
    if (!pb.authStore.isValid) return false
    await pb.collection('users').authRefresh()
    return true
  } catch {
    pb.authStore.clear()
    localStorage.removeItem(CHAVE_TOKEN_PB)
    return false
  }
}

export const MENSAGEM_SESSAO_EXPIRADA = 'Sessão expirada — faça login novamente'

/**
 * Validade REAL do token salvo: o token de serviço é um JWT com claim `exp` —
 * `pb.authStore.isValid` só confere o formato e deixa token vencido no servidor
 * passar como válido. Com um token vencido, a leitura protegida NÃO devolve
 * 403: devolve 200 com zero registros (o sintoma exato da área restrita sem
 * dados, v0.0.112). Checagem 100% local (decode do payload), sem rede; margem
 * de 60s para não despachar uma leitura com o token morrendo no caminho.
 */
function tokenNaoExpirado(): boolean {
  const token = pb.authStore.token
  if (!token) return false
  const partes = token.split('.')
  if (partes.length !== 3) return false
  try {
    const payload = JSON.parse(atob(partes[1].replace(/-/g, '+').replace(/_/g, '/'))) as {
      exp?: number
    }
    // sem exp no payload: não dá para julgar — trata como válido (comportamento antigo)
    if (!payload?.exp) return true
    return payload.exp * 1000 > Date.now() + 60_000
  } catch {
    return false
  }
}

/**
 * Pede um token de serviço ao servidor. O hook resolve o usuário de serviço
 * internamente (sem senha vinda do cliente) e devolve { token, modelo }.
 */
async function tokenDeServico(): Promise<{ token: string; modelo: RecordModel }> {
  const base = (import.meta.env.VITE_POCKETBASE_URL || '').replace(/\/+$/, '')
  const resposta = await fetch(`${base}/backend/v1/service-token`, { method: 'POST' })
  if (!resposta.ok) {
    throw new Error(`rota de serviço respondeu ${resposta.status}`)
  }
  const dados = (await resposta.json()) as { token: string; modelo: RecordModel }
  if (!dados?.token || !dados?.modelo) {
    throw new Error('resposta do serviço sem token')
  }
  return { token: dados.token, modelo: dados.modelo }
}

export async function garantirAuthPb(): Promise<void> {
  if (!pb.authStore.isValid) {
    throw new Error('Sua sessão expirou. Entre novamente para continuar.')
  }
  try {
    await pb.collection('users').authRefresh()
  } catch (erro) {
    const status = (erro as { status?: number })?.status
    if (status === 401 || status === 403) {
      pb.authStore.clear()
      throw new Error('Sua sessão expirou. Entre novamente para continuar.')
    }
    throw erro
  }
}

/**
 * Descarta a sessão atual (inclusive a salva) e autentica de novo. Usado quando
 * o servidor recusa uma gravação por autenticação, mesmo com o token parecendo válido.
 */
export async function renovarSessaoPb(): Promise<void> {
  pb.authStore.clear()
  localStorage.removeItem(CHAVE_TOKEN_PB)
  await garantirAuthPb()
}
