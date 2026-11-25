///
/// Coleção `tabelasPreco`: tabelas de preço dinâmicas do Portal Solar.
/// - `margem`       : margem global padrão (preço = custo ÷ (1 − margem))
/// - `faixas`       : JSON [{ valorMinimo, descontoMaximo }] — teto de desconto por valor do item
/// - `margensGrupo` : JSON { "Nome do grupo": margem% } — margem por grupo pai/filho (0/ausente = global)
/// - `ativo`, `ordem`: controle de exibição nos seletores
/// - `legado`       : nome legado ("1"/"2"/"3") para mapear documentos antigos com tabelaPreco numérico
///
/// Além disso a coleção `politicasComissao` ganha o campo json `percTabelas`
/// (chave = id da tabela) para a comissão "sobre_tabela" com N tabelas.
///
migrate(
  (app) => {
    const colecao = new Collection({
      type: 'base',
      name: 'tabelasPreco',
      listRule: '',
      viewRule: '',
      createRule: '',
      updateRule: '',
      deleteRule: '',
      fields: [
        { type: 'text', name: 'nome', required: true, presentable: true },
        { type: 'number', name: 'margem', required: true, onlyInt: false },
        { type: 'json', name: 'faixas', maxSize: 2000000 },
        { type: 'json', name: 'margensGrupo', maxSize: 2000000 },
        { type: 'bool', name: 'ativo' },
        { type: 'number', name: 'ordem', onlyInt: true },
        { type: 'text', name: 'legado' },
        { type: 'autodate', name: 'created', onCreate: true },
        { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
      ],
    })
    app.save(colecao)

    // política ganha o mapa de percentuais por tabela (comissão sobre_tabela com N tabelas)
    const politicas = app.findCollectionByNameOrId('politicasComissao')
    if (!politicas.fields.getByName('percTabelas')) {
      politicas.fields.add(new JSONField({ name: 'percTabelas', maxSize: 2000000 }))
      app.save(politicas)
    }

    // seed das três tabelas legadas: os documentos antigos guardam 1/2/3 e continuam abrindo.
    // O seed usa a REFERÊNCIA da coleção salva (new Record('nome', ...) causa panic nil pointer).
    const salva = app.findCollectionByNameOrId('tabelasPreco')
    const seed = [
      { legado: '1', nome: 'Tabela 1 — Atacado', margem: 35, ordem: 1 },
      { legado: '2', nome: 'Tabela 2 — Varejo', margem: 25, ordem: 2 },
      { legado: '3', nome: 'Tabela 3 — Oferta', margem: 15, ordem: 3 },
    ]
    for (const item of seed) {
      const registro = new Record(salva)
      registro.set('nome', item.nome)
      registro.set('margem', item.margem)
      registro.set('faixas', [])
      registro.set('margensGrupo', {})
      registro.set('ativo', true)
      registro.set('ordem', item.ordem)
      registro.set('legado', item.legado)
      app.save(registro)
    }
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('tabelasPreco'))
  },
)
