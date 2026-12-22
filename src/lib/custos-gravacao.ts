import pb from '@/lib/pocketbase/client'
import { garantirAuthPb, MENSAGEM_SESSAO_EXPIRADA } from '@/lib/pocketbase/auth'
import { custoAtualDoProduto, registrarHistoricoCusto } from '@/lib/historico-custos'

/**
 * Gravação em massa de CUSTOS com tolerância a rate limit (429 do PocketBase).
 * Fila leve (poucas gravações concorrentes + pausa curta entre elas) e, quando
 * o banco recusa com "Too Many Requests", a MESMA linha é retentada com espera
 * exponencial (1s, 2s, 4s, 8s). Só vira falha depois de esgotar as tentativas.
 * Cada gravação é PATCH de campo único {custo} — nunca create, nunca outro campo.
 * Junto com o PATCH, registra a alteração na coleção historicoCustos: o custo
 * ANTERIOR é lido do banco no MESMO passo, antes do update (nunca do estado da
 * tela); se o custo do banco já for igual ao novo, nada é gravado.
 */

export interface CustoGravavel {
  linha: number
  codigo: string
  custo: number
  /** Embalagem opcional vinda do CSV (v0.0.118): undefined = não tocar no campo. */
  porCaixa?: number
  porPallet?: number
  idBanco: string
}

export interface FalhaCusto<T extends CustoGravavel> {
  item: T
  motivo: string
  /** true quando a falha foi excesso de requisições, mesmo após as tentativas. */
  limite: boolean
}

export interface ResultadoGravacao<T extends CustoGravavel> {
  atualizados: T[]
  falhas: FalhaCusto<T>[]
}

const TENTATIVAS_MAX = 5
const CONCORRENCIA = 2
const PAUSA_ENTRE_GRAVACOES_MS = 120

const esperar = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Reconhece 429 / "Too Many Requests" tanto no status quanto na mensagem. */
export const ehRateLimit = (erro: unknown): boolean => {
  const status = (erro as { status?: number } | null)?.status
  if (status === 429) return true
  const mensagem = erro instanceof Error ? erro.message : String(erro ?? '')
  return /too many requests|429/i.test(mensagem)
}

const mensagemDoErro = (erro: unknown): string =>
  erro instanceof Error && erro.message ? erro.message : 'falha ao gravar'

/**
 * Recusa de autenticação do PocketBase: 401/403, PATCH/DELETE anônimo (404 com a
 * sessão expirada) ou a mensagem "Failed to authenticate".
 */
export const ehErroSessao = (erro: unknown): boolean => {
  const status = (erro as { status?: number } | null)?.status
  if (status === 401 || status === 403 || status === 404) return true
  const mensagem = erro instanceof Error ? erro.message : String(erro ?? '')
  return /failed to authenticate|unauthori[sz]ed|not authorized|requires valid/i.test(mensagem)
}

/** Recusa forte de autenticação (sem contar 404, que pode ser registro inexistente). */
const ehRecusaDeSessao = (erro: unknown): boolean => {
  const status = (erro as { status?: number } | null)?.status
  if (status === 401 || status === 403) return true
  const mensagem = erro instanceof Error ? erro.message : String(erro ?? '')
  return /failed to authenticate|unauthori[sz]ed|not authorized|requires valid/i.test(mensagem)
}

/** Uma linha: tenta gravar o custo (e o histórico), retentando com backoff só em 429. */
const gravarUm = async <T extends CustoGravavel>(
  item: T,
): Promise<{ ok: boolean; erro?: unknown }> => {
  let ultimo: unknown
  let reautenticou = false
  for (let tentativa = 1; tentativa <= TENTATIVAS_MAX; tentativa += 1) {
    try {
      // sessão antes de cada escrita: se o servidor já não aceita o token, a
      // recusa cai no catch abaixo e reautenticamos
      await garantirAuthPb()
      // leitura do custo anterior e do PATCH na MESMA iteração: se uma linha
      // esgotar as tentativas com 429, NENHUM histórico dela é gravado
      // (o banco continua com o custo antigo) — sem linhas "fantasma"
      const anterior = await custoAtualDoProduto(item.idBanco)
      // embalagem opcional na linha do CSV: gravada junto (undefined = campo
      // intocado, então o modelo antigo de 2 colunas continua funcionando)
      const carga: Record<string, unknown> = { custo: item.custo }
      if (item.porCaixa !== undefined) carga.quantidadePorCaixa = item.porCaixa
      if (item.porPallet !== undefined) carga.quantidadePorPallet = item.porPallet
      if (anterior !== null && Math.abs(anterior - item.custo) < 0.005) return { ok: true }
      await pb.collection('produtos').update(item.idBanco, carga)
      await registrarHistoricoCusto(item.idBanco, item.codigo, anterior, item.custo)
      return { ok: true }
    } catch (erro) {
      ultimo = erro
      // sessão já reportada como expirada: não há o que retentar
      if (mensagemDoErro(erro) === MENSAGEM_SESSAO_EXPIRADA) break
      if (ehErroSessao(erro)) {
        if (reautenticou) {
          // a sessão nova também foi recusada: 401/403 ou falha de login → mensagem clara;
          // 404 depois de reautenticar é o registro mesmo que não existe (erro original)
          if (!ehRecusaDeSessao(erro)) break
          ultimo = new Error(MENSAGEM_SESSAO_EXPIRADA)
          break
        }
        reautenticou = true
        try {
          // valida/renova a sessão atual; 401/403 limpa o store e lança a mensagem
          // de sessão expirada; falha de rede é re-lançada sem derrubar a sessão
          await garantirAuthPb()
        } catch (erroSessao) {
          ultimo = erroSessao
          break
        }
        continue
      }
      if (!ehRateLimit(erro) || tentativa === TENTATIVAS_MAX) break
      await esperar(1000 * 2 ** (tentativa - 1))
    }
  }
  return { ok: false, erro: ultimo }
}

/**
 * Grava os custos em fila: CONCORRENCIA trabalhadores puxam itens de uma fila
 * compartilhada, com uma pausa curta após cada gravação. `onProgresso` avisa
 * quantas linhas já foram tratadas (sucesso ou falha definitiva).
 */
export const gravarCustos = async <T extends CustoGravavel>(
  itens: T[],
  onProgresso?: (feitos: number, total: number) => void,
): Promise<ResultadoGravacao<T>> => {
  const atualizados: T[] = []
  const falhas: FalhaCusto<T>[] = []
  let proximo = 0
  let feitos = 0

  const trabalhador = async () => {
    while (proximo < itens.length) {
      const item = itens[proximo]
      proximo += 1
      const resultado = await gravarUm(item)
      if (resultado.ok) {
        atualizados.push(item)
      } else {
        falhas.push({
          item,
          motivo: mensagemDoErro(resultado.erro),
          limite: ehRateLimit(resultado.erro),
        })
      }
      feitos += 1
      onProgresso?.(feitos, itens.length)
      await esperar(PAUSA_ENTRE_GRAVACOES_MS)
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(CONCORRENCIA, itens.length) }, () => trabalhador()),
  )
  return { atualizados, falhas }
}
