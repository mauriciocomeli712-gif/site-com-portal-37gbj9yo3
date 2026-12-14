import pb from '@/lib/pocketbase/client'
import { garantirAuthPb } from '@/lib/pocketbase/auth'

/**
 * Histórico de alterações de custo (coleção historicoCustos, migration 0009).
 * Um registro por mudança: produto (id), codigo, custoAnterior (opcional —
 * produto que nunca teve custo), custoNovo, dataAlteracao.
 *
 * Regras da coleção: `@request.auth.id != ''` (igual às outras) — toda escrita
 * e toda LEITURA (listarHistoricoCusto) passa por garantirAuthPb() primeiro,
 * mesmo padrão das outras gravações. Sem sessão, a leitura anônima não dá
 * 403 — dá 200 com lista vazia (mesmo bug da área restrita, v0.0.112).
 */

export interface RegistroHistoricoCusto {
  id: string
  produto: string
  codigo: string
  /** custo antes da mudança; null quando o produto não tinha custo */
  custoAnterior: number | null
  custoNovo: number
  dataAlteracao: string
}

/** Converte o valor do campo number do PocketBase (0 quando vazio) em null/número. */
const custoAnteriorDe = (valor: unknown): number | null => {
  if (valor === null || valor === undefined || valor === '') return null
  const n = Number(valor)
  return Number.isFinite(n) ? n : null
}

/** Lê o custo ATUAL do produto direto do banco (nunca confiar no estado da tela). */
export const custoAtualDoProduto = async (produtoId: string): Promise<number | null> => {
  const registro = await pb.collection('produtos').getOne(produtoId)
  return custoAnteriorDe(registro?.custo)
}

/**
 * Registra uma alteração de custo. `anterior` é o custo lido do banco ANTES do
 * update; se for igual ao novo, NÃO registra (nada mudou).
 */
export const registrarHistoricoCusto = async (
  produtoId: string,
  codigo: string,
  anterior: number | null,
  novo: number,
): Promise<void> => {
  if (anterior !== null && Math.abs(anterior - novo) < 0.005) return
  await garantirAuthPb()
  await pb.collection('historicoCustos').create({
    produto: produtoId,
    codigo,
    custoAnterior: anterior === null ? null : anterior,
    custoNovo: novo,
    dataAlteracao: new Date().toISOString(),
  })
}

/** Alterações de um produto, da mais recente para a mais antiga (páginas de 200). */
export const listarHistoricoCusto = async (
  produtoId: string,
): Promise<RegistroHistoricoCusto[]> => {
  // leitura protegida: sem sessão, 200 com zero registros (v0.0.112)
  await garantirAuthPb()
  const acumulado: RegistroHistoricoCusto[] = []
  for (let pagina = 1; ; pagina += 1) {
    const resultado = await pb.collection('historicoCustos').getList(pagina, 200, {
      filter: `produto = "${produtoId.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`,
      sort: '-created,id',
    })
    for (const item of resultado.items) {
      const anterior = custoAnteriorDe(item.custoAnterior)
      const novo = Number(item.custoNovo)
      if (!Number.isFinite(novo)) continue
      acumulado.push({
        id: item.id,
        produto: String(item.produto ?? ''),
        codigo: String(item.codigo ?? ''),
        custoAnterior: anterior,
        custoNovo: novo,
        dataAlteracao:
          typeof item.dataAlteracao === 'string' && item.dataAlteracao
            ? item.dataAlteracao
            : String(item.created ?? ''),
      })
    }
    if (resultado.items.length < 200) break
  }
  return acumulado
}
