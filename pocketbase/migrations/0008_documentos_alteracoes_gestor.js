/// Campo alteracoesGestor na coleção documentos: snapshot JSON (item a item) do
/// que o gestor alterou ao aprovar/devolver/editar — quantidade, preço e prazo
/// com valor anterior e valor novo. O banner do vendedor no detalhe do documento
/// lê este campo além da mensagemGestor (texto do motivo/resumo).
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('documentos')
    if (!col.fields.getByName('alteracoesGestor')) {
      col.fields.add(new JSONField({ name: 'alteracoesGestor', maxSize: 400000 }))
    }
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('documentos')
    if (col.fields.getByName('alteracoesGestor')) {
      col.fields.removeByName('alteracoesGestor')
      app.save(col)
    }
  },
)
