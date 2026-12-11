/**
 * Gravação de cache FORA do caminho do paint.
 *
 * JSON.stringify do banco inteiro no meio do boot travava o main thread
 * logo após o primeiro desenho (regressão da v0.0.97). Aqui a escrita é
 * agendada: roda em requestIdleCallback (fallback setTimeout) e DEBOUNCE —
 * várias fases do boot seguidas geram UMA única escrita, alguns segundos
 * depois de a tela já estar pronta e interativa.
 */
let timer: ReturnType<typeof setTimeout> | null = null
let idleId: number | null = null
let pendente: (() => void) | null = null

const executar = () => {
  timer = null
  idleId = null
  const tarefa = pendente
  pendente = null
  try {
    tarefa?.()
  } catch {
    /* cache é otimização: falha de escrita nunca derruba o app */
  }
}

export function agendarEscritaCache(tarefa: () => void): void {
  pendente = tarefa
  if (timer) clearTimeout(timer)
  if (idleId !== null && typeof cancelIdleCallback === 'function') cancelIdleCallback(idleId)
  // requestIdleCallback quando existe (não compete com o paint); o setTimeout
  // abaixo é rede de segurança (roda mesmo que o idle demore) e debounce
  if (typeof requestIdleCallback === 'function') {
    idleId = requestIdleCallback(executar, { timeout: 2000 })
  }
  timer = setTimeout(executar, 1200)
}
