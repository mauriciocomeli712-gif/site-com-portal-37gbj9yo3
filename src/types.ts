export type Perfil = 'admin' | 'vendedor'
export type TipoDocumento = 'orcamento' | 'pedido' | 'bonificacao'
export type StatusDocumento =
  | 'rascunho'
  | 'enviado'
  | 'aprovado'
  | 'faturado'
  | 'cancelado'
  | 'aguardando_aprovacao'
  | 'devolvido'
export type TipoPolitica = 'fixa_venda' | 'sobre_tabela' | 'sobre_grupo_filho'
export type Unidade = 'UN' | 'PC' | 'CX' | 'PCT' | 'MT' | 'KG' | 'M2'

/** Status que deixam o pedido travado para o vendedor (na fila do gestor). */
export const STATUS_TRAVADOS: StatusDocumento[] = ['aguardando_aprovacao', 'devolvido']

/** Pedido do vendedor fica preso na aprovação do gestor; admin emite direto. */
export const pedidoTravado = (documento: { tipo: string; status: StatusDocumento }): boolean =>
  documento.tipo === 'pedido' && STATUS_TRAVADOS.includes(documento.status)

export interface Produto {
  id: string
  codigo: string
  descricao: string
  observacao: string
  marca: string
  custo: number
  unidade: Unidade
  multiploVenda: number
  pesoUnitario: number
  /** Quantidade de unidades que vem em uma caixa (vazio = não informado). */
  quantidadePorCaixa?: number
  /** Quantidade de unidades que vem em um palete (vazio = não informado). */
  quantidadePorPallet?: number
  refFornecedor: string
  precoOferta?: number
  grupoPai: string
  grupoFilho: string
  imagem: string
  /** Nome do arquivo no campo file `imagemArquivo` (foto hospedada no nosso banco). */
  imagemArquivo?: string
  /** URL pública do arquivo `imagemArquivo` resolvida contra o PocketBase (fonte preferida). */
  imagemUrl?: string
  /** URL do thumb 320x0 do arquivo (listagens — evita baixar a foto inteira). */
  imagemThumbUrl?: string
  ativo: boolean
  criadoEm: string
}

export type ProdutoVendedor = Omit<Produto, 'custo' | 'precoOferta'> & {
  precos: Record<string, number>
}

export interface Cliente {
  id: string
  codigo: string
  fantasia: string
  razaoSocial: string
  cnpjCpf: string
  endereco: string
  numero: string
  bairro: string
  cidade: string
  uf: string
  cep: string
  regiao: string
  vendedorPrincipal: string
  whatsapp: string
  nomeComprador: string
  nomeDono: string
  /** E-mail do contato principal do cliente. */
  email?: string
  /** Condição de pagamento padrão sugerida para o cliente. */
  condicaoPagamentoId?: string
  /** Observações livres sobre o cliente. */
  observacoes?: string
  /** Origem do cadastro: undefined = base legada/admin via importação. */
  cadastradoPor?: 'admin' | 'vendedor'
  /** Nome do vendedor que cadastrou o cliente, quando cadastradoPor === 'vendedor'. */
  cadastradoPorNome?: string
  /** Data ISO do cadastro feito pela área comercial. */
  cadastradoEm?: string
}

export interface Vendedor {
  id: string
  nome: string
  politicaComissaoId: string
  contato: string
  email: string
  usuario: string
  senhaHash: string
  ativo: boolean
  comissionaBonificacao: boolean
  metaMensal: number
}

export interface PoliticaComissao {
  id: string
  nome: string
  tipo: TipoPolitica
  percentualFixo?: number
  /** LEGADO: percentuais das tabelas 1/2/3, lidos quando percTabelas não cobre a tabela. */
  percTabela1?: number
  percTabela2?: number
  percTabela3?: number
  /** Comissão por tabela dinâmica: chave = id da tabela (registro em tabelasPreco). */
  percTabelas?: Record<string, number>
  ativo: boolean
  vigenciaInicio: string
}

