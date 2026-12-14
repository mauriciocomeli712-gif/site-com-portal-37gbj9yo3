import type {
  ComissaoDocumento,
  Documento,
  GrupoFilho,
  ItemDocumento,
  LinhaComissao,
  PoliticaComissao,
  Produto,
  TabelaPreco,
  Vendedor,
} from '@/types'
import { tabelaDoItem, tetoDescontoDoItem } from '@/lib/tabelaItem'

/** Margem aplicada ao produto NESTA tabela: grupo filho → grupo pai → global. */
export const margemNaTabela = (produto: Produto, tabela?: TabelaPreco): number => {
  const margens = tabela?.margensGrupo ?? {}
  const doFilho = produto.grupoFilho ? margens[produto.grupoFilho] : undefined
  if (doFilho != null && doFilho > 0) return doFilho
  const doPai = produto.grupoPai ? margens[produto.grupoPai] : undefined
  if (doPai != null && doPai > 0) return doPai
  return tabela?.margem ?? 0
}

/** Preço de venda do produto NESTA tabela: custo ÷ (1 − margem). */
export const calcularPreco = (produto: Produto, tabela?: TabelaPreco): number => {
  const margem = margemNaTabela(produto, tabela)
  const fator = 1 - margem / 100
  return fator > 0 ? produto.custo / fator : produto.custo
}

export const calcularComissao = (base: number, percentual: number): number =>
  Math.round(base * (percentual / 100) * 100) / 100

const numeroDe = (valor: unknown): number | undefined =>
  typeof valor === 'number' ? valor : undefined

/**
 * Percentual de comissão da política para UMA tabela ("sobre_tabela").
 * O mapa dinâmico `percTabelas` é a fonte: chave = id da tabela no banco.
 * Fallback legado: T1/T2/T3 resolve para as tabelas marcadas como legadas.
 */
export const percentualDaTabela = (
  politica: PoliticaComissao | undefined,
  tabelaId: string,
): number => {
  if (!politica) return 0
  const mapa = politica.percTabelas
  if (mapa) {
    const valor = numeroDe(mapa[tabelaId])
    if (valor != null) return valor
  }
  const legado: Record<string, number | undefined> = {
    '1': politica.percTabela1,
    '2': politica.percTabela2,
    '3': politica.percTabela3,
  }
  return legado[tabelaId] ?? 0
}

/**
 * Percentual da política para um documento inteiro quando a linha não
 * especifica tabela — usa a tabela geral do documento.
 */
export const percentualDaPolitica = (
  politica: PoliticaComissao | undefined,
  documento: Documento,
): number => percentualDaTabela(politica, documento.tabelaPreco)

/**
 * Comissão do documento, linha a linha:
 * - fixa_venda: percentual fixo sobre o total negociado do item;
 * - sobre_tabela: percentual da política PARA A TABELA DA LINHA
 *   (percTabelas dinâmico, com fallback legado T1/T2/T3);
 * - sobre_grupo_filho: percentual de comissão do grupo do produto.
 */
export const comissaoDoDocumento = (
  documento: Documento,
  produtos: Produto[],
  vendedores: Vendedor[],
  politicas: PoliticaComissao[],
  tabelas: TabelaPreco[],
  gruposFilhos: GrupoFilho[] = [],
): ComissaoDocumento => {
  const mapaProdutos = new Map(produtos.map((p) => [p.codigo, p]))
  const mapaTabelas = new Map(tabelas.map((t) => [t.id, t]))
  const vendedor = vendedores.find((v) => v.id === documento.vendedorId)
  const politicaId = vendedor?.politicaComissaoId ?? ''
  const politica = politicas.find((p) => p.id === politicaId && p.ativo)

  const linhas: LinhaComissao[] = []
  let bloqueio: string | undefined
  if (!vendedor) bloqueio = 'Vendedor do documento não encontrado no cadastro.'
  else if (!politica) bloqueio = 'Política de comissão do vendedor inativa ou inexistente.'

  // PocketBase devolve json vazio como null — documento sem itens não crasha,
  // retorna comissão zero (mesma régua do pipeline de produtos)
  for (const item of documento.itens ?? []) {
    const produto = mapaProdutos.get(item.codigo)
    const tabelaId = tabelaDoItem(item, documento.tabelaPreco)
    const tabela = mapaTabelas.get(tabelaId)
    const base = item.total
    let percentual = 0

    if (politica) {
      if (politica.tipo === 'fixa_venda') percentual = politica.percentualFixo ?? 0
      else if (politica.tipo === 'sobre_tabela') percentual = percentualDaTabela(politica, tabelaId)
      else if (politica.tipo === 'sobre_grupo_filho')
        percentual =
          gruposFilhos.find((g) => g.nome === produto?.grupoFilho)?.percentualComissao ?? 0
    }

    linhas.push({
      codigo: item.codigo,
      produto: item.descricao,
      grupoFilho: item.grupoFilho,
      tabela: tabela?.nome ?? tabelaId,
      base,
      percentual,
      valor: calcularComissao(base, percentual),
    })
  }

  return {
    politicaId,
    politicaNome: politica?.nome ?? documento.comissaoSnapshot?.politicaNome ?? '',
    modalidade: politica?.tipo ?? documento.comissaoSnapshot?.modalidade ?? 'fixa_venda',
    vigenciaInicio: politica?.vigenciaInicio ?? documento.comissaoSnapshot?.vigenciaInicio ?? '',
    linhas,
    total: linhas.reduce((s, l) => s + l.valor, 0),
    calculadaEm: new Date().toISOString(),
    bloqueio,
  }
}

/**
 * Teto de desconto (%) de UM item na tabela da sua linha: maior faixa de
 * valor cujo limite mínimo ainda cabe no total negociado do item.
 */
export const tetoDescontoDaLinha = (
  item: ItemDocumento,
  tabelaPrecoGeral: string,
  tabelas: TabelaPreco[],
): number => {
  const tabelaId = tabelaDoItem(item, tabelaPrecoGeral)
  const tabela = tabelas.find((t) => t.id === tabelaId)
  return tetoDescontoDoItem(tabela, item.precoTabela * item.quantidade)
}

export { tetoDescontoDoItem }
