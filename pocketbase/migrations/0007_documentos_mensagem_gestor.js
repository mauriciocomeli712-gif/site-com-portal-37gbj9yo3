/// Campo mensagemGestor na coleção documentos: guarda o resumo detalhado (item
/// a item) das alterações que o gestor fez ao aprovar/devolver um pedido — o
/// vendedor lê esse texto no banner do detalhe do pedido.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('documentos')
    if (!col.fields.getByName('mensagemGestor')) {
      col.fields.add(new TextField({ name: 'mensagemGestor' }))
    }
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('documentos')
    if (col.fields.getByName('mensagemGestor')) {
      col.fields.removeByName('mensagemGestor')
      app.save(col)
    }
  },
)
