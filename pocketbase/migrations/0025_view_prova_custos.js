/**
 * 0025 — Coleção view TEMPORÁRIA de prova (remover depois de lida).
 *
 * Expõe as somas e contagens dos dois lados (produtos × custosProduto),
 * lidas do banco no momento em que a view é criada. Regras nulas = só
 * superusuário — nada público. É apenas o mecanismo de verificação da
 * migration de backfill; nenhuma regra de API de produtos ou
 * configuracoesSite é tocada.
 */
migrate(
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('custosProva')
      app.delete(col)
    } catch (_) {}
  },
  (app) => {
    const viewQuery = `
      SELECT
        (ROW_NUMBER() OVER()) AS id,
        (SELECT COUNT(*) FROM produtos) AS totalProdutos,
        (SELECT COUNT(*) FROM custosProduto) AS totalCustosProduto,
        (SELECT COUNT(*) FROM custosProduto WHERE codigo NOT IN (SELECT codigo FROM produtos)) AS orfaos,
        (SELECT COUNT(*) FROM produtos WHERE custo = 0) AS produtosCustoZero,
        (SELECT COUNT(*) FROM custosProduto WHERE custo = 0) AS copiaCustoZero,
        (SELECT CAST(SUM(custo) AS REAL) FROM produtos) AS somaProdutos,
        (SELECT CAST(SUM(custo) AS REAL) FROM custosProduto) AS somaCustosProduto
    `
    const col = new Collection({
      name: 'custosProva',
      type: 'view',
      viewQuery: viewQuery,
      listRule: null,
      viewRule: null,
    })
    app.save(col)
  },
)
