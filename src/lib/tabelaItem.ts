import type { Documento, FaixaDesconto, ItemDocumento, TabelaPreco } from '@/types'

/** Nomes legados dos documentos antigos (campos numéricos 1/2/3). */
export const TABELA_LEGADA = { 1: '1', 2: '2', 3: '3' } as const

/**
 * Tabela efetiva de um item: a própria do item quando existe;
 * itens antigos, sem o campo, usam a tabela do documento como fallback.
 * O documento antigo pode guardar 1/2/3 — o chamador mapeia para o id da tabela.
 */
export const tabelaDoItem = (item: Pick<ItemDocumento, 'tabela'>, fallback: string): string => {
  const tabela = item.tabela
  return typeof tabela === 'string' && tabela ? tabela : fallback
}

/**
 * Tabelas efetivamente usadas pelos itens do documento (ids únicos, sem repetição).
 * Documento sem itens usa a tabela geral.
 */
export const listarTabelasDoDocumento = (documento: Documento): string[] => {
  const usadas = new Set<string>(
    documento.itens.map((item) => tabelaDoItem(item, documento.tabelaPreco)),
  )
  if (!usadas.size) usadas.add(documento.tabelaPreco)
  return [...usadas]
}

/**
 * Faixa de desconto aplicável a um item: a de maior valorMinimo que o total
 * da linha ainda cobre. Tabela sem faixas = sem desconto por faixa (undefined).
 */
export const faixaDoItem = (
  tabela: TabelaPreco | undefined,
  totalLinha: number,
): FaixaDesconto | undefined => {
  const faixas = (tabela?.faixas ?? [])
    .filter((f) => f.descontoMaximo > 0)
    .sort((a, b) => a.valorMinimo - b.valorMinimo)
  let faixa: FaixaDesconto | undefined
  for (const f of faixas) if (totalLinha >= f.valorMinimo) faixa = f
  return faixa
}

/** Teto de desconto (%) do item pela faixa da sua tabela; sem faixas = sem teto (Infinity). */
export const tetoDescontoDoItem = (tabela: TabelaPreco | undefined, totalLinha: number): number =>
  faixaDoItem(tabela, totalLinha)?.descontoMaximo ?? Infinity
