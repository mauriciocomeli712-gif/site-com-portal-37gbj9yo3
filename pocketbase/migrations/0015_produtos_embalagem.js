/**
 * Embalagem na coleção produtos: quantidade que vem na caixa e no palete.
 * Campos numéricos opcionais (vazio = não informado). Aceitam decimal, porque
 * há itens vendidos fracionados (ex.: 2,5 un. por caixa).
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('produtos')
    if (!col.fields.getByName('quantidadePorCaixa')) {
      col.fields.add(new NumberField({ name: 'quantidadePorCaixa', min: 0 }))
    }
    if (!col.fields.getByName('quantidadePorPallet')) {
      col.fields.add(new NumberField({ name: 'quantidadePorPallet', min: 0 }))
    }
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('produtos')
    if (col.fields.getByName('quantidadePorCaixa')) col.fields.removeByName('quantidadePorCaixa')
    if (col.fields.getByName('quantidadePorPallet')) col.fields.removeByName('quantidadePorPallet')
    app.save(col)
  },
)
