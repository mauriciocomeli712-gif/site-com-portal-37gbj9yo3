/// Fluxo de aprovação de pedidos: o select `status` da coleção documentos passa a
/// aceitar "aguardando_aprovacao" (pedido do vendedor na fila do gestor) e
/// "devolvido" (gestor devolveu para correção).
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('documentos')
    const field = col.fields.getByName('status')
    if (field && !field.values.includes('aguardando_aprovacao')) {
      field.values = [...field.values, 'aguardando_aprovacao', 'devolvido']
      app.save(col)
    }
  },
  (app) => {
    // volta registros nos novos status para "rascunho" antes de retirar os valores
    const col = app.findCollectionByNameOrId('documentos')
    const field = col.fields.getByName('status')
    if (!field) return
    const docs = app.findRecordsByFilter(
      'documentos',
      "status = 'aguardando_aprovacao' || status = 'devolvido'",
      '',
      0,
      0,
    )
    for (const doc of docs) {
      doc.set('status', 'rascunho')
      app.save(doc)
    }
    field.values = field.values.filter((v) => v !== 'aguardando_aprovacao' && v !== 'devolvido')
    app.save(col)
  },
)
