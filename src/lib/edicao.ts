import type { Documento } from '@/types'

/**
 * Regra central de edição de documento:
 * - vendedor: só orçamento em rascunho ou enviado (pedido NUNCA, e em
 *   aguardando_aprovacao muito menos — quem edita ali é o gestor);
 * - admin (gestor): pode editar o pedido AGUARDANDO aprovação — alterar
 *   valores, quantidades e condições antes de aprovar.
 */
export function orcamentoEditavel(
  doc: Documento,
  documentos: Documento[],
  perfil: 'admin' | 'vendedor' = 'vendedor',
): boolean {
  if (perfil === 'admin') return doc.tipo === 'pedido' && doc.status === 'aguardando_aprovacao'
  if (doc.tipo === 'pedido') return doc.status === 'devolvido'
  if (doc.tipo !== 'orcamento') return false
  if (!['rascunho', 'enviado'].includes(doc.status)) return false
  // orçamento já convertido (tem pedido filho apontando origem) não é editável
  return !documentos.some((p) => p.pedidoOrigem === doc.id)
}
