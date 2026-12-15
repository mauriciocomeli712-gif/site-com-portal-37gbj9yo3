import type {
  AcrescimoFinanceiroDocumento,
  CondicaoPagamento,
  Documento,
  ItemDocumento,
} from '@/types'

/**
 * Acréscimo financeiro de condições de pagamento:
 * - modo "fixo": o percentual incide uma única vez sobre a base do pedido;
 * - modo "mensal": meses = teto(prazoDias / 30), mínimo 1 — boleto 90 dias =
 *   3 meses (2,09% a.m. → 6,27%).
 * Percentual zero ou condição sem configuração = sem acréscimo (total igual
 * ao comportamento anterior — pedidos antigos continuam somando igual).
 *
 * Desde a v0.0.115 o acréscimo NÃO gera mais linha própria nos totais: ele é
 * embutido no preço unitário de cada item (snapshot precoUnitarioFinal) e
 * explicado pela nota de transparência (notaAcrescimoItens).
 */

/** Meses de financiamento do prazo: teto(dias/30), mínimo 1. */
export const mesesDoPrazo = (prazoDias: number): number =>
  Math.max(1, Math.ceil((prazoDias || 0) / 30))

/** Percentual efetivo do acréscimo (0 quando a condição não tem acréscimo). */
export const percentualAcrescimo = (
  condicao:
    | Pick<CondicaoPagamento, 'acrescimoPercentual' | 'acrescimoModo' | 'prazoDias'>
    | undefined,
): number => {
  const p = condicao?.acrescimoPercentual ?? 0
  if (!p || p <= 0) return 0
  return condicao?.acrescimoModo === 'mensal' ? p * mesesDoPrazo(condicao?.prazoDias ?? 0) : p
}

/** Calcula percentual + valor do acréscimo sobre a base (itens − descontos). */
export const calcularAcrescimo = (
  condicao:
    | Pick<CondicaoPagamento, 'nome' | 'acrescimoPercentual' | 'acrescimoModo' | 'prazoDias'>
    | undefined,
  base: number,
): AcrescimoFinanceiroDocumento => {
  const percentual = percentualAcrescimo(condicao)
  const valor = Math.round(base * (percentual / 100) * 100) / 100
  return {
    condicaoNome: condicao?.nome || undefined,
    percentual,
    modo: condicao?.acrescimoModo === 'mensal' ? 'mensal' : 'fixo',
    valor,
    meses:
      condicao?.acrescimoModo === 'mensal' ? mesesDoPrazo(condicao?.prazoDias ?? 0) : undefined,
  }
}

/** Rótulo humano do acréscimo: "1,5%", "2,09% ao mês (3 meses)"… */
export const rotuloAcrescimo = (
  condicao: Pick<CondicaoPagamento, 'nome' | 'acrescimoPercentual' | 'acrescimoModo' | 'prazoDias'>,
): string => {
  if (!condicao) return ''
  const p = Number(condicao.acrescimoPercentual) || 0
  if (!p || p <= 0) return ''
  if (condicao.acrescimoModo === 'mensal') {
    const meses = mesesDoPrazo(Number(condicao.prazoDias) || 0)
    return `${percentualTxt(p)} ao mês (${meses} ${meses === 1 ? 'mês' : 'meses'})`
  }
  return percentualTxt(p)
}

const percentualTxt = (v: number): string => {
  const fixado = Math.round(v * 100) / 100
  return `${String(fixado).replace('.', ',')}%`
}

/** Unitário EXIBIDO de um item do documento: o snapshot precoUnitarioFinal
 *  quando existe (emissões novas) e, em documentos antigos que gravaram só o
 *  acréscimo no total, o negociado × (1 + %) — mesma matemática do esquema
 *  atual, pois a base do acréscimo era exatamente a soma dos líquidos. */
export const unitarioDoItem = (
  item: Pick<ItemDocumento, 'precoUnitarioFinal' | 'precoNegociado'>,
  documento: Pick<Documento, 'acrescimoFinanceiro'>,
): number => {
  if (item.precoUnitarioFinal !== undefined) return item.precoUnitarioFinal
  const p = documento.acrescimoFinanceiro?.percentual ?? 0
  const fator = p > 0 ? 1 + p / 100 : 1
  return Math.round(item.precoNegociado * fator * 100) / 100
}

/**
 * Nota de transparência dos itens (Opção A), a partir do snapshot gravado no
 * documento: usa só os dados da emissão, sem depender da condição atual.
 * Ex.: "Os preços deste orçamento já incluem acréscimo financeiro de 6,27%
 * referente à condição: Boleto 30/60/90". Vazia quando não há acréscimo.
 */
export const notaAcrescimoItens = (
  snapshot: AcrescimoFinanceiroDocumento,
  tipo: Documento['tipo'] = 'orcamento',
): string => {
  if (!snapshot.percentual || snapshot.percentual <= 0) return ''
  const documento = snapshot.condicaoNome ? `referente à condição: ${snapshot.condicaoNome}` : ''
  return [
    `Os preços deste ${tipo} já incluem acréscimo financeiro de`,
    percentualTxt(snapshot.percentual),
    documento,
  ]
    .filter(Boolean)
    .join(' ')
}

/**
 * Rótulo a partir do snapshot gravado no documento (exibição em detalhe/PDF):
 * usa só os dados da emissão, sem depender da condição atual do cadastro.
 */
export const rotuloAcrescimoSnapshot = (snapshot: AcrescimoFinanceiroDocumento): string => {
  if (!snapshot.percentual || snapshot.percentual <= 0) return ''
  const pct = percentualTxt(snapshot.percentual)
  if (snapshot.modo === 'mensal' && snapshot.meses && snapshot.meses > 1)
    return `${percentualTxt(Math.round((snapshot.percentual / snapshot.meses) * 100) / 100)} ao mês (${snapshot.meses} meses = ${pct})`
  return pct
}
