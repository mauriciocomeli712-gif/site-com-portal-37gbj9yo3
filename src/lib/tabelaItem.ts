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

const numSeguro = (valor: unknown, padrao = 0): number =>
  typeof valor === 'number' && Number.isFinite(valor) ? valor : padrao

export interface ViolacaoTeto {
  indice: number
  codigo: string
  descricao: string
  desconto: number
  teto: number
  tabelaNome: string
  /** Mensagem pronta para exibição ("Item 2 — PARAFUSO X: desconto 12%…"). */
  mensagem: string
}

/**
 * Itens com desconto acima do teto da faixa da SUA tabela — nunca lança:
 * item sem tabela usa o fallback do documento, desconto nulo/ausente = 0,
 * faixa inexistente = sem teto (não viola) e qualquer leitura problemática
 * apenas ignora o item em vez de derrubar a app na hora de salvar.
 */
export const violacoesTetoDesconto = (
  itens: ItemDocumento[] | undefined,
  tabelas: TabelaPreco[],
  tabelaFallback: string,
): ViolacaoTeto[] => {
  const violacoes: ViolacaoTeto[] = []
  if (!Array.isArray(itens)) return violacoes
  itens.forEach((item, indice) => {
    try {
      const codigo = item?.codigo ?? '(sem código)'
      const descricao = item?.descricao ?? ''
      const desconto = numSeguro(item?.descontoItem)
      if (desconto <= 0) return
      const tabelaId = tabelaDoItem(item ?? { tabela: undefined }, tabelaFallback)
      const tabela = tabelas.find((t) => t.id === tabelaId)
      const totalLinha = numSeguro(item?.precoTabela) * numSeguro(item?.quantidade)
      const teto = tetoDescontoDoItem(tabela, totalLinha)
      if (!Number.isFinite(teto) || desconto <= teto) return
      const nomeTabela = tabela?.nome ?? tabelaId
      violacoes.push({
        indice: indice + 1,
        codigo,
        descricao,
        desconto,
        teto,
        tabelaNome: nomeTabela,
        mensagem: `Item ${indice + 1} — ${codigo}${descricao ? ` (${descricao})` : ''}: desconto ${desconto.toFixed(2)}% acima do teto de ${teto.toFixed(2)}% (${nomeTabela}).`,
      })
    } catch {
      // validação defensiva: um item malformado nunca derruba o salvamento
    }
  })
  return violacoes
}

/**
 * Número de exibição da tabela (1, 2, 3…): extraído do nome do registro
 * ("Tabela 3 — mínimo…"); sem número no nome, usa a posição na lista ordenada.
 * Documento legado (id "1"/"2"/"3") sem registro correspondente devolve o próprio id.
 */
export const numeroDaTabela = (tabelas: TabelaPreco[], id: string): string => {
  const tabela = tabelas.find((t) => t.id === id) ?? tabelas.find((t) => t.legado === id)
  if (!tabela) return id
  const doNome = /tabela\s*n?[º°o]?\s*(\d+)/i.exec(tabela.nome)
  if (doNome) return doNome[1]
  const ordenadas = [...tabelas].sort(
    (a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR'),
  )
  const indice = ordenadas.findIndex((t) => t.id === tabela.id)
  return indice >= 0 ? String(indice + 1) : id
}
