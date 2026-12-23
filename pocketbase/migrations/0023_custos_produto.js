/**
 * Coleção custosProduto — cópia privada dos custos (FRENTE ADITIVA).
 *
 * Coleção nova, sem tocar em nenhum campo de produtos ou configuracoesSite.
 * Campos: codigo (texto) e custo (número), um registro por produto.
 *
 * Regras de API: list, view e create exigem autenticação
 * (`@request.auth.id != ''`); update e delete também, nada público.
 *
 * O backfill copia codigo + custo de TODOS os produtos (inclusive custo 0),
 * idempotente: consulta por codigo antes de cada create e atualiza em vez de
 * duplicar. Em base vazia (replay em cópia do projeto) é no-op — e, quando o
 * replay acontece, os produtos ainda não existem, então nada é criado.
 */
migrate(
  (app) => {
    let col
    try {
      col = app.findCollectionByNameOrId('custosProduto')
    } catch (_) {
      col = null
    }

    if (!col) {
      col = new Collection({
        name: 'custosProduto',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != ''",
        deleteRule: "@request.auth.id != ''",
        fields: [
          { name: 'codigo', type: 'text', required: true, min: 1, max: 100 },
          { name: 'custo', type: 'number', required: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_custos_produto_codigo ON custosProduto (codigo)'],
      })
      app.save(col)
    }

    // Backfill idempotente: um registro por produto, codigo → custo.
    const produtos = app.findRecordsByFilter('produtos', '', '-created', 0, 0)
    let criados = 0
    let atualizados = 0
    for (const p of produtos) {
      const codigo = p.getString('codigo')
      const custo = p.getFloat('custo')
      let rec
      try {
        rec = app.findFirstRecordByFilter(
          'custosProduto',
          "codigo = '" + codigo.replace(/'/g, "''") + "'",
        )
        if (rec.getFloat('custo') !== custo) {
          rec.set('custo', custo)
          app.save(rec)
          atualizados++
        } else {
          rec.set('custo', custo) // garante mesmo em igualdade silenciosa
          atualizados += 0
        }
      } catch (_) {
        rec = new Record(col)
        rec.set('codigo', codigo)
        rec.set('custo', custo)
        app.save(rec)
        criados++
      }
    }
    console.log(
      '[0023] backfill custosProduto: produtos=' +
        produtos.length +
        ' criados=' +
        criados +
        ' atualizados=' +
        atualizados,
    )
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('custosProduto')
      app.delete(col)
    } catch (_) {}
  },
)
