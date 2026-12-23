// Esconde campos sensíveis das respostas ANÔNIMAS (sem token).
// Requisições autenticadas (admin ou vendedor) recebem todos os campos.
// emailGestor NÃO é escondido: o rodapé público e a página de orçamento dependem dele.

onRecordsListRequest(
  (e) => {
    e.next()
    if (e.auth) return
    const colecao = e.collection ? e.collection.name : ''
    let campos = []
    if (colecao === 'produtos') campos = ['custo']
    if (colecao === 'configuracoesSite')
      campos = ['margemMinima', 'pisoNegociacaoPercentual', 'limiteBonificacao']
    for (const registro of e.records || []) {
      for (const campo of campos) registro.hide(campo)
    }
  },
  'produtos',
  'configuracoesSite',
)

onRecordsViewRequest(
  (e) => {
    e.next()
    if (e.auth) return
    const colecao = e.collection ? e.collection.name : ''
    let campos = []
    if (colecao === 'produtos') campos = ['custo']
    if (colecao === 'configuracoesSite')
      campos = ['margemMinima', 'pisoNegociacaoPercentual', 'limiteBonificacao']
    for (const campo of campos) e.record.hide(campo)
  },
  'produtos',
  'configuracoesSite',
)
