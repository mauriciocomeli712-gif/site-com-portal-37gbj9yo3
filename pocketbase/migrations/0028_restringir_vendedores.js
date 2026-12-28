/**
 * 0028 — Ponto 2 do diagnóstico de segurança (Skip).
 * Restringe a LEITURA da coleção "vendedores": list/view passam a exigir
 * role "admin". Regras de escrita não são alteradas.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('vendedores')
    col.listRule = '@request.auth.role = "admin"'
    col.viewRule = '@request.auth.role = "admin"'
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('vendedores')
    col.listRule = "@request.auth.id != ''"
    col.viewRule = "@request.auth.id != ''"
    app.save(col)
  },
)
