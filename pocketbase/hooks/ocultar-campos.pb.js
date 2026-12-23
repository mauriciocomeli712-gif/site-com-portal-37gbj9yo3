// Esconde campos sensíveis das respostas ANÔNIMAS (sem token).
// Requisições autenticadas (admin ou vendedor) recebem todos os campos.
// emailGestor NÃO é escondido: o rodapé público e a página de orçamento dependem dele.
// Usa onRecordEnrich (roda na serialização de cada registro, em list e view),
// porque o hide feito depois de e.next() nos hooks de request chega tarde.

onRecordEnrich(
  (e) => {
    if (!e.requestInfo.auth) {
      const colecao = e.record.collection().name
      let campos = []
      if (colecao === 'produtos') campos = ['custo']
      if (colecao === 'configuracoesSite')
        campos = ['margemMinima', 'pisoNegociacaoPercentual', 'limiteBonificacao']
      for (const campo of campos) e.record.hide(campo)
    }
    e.next()
  },
  'produtos',
  'configuracoesSite',
)
