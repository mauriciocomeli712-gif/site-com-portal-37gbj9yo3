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
 * A sessão de serviço usa o usuário auth semeado pela migration 0001
 * (admin@solar.demo / Solar@2025) e fica no localStorage para sobreviver ao F5.
 */

const CHAVE_TOKEN_PB = 'solar-pb-token'

/** true se o token armazenado ainda é válido (expira em ~14 dias no PB). */
async function tokenValido(): Promise<boolean> {
  const salvo = localStorage.getItem(CHAVE_TOKEN_PB)
  if (!salvo) return false
  try {
    const { token, modelo } = JSON.parse(salvo) as { token: string; modelo: RecordModel | null }
    pb.authStore.save(token, modelo)
    return pb.authStore.isValid
  } catch {
    return false
  }
}

/**
 * Garante sessão PocketBase válida antes de qualquer gravação. Chame nos
 * pontos de escrita (SolarStore.atualizarBanco/sincronizar, uploads, importação
 * CSV). Barata quando já autenticado (uma checagem local do authStore).
 */
export async function garantirAuthPb(): Promise<void> {
  if (pb.authStore.isValid) return
  if (await tokenValido()) return
  await pb
    .collection('users')
    .authWithPassword('admin@solar.demo', 'Solar@2025', { autoRefreshThreshold: 60 * 30 })
  localStorage.setItem(
    CHAVE_TOKEN_PB,
    JSON.stringify({ token: pb.authStore.token, modelo: pb.authStore.model }),
  )
  void pb.collection('users').authRefresh()
}
