import pb from '@/lib/pocketbase/client'
import { garantirAuthPb, MENSAGEM_SESSAO_EXPIRADA } from '@/lib/pocketbase/auth'
import { ehErroSessao, ehRateLimit } from '@/lib/custos-gravacao'
import type { CondicaoPagamento } from '@/types'

/**
 * Gravação em massa de CONDIÇÕES DE PAGAMENTO vinda da importação CSV —
 * espelha o mecanismo do importador de custos (custos-gravacao.ts): fila leve
 * (2 gravações por vez + pausa curta), retentativa exponencial em 429 ("Too
 * Many Requests") e reautenticação de serviço quando o PocketBase recusa a
 * sessão. Create quando a condição é nova; update dos campos trazidos pela
 * planilha (prazo, acréscimo, modo, situação) quando o nome já existe — nunca
 * duplica. Campos fora da planilha (parcelas, desconto, observações) são
 * preservados no update.
 */

export interface CondicaoGravavel {
  /** Número da linha no arquivo (1-based, contando o cabeçalho). */
  linha: number
  nome: string
  prazoDias: number
  acrescimoPercentual: number
  acrescimoModo: 'fixo' | 'mensal'
  ativo: boolean
  /** id do registro PocketBase quando a condição já existe (update); ausente = criar. */
  idBanco?: string
}

export interface FalhaCondicao<T extends CondicaoGravavel> {
  item: T
  motivo: string
  /** true quando a falha foi excesso de requisições, mesmo após as tentativas. */
  limite: boolean
}

export interface ResultadoCondicoes<T extends CondicaoGravavel> {
  criadas: T[]
  atualizadas: T[]
  falhas: FalhaCondicao<T>[]
}

const TENTATIVAS_MAX = 5
const CONCORRENCIA = 2
const PAUSA_ENTRE_GRAVACOES_MS = 120

const esperar = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const mensagemDoErro = (erro: unknown): string =>
  erro instanceof Error && erro.message ? erro.message : 'falha ao gravar'

/** Recusa forte de autenticação (sem contar 404, que pode ser registro inexistente). */
const ehRecusaDeSessao = (erro: unknown): boolean => {
  const status = (erro as { status?: number } | null)?.status
  if (status === 401 || status === 403) return true
  const mensagem = erro instanceof Error ? erro.message : String(erro ?? '')
  return /failed to authenticate|unauthori[sz]ed|not authorized|requires valid/i.test(mensagem)
}

/** Campos que a planilha traz — o update só toca neles (nunca no nome/chave). */
const payloadPlanilha = (item: CondicaoGravavel) => ({
  prazoDias: item.prazoDias,
  acrescimoPercentual: item.acrescimoPercentual,
  acrescimoModo: item.acrescimoModo,
  ativo: item.ativo,
})

/** Uma linha: cria ou atualiza, retentando com backoff só em 429. */
const gravarUm = async <T extends CondicaoGravavel>(
  item: T,
): Promise<{ ok: boolean; erro?: unknown }> => {
  let ultimo: unknown
  let reautenticou = false
  for (let tentativa = 1; tentativa <= TENTATIVAS_MAX; tentativa += 1) {
    try {
      // sessão antes de cada escrita (PATCH/POST anônimos falham — regras
      // @request.auth.id != ''); se recusar, o catch reautentica uma vez
      await garantirAuthPb()
      if (item.idBanco) {
        await pb.collection('condicoesPagamento').update(item.idBanco, payloadPlanilha(item))
      } else {
        const criado = await pb.collection('condicoesPagamento').create({
          nome: item.nome,
          ...payloadPlanilha(item),
        })
        item.idBanco = criado.id
      }
      return { ok: true }
    } catch (erro) {
      ultimo = erro
      // sessão já reportada como expirada: não há o que retentar
      if (mensagemDoErro(erro) === MENSAGEM_SESSAO_EXPIRADA) break
      if (ehErroSessao(erro)) {
        if (reautenticou) {
          // a sessão nova também foi recusada: mensagem clara ao usuário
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
 * Grava as condições em fila: CONCORRENCIA trabalhadores puxam itens de uma
 * fila compartilhada, com pausa curta após cada gravação. `onProgresso` avisa
 * quantas linhas já foram tratadas (sucesso ou falha definitiva).
 */
export const gravarCondicoes = async <T extends CondicaoGravavel>(
  itens: T[],
  onProgresso?: (feitos: number, total: number) => void,
): Promise<ResultadoCondicoes<T>> => {
  const criadas: T[] = []
  const atualizadas: T[] = []
  const falhas: FalhaCondicao<T>[] = []
  let proximo = 0
  let feitos = 0

  const trabalhador = async () => {
    while (proximo < itens.length) {
      const item = itens[proximo]
      proximo += 1
      const resultado = await gravarUm(item)
      if (resultado.ok) {
        if (item.idBanco) atualizadas.push(item)
        else criadas.push(item)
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
  return { criadas, atualizadas, falhas }
}

/** Rótulo de modo amigável para prévia/relatório. */
export const rotuloModoPlanilha = (modo: CondicaoPagamento['acrescimoModo']): string =>
  modo === 'mensal' ? '% ao mês' : '% fixo no pedido'
