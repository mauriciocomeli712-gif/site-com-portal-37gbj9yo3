/// Tabela de preço dinâmica: documentos passam a guardar o id do registro da
/// tabela usada (texto livre — pode ser um id do PocketBase ou o legado 1|2|3).
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('documentos')
    if (!col.fields.getByName('tabelaPrecoId')) {
      col.fields.add(new TextField({ name: 'tabelaPrecoId' }))
    }
    app.save(col)

    // Backfill: documentos existentes apontam a tabela legada 1|2|3 — copiar para
    // o campo novo. Para cada valor legado, usa o id da tabela marcada como legado
    // ('1'|'2'|'3') se existir; senão, a tabela de mesma ordem.
    const tabelas = app.findRecordsByFilter('tabelasPreco', '', 'ordem', 0, 0)
    const docs = app.findRecordsByFilter('documentos', '', '', 0, 0)
    for (const doc of docs) {
      if (doc.getString('tabelaPrecoId')) continue
      const legado = String(doc.getInt('tabelaPreco') || 1)
      const tabela =
        tabelas.find((t) => t.getString('legado') === legado) ||
        tabelas.find((t) => String(t.getInt('ordem')) === legado)
      if (tabela) {
        doc.set('tabelaPrecoId', tabela.id)
        app.save(doc)
      }
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('documentos')
    if (col.fields.getByName('tabelaPrecoId')) {
      col.fields.removeByName('tabelaPrecoId')
      app.save(col)
    }
  },
)
