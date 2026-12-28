/// <reference path="../pb_data/types.d.ts" />
/**
 * vendedores: update/delete = admin (leitura já era admin-only desde a 0028).
 * Confirmado antes no src/: nenhum fluxo de vendedor grava em vendedores —
 * gravação só acontece no sincronizar (colecao 'vendedores') disparado por
 * telas de admin (AdminSellersPage).
 */
migrate(
  (app) => {
    const colecao = app.findCollectionByNameOrId('vendedores')
    if (!colecao) throw new Error('Coleção vendedores não encontrada')
    colecao.updateRule = '@request.auth.role = "admin"'
    colecao.deleteRule = '@request.auth.role = "admin"'
    app.save(colecao)
  },
  (app) => {
    const colecao = app.findCollectionByNameOrId('vendedores')
    if (!colecao) return
    colecao.updateRule = '@request.auth.id != ""'
    colecao.deleteRule = '@request.auth.id != ""'
    app.save(colecao)
  },
)
