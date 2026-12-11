/// Acréscimo financeiro das condições de pagamento:
/// - condicoesPagamento: acrescimoPercentual (number, 0 = sem acréscimo) e
///   acrescimoModo (text select: "fixo" = % no pedido, "mensal" = % ao mês).
/// - documentos: acrescimoFinanceiro (json snapshot: percentual, modo, valor,
///   meses e nome da condição na emissão).
/// Idempotente: só adiciona o campo quando ainda não existe.
migrate(
  (app) => {
    const cond = app.findCollectionByNameOrId('condicoesPagamento')
    if (!cond.fields.getByName('acrescimoPercentual')) {
      cond.fields.add(new NumberField({ name: 'acrescimoPercentual' }))
    }
    if (!cond.fields.getByName('acrescimoModo')) {
      const campo = new SelectField({
        name: 'acrescimoModo',
        maxSelect: 1,
        values: ['fixo', 'mensal'],
      })
      campo.presentable = false
      cond.fields.add(campo)
    }
    app.save(cond)

    const docs = app.findCollectionByNameOrId('documentos')
    if (!docs.fields.getByName('acrescimoFinanceiro')) {
      docs.fields.add(new JSONField({ name: 'acrescimoFinanceiro', maxSize: 2000000 }))
    }
    app.save(docs)
  },
  (app) => {
    const cond = app.findCollectionByNameOrId('condicoesPagamento')
    for (const nome of ['acrescimoPercentual', 'acrescimoModo']) {
      if (cond.fields.getByName(nome)) cond.fields.removeByName(nome)
    }
    app.save(cond)

    const docs = app.findCollectionByNameOrId('documentos')
    if (docs.fields.getByName('acrescimoFinanceiro')) {
      docs.fields.removeByName('acrescimoFinanceiro')
      app.save(docs)
    }
  },
)
