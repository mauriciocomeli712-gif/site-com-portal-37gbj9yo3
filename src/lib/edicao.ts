import type { Documento } from '@/types'

/**
 * Regra central de edição de documento:
 * - vendedor: pedido só quando devolvido (reenvio); orçamento devolvido
 *   também é editável para reenvio — e orçamentos em rascunho/enviado
 *   (legados anteriores ao fluxo de aprovação) continuam editáveis. Em
 *   aguardando_aprovacao NINGUÉM edita, exceto o gestor;
 * - admin (gestor): pode editar pedido OU orçamento AGUARDANDO aprovação —
 *   alterar valores, quantidades e condições antes de aprovar.
 */
export function orcamentoEditavel(
  doc: Documento,
  documentos: Documento[],
  perfil: 'admin' | 'vendedor' = 'vendedor',
): boolean {
  if (perfil === 'admin')
    return (
      (doc.tipo === 'pedido' || doc.tipo === 'orcamento') && doc.status === 'aguardando_aprovacao'
    )
  if (doc.tipo === 'pedido') return doc.status === 'devolvido'
  if (doc.tipo !== 'orcamento') return false
  // orçamento já convertido (tem pedido filho apontando origem) não é editável
  if (documentos.some((p) => p.pedidoOrigem === doc.id)) return false
  // devolvido → vendedor ajusta e reenvia (volta para aguardando_aprovacao)
  if (doc.status === 'devolvido') return true
  return ['rascunho', 'enviado'].includes(doc.status)
}
