//
// Seed idempotente das condições de pagamento de EXEMPLO com acréscimo
// financeiro, citadas no pedido do usuário:
// - "Cartão de crédito 2x"  — 1,5% fixo no pedido;
// - "Boleto 30/60/90"       — 2,09% ao mês (90 dias = 3 meses = 6,27%).
// Só CRIA quando não existe registro com o mesmo nome — nunca sobrescreve
// nem altera condições já cadastradas pelo usuário (À vista Entrega,
// Cheque - 28, Boleto - 28/56, 30/60/90 etc.).
//
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('condicoesPagamento')

    const garantir = (nome, prazoDias, parcelas, percentual, modo, obs) => {
      let existente = null
      try {
        existente = app.findFirstRecordByFilter(col, "nome = '" + nome.replace(/'/g, "''") + "'")
      } catch (_) {}
      if (existente !== null) return // já existe: não mexe
      const r = new Record(col)
      r.set('nome', nome)
      r.set('prazoDias', prazoDias)
      r.set('parcelas', parcelas)
      r.set('descontoPercentual', 0)
      r.set('acrescimoPercentual', percentual)
      r.set('acrescimoModo', modo)
      r.set('ativo', true)
      r.set('observacoes', obs)
      app.save(r)
    }

    garantir('Cartão de crédito 2x', 30, 2, 1.5, 'fixo', 'Acréscimo financeiro de 1,5% no pedido.')
    garantir(
      'Boleto 30/60/90',
      90,
      3,
      2.09,
      'mensal',
      'Acréscimo financeiro de 2,09% ao mês (90 dias = 3 meses = 6,27%).',
    )
  },
  (app) => {
    // down: nada a desfazer — o seed nunca apaga dados do usuário
  },
)
