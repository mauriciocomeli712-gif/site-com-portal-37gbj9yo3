/**
 * 0023b — Backfill dos custos para custosProduto, idempotente.
 *
 * Coleção custosProduto já criada em 0023 (código + custo, regras de API
 * exigindo autenticação). Esta migração copia codigo + custo de TODOS os
 * produtos (inclusive custo 0), um registro por produto: consulta por codigo
 * antes de cada create e atualiza o registro existente em vez de duplicar.
 * Rodar de novo não duplica (re-executa como atualização). Em base vazia é
 * no-op. Loga contagens e a soma dos custos dos dois lados para a prova.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('custosProduto')

    const produtos = app.findRecordsByFilter('produtos', '', '-created', 0, 0)
    let criados = 0
    let atualizados = 0
    let somaProdutos = 0

    for (const p of produtos) {
      const codigo = p.getString('codigo')
      const custo = p.getFloat('custo')
      somaProdutos += custo

      let rec = null
      try {
        rec = app.findFirstRecordByFilter(
          'custosProduto',
          "codigo = '" + codigo.replace(/'/g, "''") + "'",
        )
      } catch (_) {
        rec = null
      }

      if (rec) {
        if (rec.getFloat('custo') !== custo) {
          rec.set('custo', custo)
          app.save(rec)
        }
        atualizados++
      } else {
        const novo = new Record(col)
        novo.set('codigo', codigo)
        novo.set('custo', custo)
        app.save(novo)
        criados++
      }
    }

    // Prova: soma e contagem dos dois lados, lidas do banco após a cópia.
    let somaCustosProduto = 0
    const copiados = app.findRecordsByFilter('custosProduto', '', '', 0, 0)
    for (const r of copiados) {
      somaCustosProduto += r.getFloat('custo')
    }

    console.log(
      '[0023b] produtos=' +
        produtos.length +
        ' custosProduto=' +
        copiados.length +
        ' criados=' +
        criados +
        ' atualizados=' +
        atualizados +
        ' somaProdutos=' +
        somaProdutos.toFixed(2) +
        ' somaCustosProduto=' +
        somaCustosProduto.toFixed(2),
    )
  },
  (app) => {
    // down: remove apenas os registros copiados que ainda correspondem 1:1 a um produto
    try {
      const registros = app.findRecordsByFilter('custosProduto', '', '', 0, 0)
      for (const r of registros) {
        try {
          app.findFirstRecordByFilter(
            'produtos',
            "codigo = '" + r.getString('codigo').replace(/'/g, "''") + "'",
          )
          app.delete(r)
        } catch (_) {}
      }
    } catch (_) {}
  },
)
