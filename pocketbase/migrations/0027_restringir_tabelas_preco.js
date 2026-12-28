/**
 * 0027 — Ponto 1 do diagnóstico de segurança (Skip).
 * Restringe SOMENTE A ESCRITA na coleção "tabelasPreco": create/update/delete
 * passam a exigir role "admin". listRule/viewRule NÃO são tocados — o vendedor
 * continua lendo as tabelas de preço para calcular valores.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('tabelasPreco')
    col.createRule = '@request.auth.role = "admin"'
    col.updateRule = '@request.auth.role = "admin"'
    col.deleteRule = '@request.auth.role = "admin"'
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('tabelasPreco')
    col.createRule = "@request.auth.id != ''"
    col.updateRule = "@request.auth.id != ''"
    col.deleteRule = "@request.auth.id != ''"
    app.save(col)
  },
)
