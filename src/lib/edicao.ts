import type { Documento } from '@/types'

/**
 * Um orçamento é editável quando está aberto: tipo orçamento, status
 * rascunho/enviado e ainda SEM pedido gerado a partir dele. O vínculo de
 * conversão vive no pedido (pedidoOrigem = id do orçamento), então a checagem
 * precisa varrer a lista completa de documentos.
 */
export const orcamentoEditavel = (documento: Documento, todos: Documento[]): boolean =>
  documento.tipo === 'orcamento' &&
  (documento.status === 'rascunho' || documento.status === 'enviado') &&
  !todos.some((item) => item.pedidoOrigem === documento.id)
