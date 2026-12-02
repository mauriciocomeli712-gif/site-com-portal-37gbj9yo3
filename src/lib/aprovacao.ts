import { moeda } from '@/lib/format'

/** Status de aprovação de pedidos criados pelo vendedor (aguardando o gestor). */
export const STATUS_APROVACAO = {
  aguardando_aprovacao: 'Aguardando aprovação',
  aprovado: 'Aprovado',
  devolvido: 'Devolvido ao vendedor',
} as const

export type StatusAprovacao = keyof typeof STATUS_APROVACAO

/** Campos de item que o gestor pode alterar antes de aprovar. */
export interface ItemAprovavel {
  codigo: string
  descricao: string
  quantidade: number
  precoNegociado: number
  total: number
}

/** Uma alteração do gestor: campo do item com valor anterior e valor novo. */
export interface AlteracaoItem {
  codigo: string
  descricao: string
  campo: 'quantidade' | 'precoNegociado' | 'prazoDias'
  antes: number
  depois: number
}

/** Campos derivados (totais) que o gestor alterou no documento inteiro. */
export interface AlteracaoDocumento {
  campo: 'descontoGeral' | 'acrescimoGeral' | 'condicao'
  antes: number | string
  depois: number | string
}

/** Compara os itens originais com os editados pelo gestor, campo a campo. */
export function diferencasItens(
  originais: ItemAprovavel[],
  editados: ItemAprovavel[],
): AlteracaoItem[] {
  const alteracoes: AlteracaoItem[] = []
  for (const editado of editados) {
    const original = originais.find((item) => item.codigo === editado.codigo)
    if (!original) continue
    if (original.quantidade !== editado.quantidade)
      alteracoes.push({
        codigo: editado.codigo,
        descricao: editado.descricao,
        campo: 'quantidade',
        antes: original.quantidade,
        depois: editado.quantidade,
      })
    if (original.precoNegociado !== editado.precoNegociado)
      alteracoes.push({
        codigo: editado.codigo,
        descricao: editado.descricao,
        campo: 'precoNegociado',
        antes: original.precoNegociado,
        depois: editado.precoNegociado,
      })
    if (
      (original as { prazoDias?: number }).prazoDias !==
      (editado as { prazoDias?: number }).prazoDias
    )
      alteracoes.push({
        codigo: editado.codigo,
        descricao: editado.descricao,
        campo: 'prazoDias',
        antes: (original as { prazoDias?: number }).prazoDias ?? 0,
        depois: (editado as { prazoDias?: number }).prazoDias ?? 0,
      })
  }
  return alteracoes
}

/** Compara os totais/condição do documento antes e depois da edição do gestor. */
export function diferencasDocumento(
  original: { descontoGeral: number; acrescimoGeral: number; condicaoPagamentoId: string },
  editado: { descontoGeral: number; acrescimoGeral: number; condicaoPagamentoId: string },
): AlteracaoDocumento[] {
  const alteracoes: AlteracaoDocumento[] = []
  if (original.descontoGeral !== editado.descontoGeral)
    alteracoes.push({
      campo: 'descontoGeral',
      antes: original.descontoGeral,
      depois: editado.descontoGeral,
    })
  if (original.acrescimoGeral !== editado.acrescimoGeral)
    alteracoes.push({
      campo: 'acrescimoGeral',
      antes: original.acrescimoGeral,
      depois: editado.acrescimoGeral,
    })
  if (original.condicaoPagamentoId !== editado.condicaoPagamentoId)
    alteracoes.push({
      campo: 'condicao',
      antes: original.condicaoPagamentoId,
      depois: editado.condicaoPagamentoId,
    })
  return alteracoes
}

const ROTULO_CAMPO: Record<AlteracaoItem['campo'], string> = {
  quantidade: 'qtde',
  precoNegociado: 'preço',
  prazoDias: 'prazo',
}

function valorCampo(campo: AlteracaoItem['campo'], valor: number): string {
  if (campo === 'quantidade') return String(valor)
  if (campo === 'prazoDias') return `${valor}d`
  return moeda(valor)
}

