/// <reference path="../pb_data/types.d.ts" />
/**
 * Restringe LEADS ao gestor (decisão do usuário):
 * - list/view/update/delete: só admin;
 * - create permanece público (regra vazia, como está hoje): o formulário
 *   do site é anônimo e precisa continuar gravando lead — NÃO alterado.
 *
 * Projeto: toda regra não-nula checa @request.auth e é string literal.
 * "regra vazia" ("" = público) é o estado atual do createRule e fica como está.
 */
migrate(
  (app) => {
    const colecao = app.findCollectionByNameOrId('leads')
    if (!colecao) throw new Error('Coleção leads não encontrada')

    const regraAdmin = '@request.auth.role = "admin"'
    colecao.listRule = regraAdmin
    colecao.viewRule = regraAdmin
    colecao.updateRule = regraAdmin
    colecao.deleteRule = regraAdmin
    // createRule fica como está (regra vazia = público, formulário anônimo).
    app.save(colecao)
  },
  (app) => {
    // rollback: restaura o estado anterior (qualquer logado lê/edita/apaga)
    const colecao = app.findCollectionByNameOrId('leads')
    if (!colecao) return
    const regra = '@request.auth.id != ""'
    colecao.listRule = regra
    colecao.viewRule = regra
    colecao.updateRule = regra
    colecao.deleteRule = regra
    app.save(colecao)
  },
)