export interface GrupoFilho {
  id: string
  nome: string
  grupoPai: string
  percentualComissao: number | null
  ordemExibicao: number
  ativo: boolean
  /** Nome do arquivo enviado no campo file `imagem` da coleção gruposFilhos (PocketBase). */
  imagem?: string
  /** URL pública pronta do arquivo `imagem` resolvido contra o PocketBase. */
  imagemUrl?: string
}

/** Faixa de desconto por valor: a partir de "valorMinimo" (R$) do item, o desconto pode ir até "descontoMaximo" (%). */
export interface FaixaDesconto {
  valorMinimo: number
  descontoMaximo: number
}

/** Margem de um grupo pai/filho numa tabela: chave = nome do grupo, valor = margem % (0 = usa a global). */
export type MargensGrupo = Record<string, number>

export interface TabelaPreco {
  id: string
  nome: string
  /** Margem global padrão da tabela (usada quando o grupo não tem margem específica). */
  margem: number
  /** Faixas de desconto por valor do item (teto de negociação). Vazio = sem desconto por faixa. */
  faixas?: FaixaDesconto[]
  /** Margem por grupo pai/filho: "Cobertura" → 25. Ausente/0 = usa a margem global. */
  margensGrupo?: MargensGrupo
  ativo: boolean
  ordem: number
  /** Nome legado ("Tabela 1 — Atacado") que este registro substitui, para mapear documentos antigos. */
  legado?: string
}

export type ModoAcrescimoFinanceiro = 'fixo' | 'mensal'

export interface CondicaoPagamento {
  id: string
  nome: string
  prazoDias: number
  parcelas: number
  descontoPercentual: number
  ativo: boolean
  observacoes: string
  /** Acréscimo financeiro da condição: percentual aplicado no total do pedido. 0/ausente = sem acréscimo. */
  acrescimoPercentual?: number
  /** fixo = % no pedido; mensal = % ao mês, meses = teto(prazoDias/30), mínimo 1. */
  acrescimoModo?: ModoAcrescimoFinanceiro
}

export interface ItemDocumento {
  codigo: string
  descricao: string
  grupoFilho: string
  quantidade: number
  /** Id da tabela de preço deste item. Ausente em documentos antigos: vale a tabela do documento. */
  tabela?: string
  precoTabela: number
  precoNegociado: number
  descontoItem: number
  total: number
  /** Prazo de entrega negociado do item, em dias (usado na aprovação pelo gestor). */
  prazoDias?: number
  /** Unitário JÁ carregado com o acréscimo financeiro da emissão (snapshot da
   *  nota do PDF/detalhe). precoNegociado permanece SEM o acréscimo (base de
   *  comissão, piso e teto). Ausente = sem acréscimo na emissão. */
  precoUnitarioFinal?: number
}

export interface LinhaComissao {
  codigo: string
  produto: string
  grupoFilho: string
  tabela: string
  base: number
  percentual: number
  valor: number
}

export interface ComissaoDocumento {
  politicaId: string
  politicaNome: string
  modalidade: TipoPolitica
  vigenciaInicio: string
  linhas: LinhaComissao[]
  total: number
  calculadaEm: string
  bloqueio?: string
}

