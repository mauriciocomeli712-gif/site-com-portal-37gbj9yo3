/**
 * Migration 0001 — Portal B2B da Solar: coleções + seed idempotente.
 * Cria: gruposFilhos, produtos, clientes, vendedores, politicasComissao,
 * condicoesPagamento, configuracoesSite, documentos, leads, avisos, notificacoes.
 * Seed: admin + 4 vendedores (auth) + dados demo (produtos, clientes, documentos).
 */
const DEMO_SENHA_VENDEDORES = 'Vendas@2025'
const DEMO_SENHA_ADMIN = 'Solar@2025'

/** Mesmo algoritmo FNV-1a de src/lib/format.ts — mantém o campo senhaHash da coleção vendedores preenchido (o login real usa os usuários auth). */
function hashSenha(texto) {
  let hash = 2166136261
  for (let i = 0; i < texto.length; i += 1) {
    hash ^= texto.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}`
}

function criarColecoes(app) {
  const regraAuth = "@request.auth.id != ''"
  const regraLeituraPublica = ''

  app.save(
    new Collection({
      name: 'gruposFilhos',
      listRule: regraLeituraPublica,
      viewRule: regraLeituraPublica,
      createRule: regraAuth,
      updateRule: regraAuth,
      deleteRule: regraAuth,
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'grupoPai', type: 'text', required: true },
        { name: 'percentualComissao', type: 'number' },
        { name: 'ordemExibicao', type: 'number' },
        { name: 'ativo', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    }),
  )

  app.save(
    new Collection({
      name: 'produtos',
      listRule: regraLeituraPublica,
      viewRule: regraLeituraPublica,
      createRule: regraAuth,
      updateRule: regraAuth,
      deleteRule: regraAuth,
      fields: [
        { name: 'codigo', type: 'text', required: true },
        { name: 'descricao', type: 'text', required: true },
        { name: 'observacao', type: 'text' },
        { name: 'marca', type: 'text' },
        { name: 'custo', type: 'number' },
        { name: 'unidade', type: 'text' },
        { name: 'multiploVenda', type: 'number' },
        { name: 'pesoUnitario', type: 'number' },
        { name: 'refFornecedor', type: 'text' },
        { name: 'precoOferta', type: 'number' },
        { name: 'grupoPai', type: 'text', required: true },
        { name: 'grupoFilho', type: 'text', required: true },
        { name: 'imagem', type: 'url' },
        { name: 'ativo', type: 'bool' },
        { name: 'criadoEm', type: 'date' },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    }),
  )

  app.save(
    new Collection({
      name: 'clientes',
      listRule: regraAuth,
      viewRule: regraAuth,
      createRule: regraAuth,
      updateRule: regraAuth,
      deleteRule: regraAuth,
      fields: [
        { name: 'codigo', type: 'text', required: true },
        { name: 'fantasia', type: 'text', required: true },
        { name: 'razaoSocial', type: 'text' },
        { name: 'cnpjCpf', type: 'text' },
        { name: 'endereco', type: 'text' },
        { name: 'numero', type: 'text' },
        { name: 'bairro', type: 'text' },
        { name: 'cidade', type: 'text' },
        { name: 'uf', type: 'text' },
        { name: 'cep', type: 'text' },
        { name: 'regiao', type: 'text' },
        { name: 'vendedorPrincipal', type: 'text' },
        { name: 'whatsapp', type: 'text' },
        { name: 'nomeComprador', type: 'text' },
        { name: 'nomeDono', type: 'text' },
        { name: 'email', type: 'text' },
        { name: 'condicaoPagamentoId', type: 'text' },
        { name: 'observacoes', type: 'text' },
        { name: 'cadastradoPor', type: 'select', values: ['admin', 'vendedor'], maxSelect: 1 },
        { name: 'cadastradoPorNome', type: 'text' },
        { name: 'cadastradoEm', type: 'date' },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    }),
  )

  app.save(
    new Collection({
      name: 'vendedores',
      listRule: regraAuth,
      viewRule: regraAuth,
      createRule: regraAuth,
      updateRule: regraAuth,
      deleteRule: regraAuth,
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'politicaComissaoId', type: 'text' },
        { name: 'contato', type: 'text' },
        { name: 'email', type: 'text' },
        { name: 'usuario', type: 'text', required: true },
        { name: 'senhaHash', type: 'text', required: true },
        { name: 'ativo', type: 'bool' },
        { name: 'comissionaBonificacao', type: 'bool' },
        { name: 'metaMensal', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    }),
  )

  app.save(
    new Collection({
      name: 'politicasComissao',
      listRule: regraAuth,
      viewRule: regraAuth,
      createRule: regraAuth,
      updateRule: regraAuth,
      deleteRule: regraAuth,
      fields: [
        { name: 'nome', type: 'text', required: true },
        {
          name: 'tipo',
          type: 'select',
          values: ['fixa_venda', 'sobre_tabela', 'sobre_grupo_filho'],
          maxSelect: 1,
        },
        { name: 'percentualFixo', type: 'number' },
        { name: 'percTabela1', type: 'number' },
        { name: 'percTabela2', type: 'number' },
        { name: 'percTabela3', type: 'number' },
        { name: 'ativo', type: 'bool' },
        { name: 'vigenciaInicio', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    }),
  )

  app.save(
    new Collection({
      name: 'condicoesPagamento',
      listRule: regraAuth,
      viewRule: regraAuth,
      createRule: regraAuth,
      updateRule: regraAuth,
      deleteRule: regraAuth,
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'prazoDias', type: 'number' },
        { name: 'parcelas', type: 'number' },
        { name: 'descontoPercentual', type: 'number' },
        { name: 'ativo', type: 'bool' },
        { name: 'observacoes', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    }),
  )

  app.save(
    new Collection({
      name: 'configuracoesSite',
      listRule: regraLeituraPublica,
      viewRule: regraLeituraPublica,
      createRule: regraAuth,
      updateRule: regraAuth,
      deleteRule: regraAuth,
      fields: [
        { name: 'nomeFantasia', type: 'text' },
        { name: 'razaoSocial', type: 'text' },
        { name: 'cnpj', type: 'text' },
        { name: 'logo', type: 'url' },
        { name: 'corPrimaria', type: 'text' },
        { name: 'corAcento', type: 'text' },
        { name: 'telefones', type: 'text' },
        { name: 'whatsapp', type: 'text' },
        { name: 'emailGestor', type: 'text' },
        { name: 'endereco', type: 'text' },
        { name: 'numero', type: 'text' },
        { name: 'bairro', type: 'text' },
        { name: 'cidade', type: 'text' },
        { name: 'uf', type: 'text' },
        { name: 'cep', type: 'text' },
        { name: 'heroTitulo', type: 'text' },
        { name: 'heroSubtitulo', type: 'text' },
        { name: 'instagram', type: 'text' },
        { name: 'facebook', type: 'text' },
        { name: 'avisoTopo', type: 'text' },
        { name: 'textoRodape', type: 'text' },
        { name: 'margemMinima', type: 'number' },
        { name: 'pisoNegociacaoPercentual', type: 'number' },
        { name: 'limiteBonificacao', type: 'number' },
        { name: 'diasSemCompra', type: 'number' },
        { name: 'sequenciaOrcamento', type: 'number' },
        { name: 'sequenciaPedido', type: 'number' },
        { name: 'sequenciaBonificacao', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    }),
  )

  app.save(
    new Collection({
      name: 'documentos',
      listRule: regraAuth,
      viewRule: regraAuth,
      createRule: regraAuth,
      updateRule: regraAuth,
      deleteRule: regraAuth,
      fields: [
        { name: 'numero', type: 'text', required: true },
        {
          name: 'tipo',
          type: 'select',
          values: ['orcamento', 'pedido', 'bonificacao'],
          maxSelect: 1,
          required: true,
        },
        {
          name: 'status',
          type: 'select',
          values: ['rascunho', 'enviado', 'aprovado', 'faturado', 'cancelado'],
          maxSelect: 1,
          required: true,
        },
        { name: 'dataCriacao', type: 'date' },
        { name: 'clienteId', type: 'text', required: true },
        { name: 'vendedorId', type: 'text', required: true },
        { name: 'tabelaPreco', type: 'number' },
        { name: 'condicaoPagamentoId', type: 'text' },
        { name: 'itens', type: 'json', maxSize: 2000000 },
        { name: 'subtotal', type: 'number' },
        { name: 'descontoGeral', type: 'number' },
        { name: 'acrescimoGeral', type: 'number' },
        { name: 'total', type: 'number' },
        { name: 'observacoes', type: 'text' },
        { name: 'justificativa', type: 'text' },
        { name: 'origemBonificacao', type: 'text' },
        { name: 'pedidoOrigem', type: 'text' },
        { name: 'comissaoSnapshot', type: 'json', maxSize: 500000 },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    }),
  )

  app.save(
    new Collection({
      name: 'leads',
      listRule: regraAuth,
      viewRule: regraAuth,
      createRule: '',
      updateRule: regraAuth,
      deleteRule: regraAuth,
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'empresa', type: 'text' },
        { name: 'cnpjCpf', type: 'text' },
        { name: 'telefone', type: 'text' },
        { name: 'email', type: 'text' },
        { name: 'mensagem', type: 'text' },
        { name: 'produtoCodigo', type: 'text' },
        {
          name: 'status',
          type: 'select',
          values: ['novo', 'em_contato', 'convertido'],
          maxSelect: 1,
        },
        { name: 'data', type: 'date' },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    }),
  )

  app.save(
    new Collection({
      name: 'notificacoes',
      listRule: regraAuth,
      viewRule: regraAuth,
      createRule: regraAuth,
      updateRule: regraAuth,
      deleteRule: regraAuth,
      fields: [
        { name: 'documentoId', type: 'text' },
        { name: 'documentoNumero', type: 'text' },
        {
          name: 'tipoEvento',
          type: 'select',
          values: ['criacao', 'mudanca_status', 'manual'],
          maxSelect: 1,
        },
        { name: 'destinatario', type: 'text' },
        { name: 'assunto', type: 'text' },
        { name: 'corpo', type: 'text' },
        { name: 'status', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    }),
  )

  app.save(
    new Collection({
      name: 'avisos',
      listRule: regraAuth,
      viewRule: regraAuth,
      createRule: regraAuth,
      updateRule: regraAuth,
      deleteRule: regraAuth,
      fields: [
        { name: 'vendedorId', type: 'text', required: true },
        { name: 'vendedorNome', type: 'text', required: true },
        { name: 'documentoId', type: 'text' },
        { name: 'documentoNumero', type: 'text' },
        { name: 'assunto', type: 'text' },
        { name: 'mensagem', type: 'text', required: true },
        { name: 'lida', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    }),
  )
}

function seed(app) {
  // --- usuários auth (admin + vendedores) -------------------------------
  const users = app.findCollectionByNameOrId('_pb_users_auth_')

  const garantirAuthUser = (email, senha, nome) => {
    try {
      app.findAuthRecordByEmail('_pb_users_auth_', email)
      return
    } catch (_) {}
    const r = new Record(users)
    r.setEmail(email)
    r.setPassword(senha)
    r.setVerified(true)
    r.set('name', nome)
    app.save(r)
  }

  garantirAuthUser('admin@solar.demo', DEMO_SENHA_ADMIN, 'Gestor Solar')
  garantirAuthUser('carlos@solar.demo', DEMO_SENHA_VENDEDORES, 'Carlos Mendes')
  garantirAuthUser('mariana@solar.demo', DEMO_SENHA_VENDEDORES, 'Mariana Souza')
  garantirAuthUser('rafael@solar.demo', DEMO_SENHA_VENDEDORES, 'Rafael Lima')
  garantirAuthUser('juliana@solar.demo', DEMO_SENHA_VENDEDORES, 'Juliana Rocha')

  // --- dados de negócio (idempotente: pula se já houver produtos) --------
  if (app.countRecords('produtos') > 0) return

  const preco = (custo, margem) => Math.round((custo / (1 - margem / 100)) * 100) / 100

  // gruposFilhos (6)
  const grupos = [
    ['TUBOS E CONEXÕES', 'HIDRÁULICA', 6, 1],
    ['CAIXAS E RESERVATÓRIOS', 'HIDRÁULICA', 4.5, 2],
    ['FIOS E CABOS', 'ELÉTRICA', 2, 1],
    ['ILUMINAÇÃO', 'ELÉTRICA', 4, 2],
    ['FERRAMENTAS', 'FERRAGENS E FERRAMENTAS', 3.5, 1],
    ['FIXADORES', 'FERRAGENS E FERRAMENTAS', 5, 2],
  ]
  const colGrupos = app.findCollectionByNameOrId('gruposFilhos')
  for (const [nome, grupoPai, percentual, ordem] of grupos) {
    const r = new Record(colGrupos)
    r.set('nome', nome)
    r.set('grupoPai', grupoPai)
    r.set('percentualComissao', percentual)
    r.set('ordemExibicao', ordem)
    r.set('ativo', true)
    app.save(r)
  }

  // produtos (41)
  const catalogo = [
    [
      '10001',
      'Tubo PVC soldável 25 mm 6 m',
      'TIGRE',
      'TUBOS E CONEXÕES',
      18.4,
      'PC',
      1,
      0.85,
      'pvc pipe',
    ],
    [
      '10002',
      'Joelho PVC soldável 25 mm 90°',
      'KRONA',
      'TUBOS E CONEXÕES',
      1.42,
      'UN',
      10,
      0.04,
      'pipe fitting',
    ],
    [
      '10003',
      'Registro esfera soldável 32 mm',
      'TIGRE',
      'TUBOS E CONEXÕES',
      14.75,
      'UN',
      1,
      0.22,
      'ball valve',
    ],
    [
      '10004',
      'Tubo PVC esgoto 100 mm 6 m',
      'AMANCO',
      'TUBOS E CONEXÕES',
      48.9,
      'PC',
      1,
      4.2,
      'sewer pipe',
    ],
    [
      '10005',
      'Luva PVC roscável 3/4 polegada',
      'KRONA',
      'TUBOS E CONEXÕES',
      2.15,
      'UN',
      10,
      0.05,
      'pvc connector',
    ],
    [
      '10006',
      'Adesivo plástico para PVC 175 g',
      'TIGRE',
      'TUBOS E CONEXÕES',
      11.8,
      'UN',
      6,
      0.2,
      'pvc glue',
    ],
    [
      '10007',
      'Sifão universal flexível branco',
      'ASTRA',
      'TUBOS E CONEXÕES',
      5.6,
      'UN',
      12,
      0.12,
      'sink siphon',
    ],
    [
      '11001',
      'Caixa d’água polietileno 500 L',
      'FORTLEV',
      'CAIXAS E RESERVATÓRIOS',
      248,
      'UN',
      1,
      11.5,
      'water tank',
    ],
    [
      '11002',
      'Caixa d’água polietileno 1.000 L',
      'FORTLEV',
      'CAIXAS E RESERVATÓRIOS',
      438,
      'UN',
      1,
      18.8,
      'water reservoir',
    ],
    [
      '11003',
      'Tampa para caixa d’água 500 L',
      'FORTLEV',
      'CAIXAS E RESERVATÓRIOS',
      44.5,
      'UN',
      1,
      2.1,
      'water tank lid',
    ],
    [
      '11004',
      'Boia para caixa d’água 1/2 polegada',
      'ASTRA',
      'CAIXAS E RESERVATÓRIOS',
      8.9,
      'UN',
      6,
      0.08,
      'float valve',
    ],
    [
      '11005',
      'Reservatório slim vertical 300 L',
      'ACQUALIMP',
      'CAIXAS E RESERVATÓRIOS',
      369,
      'UN',
      1,
      14.2,
      'slim tank',
    ],
    [
      '11006',
      'Cisterna equipada 1.500 L',
      'FORTLEV',
      'CAIXAS E RESERVATÓRIOS',
      1280,
      'UN',
      1,
      42,
      'cistern tank',
    ],
    [
      '20001',
      'Cabo flexível 2,5 mm² rolo 100 m azul',
      'SIL',
      'FIOS E CABOS',
      128,
      'CX',
      1,
      3.2,
      'blue wire',
    ],
    [
      '20002',
      'Cabo flexível 4 mm² rolo 100 m preto',
      'CORFIO',
      'FIOS E CABOS',
      204,
      'CX',
      1,
      5.1,
      'black wire',
    ],
    [
      '20003',
      'Cabo paralelo 2 x 1,5 mm² 100 m',
      'SIL',
      'FIOS E CABOS',
      149,
      'CX',
      1,
      4.7,
      'electric cable',
    ],
    [
      '20004',
      'Fio rígido 10 mm² rolo 100 m verde',
      'CORFIO',
      'FIOS E CABOS',
      512,
      'CX',
      1,
      9.6,
      'green wire',
    ],
    [
      '20005',
      'Cabo PP 2 x 2,5 mm² 100 m',
      'MEGATRON',
      'FIOS E CABOS',
      388,
      'CX',
      1,
      7.8,
      'power cable',
    ],
    [
      '20006',
      'Conduíte corrugado amarelo 25 mm 50 m',
      'TIGRE',
      'FIOS E CABOS',
      72,
      'PC',
      1,
      5.4,
      'conduit roll',
    ],
    [
      '20007',
      'Cabo coaxial 75 Ohms 100 m',
      'MEGATRON',
      'FIOS E CABOS',
      94,
      'CX',
      1,
      3.9,
      'coaxial cable',
    ],
    [
      '21001',
      'Lâmpada LED bulbo 12 W 6500 K',
      'AVANT',
      'ILUMINAÇÃO',
      5.25,
      'UN',
      10,
      0.06,
      'led bulb',
    ],
    [
      '21002',
      'Luminária LED sobrepor 24 W quadrada',
      'TASCHIBRA',
      'ILUMINAÇÃO',
      29.9,
      'UN',
      4,
      0.42,
      'ceiling light',
    ],
    [
      '21003',
      'Refletor LED 100 W luz branca',
      'AVANT',
      'ILUMINAÇÃO',
      64.5,
      'UN',
      2,
      0.88,
      'led floodlight',
    ],
    [
      '21004',
      'Spot LED embutir 5 W redondo',
      'TASCHIBRA',
      'ILUMINAÇÃO',
      9.8,
      'UN',
      6,
      0.11,
      'led spotlight',
    ],
    [
      '21005',
      'Fita LED 5 m 12 V branco quente',
      'AVANT',
      'ILUMINAÇÃO',
      38.6,
      'UN',
      2,
      0.28,
      'led strip',
    ],
    [
      '21006',
      'Painel LED embutir 18 W quadrado',
      'ELGIN',
      'ILUMINAÇÃO',
      24.9,
      'UN',
      4,
      0.31,
      'led panel',
    ],
    [
      '21007',
      'Arandela externa tartaruga preta',
      'TASCHIBRA',
      'ILUMINAÇÃO',
      18.7,
      'UN',
      4,
      0.36,
      'wall lamp',
    ],
    [
      '30001',
      'Furadeira de impacto 650 W 1/2',
      'BOSCH',
      'FERRAMENTAS',
      289,
      'UN',
      1,
      2.1,
      'impact drill',
    ],
    [
      '30002',
      'Esmerilhadeira angular 4.1/2 850 W',
      'MAKITA',
      'FERRAMENTAS',
      348,
      'UN',
      1,
      2.4,
      'angle grinder',
    ],
    [
      '30003',
      'Jogo de chaves combinadas 6 a 22 mm',
      'TRAMONTINA',
      'FERRAMENTAS',
      116,
      'UN',
      1,
      1.8,
      'wrench set',
    ],
    [
      '30004',
      'Alicate universal profissional 8',
      'VONDER',
      'FERRAMENTAS',
      42.8,
      'UN',
      2,
      0.32,
      'pliers tool',
    ],
    [
      '30005',
      'Trena emborrachada 5 m x 19 mm',
      'STANLEY',
      'FERRAMENTAS',
      28.4,
      'UN',
      4,
      0.21,
      'tape measure',
    ],
    [
      '30006',
      'Martelo unha polido 27 mm',
      'TRAMONTINA',
      'FERRAMENTAS',
      39.9,
      'UN',
      2,
      0.62,
      'claw hammer',
    ],
    [
      '30007',
      'Nível de alumínio magnético 40 cm',
      'VONDER',
      'FERRAMENTAS',
      51.2,
      'UN',
      2,
      0.38,
      'spirit level',
    ],
    [
      '31001',
      'Parafuso sextavado zincado 1/4 x 2',
      'CISER',
      'FIXADORES',
      34.9,
      'CX',
      1,
      1.25,
      'hex bolts',
    ],
    [
      '31002',
      'Bucha nylon S8 com parafuso caixa 100',
      'FISCHER',
      'FIXADORES',
      42.5,
      'CX',
      1,
      0.86,
      'wall plugs',
    ],
    [
      '31003',
      'Prego com cabeça 18 x 27 pacote 1 kg',
      'GERDAU',
      'FIXADORES',
      13.8,
      'PCT',
      5,
      1,
      'steel nails',
    ],
    [
      '31004',
      'Arruela lisa zincada 1/4 pacote 100',
      'CISER',
      'FIXADORES',
      16.2,
      'PCT',
      2,
      0.44,
      'metal washers',
    ],
    [
      '31005',
      'Parafuso drywall ponta agulha 3,5 x 25',
      'CISER',
      'FIXADORES',
      29.7,
      'CX',
      1,
      0.72,
      'drywall screws',
    ],
    [
      '31006',
      'Chumbador parabolt 3/8 x 3',
      'ÂNCORA',
      'FIXADORES',
      86,
      'CX',
      1,
      2.2,
      'anchor bolts',
    ],
    [
      '31007',
      'Abraçadeira nylon preta 200 x 3,6 mm',
      'THOMPSON',
      'FIXADORES',
      18.4,
      'PCT',
      5,
      0.19,
      'cable ties',
    ],
  ]
  const pais = {
    'TUBOS E CONEXÕES': 'HIDRÁULICA',
    'CAIXAS E RESERVATÓRIOS': 'HIDRÁULICA',
    'FIOS E CABOS': 'ELÉTRICA',
    ILUMINAÇÃO: 'ELÉTRICA',
    FERRAMENTAS: 'FERRAGENS E FERRAMENTAS',
    FIXADORES: 'FERRAGENS E FERRAMENTAS',
  }
  const colProdutos = app.findCollectionByNameOrId('produtos')
  catalogo.forEach((item, indice) => {
    const [codigo, descricao, marca, grupoFilho, custo, unidade, multiplo, peso, chaveImg] = item
    const r = new Record(colProdutos)
    r.set('codigo', codigo)
    r.set('descricao', descricao.toUpperCase())
    r.set(
      'observacao',
      `Linha profissional ${pais[grupoFilho].toLowerCase()}, indicada para obras e manutenção.`,
    )
    r.set('marca', marca)
    r.set('custo', custo)
    r.set('unidade', unidade)
    r.set('multiploVenda', multiplo)
    r.set('pesoUnitario', peso)
    r.set('refFornecedor', `${marca.slice(0, 3)}-${codigo}`)
    if (indice % 6 === 0) r.set('precoOferta', preco(custo, 20))
    r.set('grupoPai', pais[grupoFilho])
    r.set('grupoFilho', grupoFilho)
    r.set(
      'imagem',
      `https://img.usecurling.com/p/640/640?q=${encodeURIComponent(chaveImg)}&color=${indice % 3 === 0 ? 'orange' : indice % 3 === 1 ? 'blue' : 'gray'}`,
    )
    r.set('ativo', true)
    app.save(r)
  })

  // IDs de registro: o PocketBase exige exatamente 15 caracteres alfanuméricos
  const vendedorIds = ['vendedor000001a', 'vendedor000002a', 'vendedor000003a', 'vendedor000004a']
  const idsClientes = [
    'cliente0000001a',
    'cliente0000002a',
    'cliente0000003a',
    'cliente0000004a',
    'cliente0000005a',
    'cliente0000006a',
    'cliente0000007a',
    'cliente0000008a',
    'cliente0000009a',
    'cliente0000010a',
    'cliente0000011a',
    'cliente0000012a',
  ]
  const nomes = [
    'Constrular',
    'Casa Nova',
    'Obra Forte',
    'Depósito Central',
    'Mestre da Obra',
    'Ponto do Construtor',
    'Nova Base',
    'Construmais',
    'Rei do Cimento',
    'Armazém da Obra',
    'Ideal Construções',
    'Pró Lar',
  ]
  const cidades = ['Campinas', 'Sorocaba', 'Jundiaí', 'Piracicaba', 'Limeira', 'Americana']
  const colClientes = app.findCollectionByNameOrId('clientes')
  for (let indice = 0; indice < 12; indice++) {
    const r = new Record(colClientes)
    r.set('id', idsClientes[indice])
    r.set('codigo', `C${String(indice + 1).padStart(3, '0')}`)
    r.set('fantasia', `${nomes[indice]} ${cidades[indice % cidades.length]}`)
    r.set('razaoSocial', `${nomes[indice]} Materiais para Construção Ltda.`)
    r.set('cnpjCpf', String(10456789000100 + indice).padStart(14, '0'))
    r.set('endereco', 'Avenida das Obras')
    r.set('numero', String(120 + indice * 17))
    r.set('bairro', 'Centro')
    r.set('cidade', cidades[indice % cidades.length])
    r.set('uf', 'SP')
    r.set('cep', `130${String(10000 + indice * 111).slice(-5)}`)
    r.set('regiao', indice % 2 === 0 ? 'Metropolitana' : 'Interior')
    r.set('vendedorPrincipal', vendedorIds[indice % 4])
    r.set('whatsapp', `55199${String(80001000 + indice).slice(-8)}`)
    r.set('nomeComprador', ['Ana', 'Bruno', 'Camila', 'Diego'][indice % 4])
    r.set('nomeDono', ['Carlos', 'Fernanda', 'Gustavo', 'Helena'][indice % 4])
    r.set('cadastradoPor', 'admin')
    app.save(r)
  }

  // vendedores (4) — IDs com 15+ caracteres (requisito do PocketBase)
  const vendedores = [
    [
      'vendedor000001a',
      'Carlos Mendes',
      'politica000001a',
      '5519991201101',
      'carlos@solar.demo',
      'carlos',
      false,
      85000,
    ],
    [
      'vendedor000002a',
      'Mariana Souza',
      'politica000002a',
      '5519991202202',
      'mariana@solar.demo',
      'mariana',
      false,
      95000,
    ],
    [
      'vendedor000003a',
      'Rafael Lima',
      'politica000003a',
      '5519991203303',
      'rafael@solar.demo',
      'rafael',
      false,
      90000,
    ],
    [
      'vendedor000004a',
      'Juliana Rocha',
      'politica000004a',
      '5519991204404',
      'juliana@solar.demo',
      'juliana',
      true,
      110000,
    ],
  ]
  const colVendedores = app.findCollectionByNameOrId('vendedores')
  for (const [vid, nome, politica, contato, email, usuario, comissBonif, meta] of vendedores) {
    const r = new Record(colVendedores)
    r.set('id', vid)
    r.set('nome', nome)
    r.set('politicaComissaoId', politica)
    r.set('contato', contato)
    r.set('email', email)
    r.set('usuario', usuario)
    r.set('senhaHash', hashSenha(DEMO_SENHA_VENDEDORES))
    r.set('ativo', true)
    r.set('comissionaBonificacao', comissBonif)
    r.set('metaMensal', meta)
    app.save(r)
  }

  // políticas de comissão (4) — IDs com exatamente 15 caracteres (requisito do PocketBase)
  const politicas = [
    ['politica000001a', 'Fixa comercial', 'fixa_venda', 2.5, null, null, null, '2025-01-01'],
    ['politica000002a', 'Por tabela progressiva', 'sobre_tabela', null, 4, 3, 1.5, '2025-01-01'],
    [
      'politica000003a',
      'Especialista por grupo',
      'sobre_grupo_filho',
      null,
      null,
      null,
      null,
      '2025-02-01',
    ],
    ['politica000004a', 'Por tabela sênior', 'sobre_tabela', null, 5, 3.5, 2, '2025-03-01'],
  ]
  const colPoliticas = app.findCollectionByNameOrId('politicasComissao')
  for (const [pid, nome, tipo, fixo, t1, t2, t3, vigencia] of politicas) {
    const r = new Record(colPoliticas)
    r.set('id', pid)
    r.set('nome', nome)
    r.set('tipo', tipo)
    if (fixo != null) r.set('percentualFixo', fixo)
    if (t1 != null) r.set('percTabela1', t1)
    if (t2 != null) r.set('percTabela2', t2)
    if (t3 != null) r.set('percTabela3', t3)
    r.set('ativo', true)
    r.set('vigenciaInicio', vigencia)
    app.save(r)
  }

  // condições de pagamento (3) — IDs com 15+ caracteres (requisito do PocketBase)
  const condicoes = [
    ['condicao000001a', 'À vista 5%', 0, 1, 5, 'Pagamento por PIX ou transferência.'],
    ['condicao000002a', '28 dias', 28, 1, 0, 'Sujeito à análise de crédito.'],
    ['condicao000003a', '30/60/90', 90, 3, 0, 'Parcelas iguais.'],
  ]
  const colCondicoes = app.findCollectionByNameOrId('condicoesPagamento')
  for (const [cid, nome, prazo, parcelas, desc, obs] of condicoes) {
    const r = new Record(colCondicoes)
    r.set('id', cid)
    r.set('nome', nome)
    r.set('prazoDias', prazo)
    r.set('parcelas', parcelas)
    r.set('descontoPercentual', desc)
    r.set('ativo', true)
    r.set('observacoes', obs)
    app.save(r)
  }

  // configurações do site (singleton)
  const colConfig = app.findCollectionByNameOrId('configuracoesSite')
  const cfg = new Record(colConfig)
  cfg.set('nomeFantasia', 'Solar Atacado da Construção')
  cfg.set('razaoSocial', 'Solar Distribuidora de Materiais de Construção Ltda.')
  cfg.set('cnpj', '12.345.678/0001-90')
  cfg.set('corPrimaria', '#0F2A47')
  cfg.set('corAcento', '#EA580C')
  cfg.set('telefones', '(19) 3512-4400 · (19) 3512-4401')
  cfg.set('whatsapp', '5519999994400')
  cfg.set('emailGestor', 'gestor@solaratacado.com.br')
  cfg.set('endereco', 'Rodovia dos Bandeirantes, km 72')
  cfg.set('numero', '1000')
  cfg.set('bairro', 'Distrito Industrial')
  cfg.set('cidade', 'Campinas')
  cfg.set('uf', 'SP')
  cfg.set('cep', '13054-000')
  cfg.set('heroTitulo', 'A força que abastece a sua obra')
  cfg.set(
    'heroSubtitulo',
    'Mix completo, grandes marcas e atendimento consultivo para lojas, construtoras e profissionais.',
  )
  cfg.set('instagram', 'https://instagram.com/solaratacado')
  cfg.set('facebook', 'https://facebook.com/solaratacado')
  cfg.set('avisoTopo', 'Atendimento B2B em todo o interior de São Paulo · Fale com seu vendedor')
  cfg.set(
    'textoRodape',
    'Distribuição profissional com agilidade, confiança e parceria de verdade.',
  )
  cfg.set('margemMinima', 15)
  cfg.set('pisoNegociacaoPercentual', 8)
  cfg.set('limiteBonificacao', 1500)
  cfg.set('diasSemCompra', 60)
  cfg.set('sequenciaOrcamento', 2)
  cfg.set('sequenciaPedido', 3)
  cfg.set('sequenciaBonificacao', 1)
  app.save(cfg)

  // documentos (6) — itens como JSON, comissões snapshot
  const margens = { 1: 35, 2: 25, 3: 15 }
  const produtoPorCodigo = {}
  catalogo.forEach((item) => {
    produtoPorCodigo[item[0]] = {
      custo: item[4],
      descricao: item[1].toUpperCase(),
      grupoFilho: item[3],
    }
  })
  const itemDoc = (codigo, quantidade, tabela, ajuste = 0) => {
    const p = produtoPorCodigo[codigo]
    const precoTabela = preco(p.custo, margens[tabela])
    const precoNegociado = Math.round(precoTabela * (1 + ajuste / 100) * 100) / 100
    return {
      codigo,
      descricao: p.descricao,
      grupoFilho: p.grupoFilho,
      quantidade,
      precoTabela,
      precoNegociado,
      descontoItem: ajuste < 0 ? Math.abs(ajuste) : 0,
      total: Math.round(precoNegociado * quantidade * 100) / 100,
    }
  }
  const montarDoc = (
    id,
    numero,
    tipo,
    status,
    dias,
    clienteId,
    vendedorId,
    tabela,
    itens,
    extra = {},
  ) => {
    const subtotal = itens.reduce((soma, item) => soma + item.total, 0)
    const descontoGeral = extra.descontoGeral ?? 0
    const acrescimoGeral = extra.acrescimoGeral ?? 0
    return {
      id,
      numero,
      tipo,
      status,
      dataCriacao: new Date(Date.now() - dias * 86400000).toISOString(),
      clienteId,
      vendedorId,
      tabelaPreco: tabela,
      condicaoPagamentoId: 'condicao000002a',
      itens,
      subtotal: Math.round(subtotal * 100) / 100,
      descontoGeral,
      acrescimoGeral,
      total: Math.round((subtotal - descontoGeral + acrescimoGeral) * 100) / 100,
      observacoes: 'Mercadoria sujeita à disponibilidade. Conferir volumes no recebimento.',
      ...extra,
    }
  }

  // snapshot de comissão igual ao lib/comissao.ts
  const vendedorPorId = {}
  vendedores.forEach(([vid, , politica]) => {
    vendedorPorId[vid] = politica
  })
  const politicaPorId = {}
  politicas.forEach(([pid, nome, tipo, fixo, t1, t2, t3]) => {
    politicaPorId[pid] = { nome, tipo, fixo, t1, t2, t3 }
  })
  const grupoPct = {}
  grupos.forEach(([nome, , percentual]) => {
    grupoPct[nome] = percentual
  })
  const calcComissao = (doc) => {
    const pid = vendedorPorId[doc.vendedorId]
    const pol = politicaPorId[pid]
    const linhas = doc.itens.map((item) => {
      const base = Math.max(0, item.total * (doc.subtotal > 0 ? doc.total / doc.subtotal : 0))
      let percentual = 0
      if (pol.tipo === 'fixa_venda') percentual = pol.fixo
      if (pol.tipo === 'sobre_tabela')
        percentual = doc.tabelaPreco === 1 ? pol.t1 : doc.tabelaPreco === 2 ? pol.t2 : pol.t3
      if (pol.tipo === 'sobre_grupo_filho') percentual = grupoPct[item.grupoFilho] ?? 0
      return {
        codigo: item.codigo,
        produto: item.descricao,
        grupoFilho: item.grupoFilho,
        tabela: doc.tabelaPreco,
        base,
        percentual,
        valor: Math.round(base * (percentual / 100) * 100) / 100,
      }
    })
    return {
      politicaId: pid,
      politicaNome: pol.nome,
      modalidade: pol.tipo,
      vigenciaInicio: pol.vigencia,
      linhas,
      total: Math.round(linhas.reduce((s, l) => s + l.valor, 0) * 100) / 100,
      calculadaEm: new Date().toISOString(),
    }
  }

  const docs = [
    montarDoc(
      'documento000001',
      'ORC-0001',
      'orcamento',
      'rascunho',
      2,
      'C001',
      'vendedor000001a',
      2,
      [itemDoc('10001', 10, 2), itemDoc('21001', 20, 2)],
    ),
    montarDoc(
      'documento000002',
      'ORC-0002',
      'orcamento',
      'enviado',
      9,
      'C003',
      'vendedor000003a',
      1,
      [itemDoc('10004', 4, 1, -2), itemDoc('30004', 6, 1)],
    ),
    montarDoc(
      'documento000003',
      'PED-0001',
      'pedido',
      'aprovado',
      12,
      'C002',
      'vendedor000002a',
      1,
      [itemDoc('20001', 3, 1), itemDoc('21002', 8, 1)],
    ),
    montarDoc(
      'documento000004',
      'PED-0002',
      'pedido',
      'faturado',
      25,
      'C002',
      'vendedor000002a',
      3,
      [itemDoc('20001', 3, 3), itemDoc('21002', 8, 3)],
    ),
    montarDoc(
      'documento000005',
      'BON-0001',
      'bonificacao',
      'aprovado',
      7,
      'C004',
      'vendedor000004a',
      2,
      [Object.assign(itemDoc('31003', 5, 2), { precoNegociado: 0, total: 0 })],
      {
        justificativa: 'Apoio à abertura da nova filial do cliente.',
        origemBonificacao: 'Campanha de relacionamento',
      },
    ),
    montarDoc(
      'documento000006',
      'PED-0003',
      'pedido',
      'aprovado',
      6,
      'C003',
      'vendedor000003a',
      1,
      [itemDoc('10004', 4, 1, -2), itemDoc('30004', 6, 1)],
      { pedidoOrigem: 'documento000002' },
    ),
  ]
  const colDocumentos = app.findCollectionByNameOrId('documentos')
  for (const doc of docs) {
    const r = new Record(colDocumentos)
    r.set('id', doc.id)
    r.set('numero', doc.numero)
    r.set('tipo', doc.tipo)
    r.set('status', doc.status)
    r.set('dataCriacao', doc.dataCriacao)
    r.set('clienteId', doc.clienteId)
    r.set('vendedorId', doc.vendedorId)
    r.set('tabelaPreco', doc.tabelaPreco)
    r.set('condicaoPagamentoId', doc.condicaoPagamentoId)
    r.set('itens', JSON.stringify(doc.itens))
    r.set('subtotal', doc.subtotal)
    r.set('descontoGeral', doc.descontoGeral)
    r.set('acrescimoGeral', doc.acrescimoGeral)
    r.set('total', doc.total)
    r.set('observacoes', doc.observacoes)
    if (doc.justificativa) r.set('justificativa', doc.justificativa)
    if (doc.origemBonificacao) r.set('origemBonificacao', doc.origemBonificacao)
    if (doc.pedidoOrigem) r.set('pedidoOrigem', doc.pedidoOrigem)
    r.set('comissaoSnapshot', JSON.stringify(calcComissao(doc)))
    app.save(r)
  }
}

migrate(
  (app) => {
    criarColecoes(app)
    seed(app)
  },
  (app) => {
    for (const nome of [
      'avisos',
      'notificacoes',
      'leads',
      'documentos',
      'configuracoesSite',
      'condicoesPagamento',
      'politicasComissao',
      'vendedores',
      'clientes',
      'produtos',
      'gruposFilhos',
    ]) {
      try {
        app.delete(app.findCollectionByNameOrId(nome))
      } catch (_) {}
    }
  },
)
