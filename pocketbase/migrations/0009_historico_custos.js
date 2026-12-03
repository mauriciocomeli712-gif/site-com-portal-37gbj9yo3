/// Coleção historicoCustos: um registro por alteração de custo de produto.
/// Preenchida pelo app nos dois caminhos de mudança de custo (modal rápido de
/// custo individual e importação CSV em massa) — o app grava e lê com sessão
/// (garantirAuthPb), então as regras replicam o padrão @request.auth.id != ''
/// das coleções da 0001. O produto guarda o id cru do registro + o código em
/// texto (o código sobrevive mesmo se o produto for excluído depois).
migrate(
  (app) => {
    // idempotente: nada a fazer se a coleção já existe (no-op em banco vazio)
    try {
      app.findCollectionByNameOrId('historicoCustos')
      return
    } catch (_) {}

    const collection = new Collection({
      name: 'historicoCustos',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: null,
      fields: [
        { name: 'produto', type: 'text', required: true },
        { name: 'codigo', type: 'text', required: true },
        // custo anterior é opcional: produto que nunca teve custo fica como vazio ("—")
        { name: 'custoAnterior', type: 'number' },
        { name: 'custoNovo', type: 'number', required: true },
        // data da alteração (dd/mm/aaaa hh:mm na tela); idempotente com o autodate
        { name: 'dataAlteracao', type: 'date' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_historico_custos_produto ON historicoCustos (produto, created)'],
    })
    app.save(collection)
  },
  (app) => {
    try {
      const collection = app.findCollectionByNameOrId('historicoCustos')
      app.delete(collection)
    } catch (_) {}
  },
)
