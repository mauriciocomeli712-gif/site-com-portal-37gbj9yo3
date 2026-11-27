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

export interface AlteracaoItem {
  codigo: string
  descricao: string
  campo: 'quantidade' | 'precoNegociado'
  antes: number
  depois: number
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
  }
  return alteracoes
}

const ROTULO_CAMPO: Record<AlteracaoItem['campo'], string> = {
  quantidade: 'qtde',
  precoNegociado: 'preço',
}

function valorCampo(campo: AlteracaoItem['campo'], valor: number): string {
  return campo === 'quantidade' ? String(valor) : moeda(valor)
}

/** Texto legível de uma alteração: "Item 2 — PARAFUSO X: qtde 10 → 8". */
export function descreverAlteracao(alteracao: AlteracaoItem, posicao: number): string {
  return `Item ${posicao} — ${alteracao.descricao}: ${ROTULO_CAMPO[alteracao.campo]} ${valorCampo(alteracao.campo, alteracao.antes)} → ${valorCampo(alteracao.campo, alteracao.depois)}`
}

/** Corpo do aviso ao vendedor com número, ação, alterações e comentário do gestor. */
export function montarMensagemAprovacao(params: {
  numero: string
  acao: 'aprovado' | 'devolvido'
  alteracoes: AlteracaoItem[]
  itensOrdem: string[]
  comentario: string
}): string {
  const { numero, acao, alteracoes, itensOrdem, comentario } = params
  const linhas: string[] = []
  if (acao === 'devolvido') {
    linhas.push(`O documento ${numero} foi devolvido para correção.`)
  } else if (alteracoes.length > 0) {
    linhas.push(`O documento ${numero} foi aprovado com alterações do gestor:`)
  } else {
    linhas.push(`O documento ${numero} foi aprovado sem alterações.`)
  }
  for (const alteracao of alteracoes) {
    const posicao = itensOrdem.indexOf(alteracao.codigo) + 1
    linhas.push(`• ${descreverAlteracao(alteracao, posicao)}`)
  }
  if (comentario.trim()) linhas.push(`Comentário do gestor: ${comentario.trim()}`)
  return linhas.join('\n')
}
