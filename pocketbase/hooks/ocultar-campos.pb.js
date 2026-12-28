/// <reference path="../pb_data/types.d.ts" />
/**
 * Oculta campos sensíveis de requisições SEM usuário autenticado (e.auth vazio):
 * - produtos: campo "custo"
 * - configuracoesSite: margemMinima, pisoNegociacaoPercentual, limiteBonificacao
 * "emailGestor" continua público de propósito (rodapé e /solicitar-orcamento o usam).
 * Requisições autenticadas (admin ou vendedor) não são tocadas.
 * Padrão documentado da JSVM: record.hide() dentro de onRecordEnrich.
 * Nota: o handler roda para TODAS as coleções (a JSVM desta versão não aceita
 * nomes de coleção como parâmetro extra do registrador); a checagem é interna.
 */
onRecordEnrich((e) => {
  const anonimo = !e.auth || !e.auth.id
  if (anonimo) {
    const nome = e.record.collection().name
    if (nome === 'produtos') {
      e.record.hide('custo')
    }
    if (nome === 'configuracoesSite') {
      e.record.hide('margemMinima')
      e.record.hide('pisoNegociacaoPercentual')
      e.record.hide('limiteBonificacao')
    }
  }
  e.next()
})
