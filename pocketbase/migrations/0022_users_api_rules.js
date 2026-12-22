migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('users')
    const ADMIN = '@request.auth.role = "admin"'
    const PROPRIO = 'id = @request.auth.id'
    col.listRule = ADMIN + ' || ' + PROPRIO
    col.viewRule = ADMIN + ' || ' + PROPRIO
    col.createRule = ADMIN
    col.updateRule = ADMIN + ' || ' + PROPRIO
    col.deleteRule = ADMIN
    app.save(col)
    console.log('[0022] users: admin gerencia todos; usuário vê e edita apenas a si')
  },
  (app) => {
    const col = app.findCollectionByNameOrId('users')
    col.listRule = 'id = @request.auth.id'
    col.viewRule = 'id = @request.auth.id'
    col.createRule = null
    col.updateRule = 'id = @request.auth.id'
    col.deleteRule = 'id = @request.auth.id'
    app.save(col)
  },
)
