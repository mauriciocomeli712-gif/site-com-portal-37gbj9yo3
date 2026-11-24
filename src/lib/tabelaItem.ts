import type { Documento, ItemDocumento } from '@/types'

type Tabela = 1 | 2 | 3

/**
 * Tabela aplicada a um item: a própria do item quando existe (orçamentos novos);
 * itens antigos, sem o campo, usam a tabela do documento como fallback.
 */
export const tabelaDoItem = (item: Pick<ItemDocumento, 'tabela'>, fallback: Tabela): Tabela => {
  const tabela = Number(item.tabela)
  return tabela === 1 || tabela === 2 || tabela === 3 ? tabela : fallback
}

/** Tabelas efetivamente usadas pelos itens do documento, em ordem crescente. */
export const listarTabelasDoDocumento = (documento: Documento): Tabela[] => {
  const usadas = new Set<Tabela>(
    documento.itens.map((item) => tabelaDoItem(item, documento.tabelaPreco)),
  )
  if (!usadas.size) usadas.add(documento.tabelaPreco)
  return [...usadas].sort((a, b) => a - b)
}