/** Texto legível de uma alteração: "Item 2 — PARAFUSO X: qtde 10 → 8". */
export function descreverAlteracao(alteracao: AlteracaoItem, posicao: number): string {
  return `Item ${posicao} — ${alteracao.descricao}: ${ROTULO_CAMPO[alteracao.campo]} ${valorCampo(alteracao.campo, alteracao.antes)} → ${valorCampo(alteracao.campo, alteracao.depois)}`
}

const ROTULO_DOC: Record<AlteracaoDocumento['campo'], string> = {
  descontoGeral: 'desconto geral',
  acrescimoGeral: 'acréscimo geral',
  condicao: 'condição de pagamento',
}

function valorCampoDoc(
  campo: AlteracaoDocumento['campo'],
  valor: number | string,
  nomesCondicao: Record<string, string> = {},
): string {
  if (campo === 'condicao') return nomesCondicao[String(valor)] ?? (String(valor) || '—')
  return moeda(Number(valor))
}

/** Texto legível de uma alteração de documento (desconto, acréscimo ou condição). */
export function descreverAlteracaoDocumento(
  alteracao: AlteracaoDocumento,
  nomesCondicao?: Record<string, string>,
): string {
  return `${ROTULO_DOC[alteracao.campo]}: ${valorCampoDoc(alteracao.campo, alteracao.antes, nomesCondicao)} → ${valorCampoDoc(alteracao.campo, alteracao.depois, nomesCondicao)}`
}

/**
 * Mensagem persistida no documento (mensagemGestor) com TUDO que o gestor
 * mexeu: alterações de itens (qtde, preço, prazo) e de documento (desconto,
 * acréscimo, condição), além do comentário do gestor.
 */
export function montarMensagemAlteracoes(params: {
  acao: 'aprovado' | 'devolvido' | 'salvo_edicao'
  alteracoes: AlteracaoItem[]
  alteracoesDoc: AlteracaoDocumento[]
  itensOrdem: string[]
  nomesCondicao?: Record<string, string>
  comentario: string
}): string {
  const { alteracoes, alteracoesDoc, itensOrdem, nomesCondicao, comentario } = params
  const linhas: string[] = []
  if (alteracoes.length === 0 && alteracoesDoc.length === 0) {
    if (comentario.trim()) linhas.push(`Comentário do gestor: ${comentario.trim()}`)
    return linhas.join('\n')
  }
  linhas.push('Alterações do gestor:')
  for (const alteracao of alteracoes) {
    const posicao = itensOrdem.indexOf(alteracao.codigo) + 1
    linhas.push(`• ${descreverAlteracao(alteracao, posicao)}`)
  }
  for (const alteracao of alteracoesDoc) {
    linhas.push(`• ${descreverAlteracaoDocumento(alteracao, nomesCondicao)}`)
  }
  if (comentario.trim()) linhas.push(`Comentário do gestor: ${comentario.trim()}`)
  return linhas.join('\n')
}

/** Corpo do aviso ao vendedor com número, ação, alterações e comentário do gestor. */
export function montarMensagemAprovacao(params: {
  numero: string
  acao: 'aprovado' | 'devolvido'
  alteracoes: AlteracaoItem[]
  alteracoesDoc?: AlteracaoDocumento[]
  itensOrdem: string[]
  nomesCondicao?: Record<string, string>
  comentario: string
}): string {
  const {
    numero,
    acao,
    alteracoes,
    alteracoesDoc = [],
    itensOrdem,
    nomesCondicao,
    comentario,
  } = params
  const linhas: string[] = []
  if (acao === 'devolvido') {
    linhas.push(`O documento ${numero} foi devolvido para correção.`)
  } else if (alteracoes.length > 0 || alteracoesDoc.length > 0) {
    linhas.push(`O documento ${numero} foi aprovado com alterações do gestor:`)
  } else {
    linhas.push(`O documento ${numero} foi aprovado sem alterações.`)
  }
  for (const alteracao of alteracoes) {
    const posicao = itensOrdem.indexOf(alteracao.codigo) + 1
    linhas.push(`• ${descreverAlteracao(alteracao, posicao)}`)
  }
  for (const alteracao of alteracoesDoc) {
    linhas.push(`• ${descreverAlteracaoDocumento(alteracao, nomesCondicao)}`)
  }
  if (comentario.trim()) linhas.push(`Comentário do gestor: ${comentario.trim()}`)
  return linhas.join('\n')
}