export interface Documento {
  id: string
  numero: string
  tipo: TipoDocumento
  status: StatusDocumento
  dataCriacao: string
  clienteId: string
  vendedorId: string
  /** Id da tabela de preço padrão do documento (string — documentos antigos guardam 1/2/3). */
  tabelaPreco: string
  /** Id do registro PocketBase da tabela padrão (preenchido no create a partir de tabelaPreco). */
  tabelaPrecoId?: string
  condicaoPagamentoId: string
  itens: ItemDocumento[]
  subtotal: number
  descontoGeral: number
  acrescimoGeral: number
  total: number
  observacoes: string
  justificativa?: string
  origemBonificacao?: string
  pedidoOrigem?: string
  comissaoSnapshot?: ComissaoDocumento
  /** Mensagem detalhada (item a item) do que o gestor alterou ao aprovar/devolver. */
  mensagemGestor?: string
  /** Snapshot item a item das alterações do gestor (qtde, preço, prazo, desconto/acréscimo). */
  alteracoesGestor?: AlteracaoGestor[]
  /** Snapshot do acréscimo financeiro usado na emissão (não muda se a condição mudar depois). */
  acrescimoFinanceiro?: AcrescimoFinanceiroDocumento
}

/** Snapshot gravado no documento do acréscimo financeiro aplicado. */
export interface AcrescimoFinanceiroDocumento {
  /** Nome da condição de pagamento no momento da emissão (para exibirem o rótulo). */
  condicaoNome?: string
  percentual: number
  modo: ModoAcrescimoFinanceiro
  /** Valor em R$ efetivamente somado ao total. */
  valor: number
  /** Só no modo mensal: meses considerados (teto(prazo/30), mínimo 1). */
  meses?: number
}

/** Uma alteração registrada do gestor num documento (antes → depois). */
export interface AlteracaoGestor {
  codigo?: string
  descricao?: string
  campo:
    | 'quantidade'
    | 'precoNegociado'
    | 'prazoDias'
    | 'descontoGeral'
    | 'acrescimoGeral'
    | 'condicao'
  antes: number | string
  depois: number | string
}

export interface Lead {
  id: string
  data: string
  nome: string
  empresa: string
  cnpjCpf: string
  telefone: string
  email: string
  mensagem: string
  produtoCodigo?: string
  status: 'novo' | 'em_contato' | 'convertido'
}

export interface Notificacao {
  id: string
  documentoId: string
  documentoNumero: string
  tipoEvento: 'criacao' | 'mudanca_status' | 'manual'
  data: string
  destinatario: string
  assunto: string
  corpo: string
  status: string
}

export interface Aviso {
  id: string
  /** lida = false (ou ausente) gera o indicador de não lidos no painel do admin. */
  lida: boolean
  vendedorId: string
  vendedorNome: string
  documentoId?: string
  documentoNumero?: string
  assunto?: string
  mensagem: string
  data: string
}

export interface Configuracoes {
  nomeFantasia: string
  razaoSocial: string
  cnpj: string
  /** URL pronta da logo (campo file `logoArquivo` resolvido, ou url legado `logo`). */
  logo?: string
  /** Nome do arquivo enviado no campo file `logoArquivo` (PocketBase). */
  logoArquivo?: string
  corPrimaria: string
  corAcento: string
  telefones: string
  whatsapp: string
  emailGestor: string
  endereco: string
  numero: string
  bairro: string
  cidade: string
  uf: string
  cep: string
  heroTitulo: string
  heroSubtitulo: string
  instagram: string
  facebook: string
  avisoTopo: string
  textoRodape: string
  margemMinima: number
  pisoNegociacaoPercentual: number
  limiteBonificacao: number
  diasSemCompra: number
}

export interface Sequencias {
  orcamento: number
  pedido: number
  bonificacao: number
}

export interface SolarDatabase {
  schemaVersion: number
  atualizadoEm: string
  produtos: Produto[]
  clientes: Cliente[]
  vendedores: Vendedor[]
  politicas: PoliticaComissao[]
  gruposFilhos: GrupoFilho[]
  tabelas: TabelaPreco[]
  condicoes: CondicaoPagamento[]
  documentos: Documento[]
  leads: Lead[]
  notificacoes: Notificacao[]
  avisos?: Aviso[]
  configuracoes: Configuracoes
  sequencias: Sequencias
}

export interface Sessao {
  perfil: Perfil
  usuarioId: string
  nome: string
  expiraEm: number
}
