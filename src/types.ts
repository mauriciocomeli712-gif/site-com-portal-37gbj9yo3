export type Perfil = 'admin' | 'vendedor'
export type TipoDocumento = 'orcamento' | 'pedido' | 'bonificacao'
export type StatusDocumento = 'rascunho' | 'enviado' | 'aprovado' | 'faturado' | 'cancelado'
export type TipoPolitica = 'fixa_venda' | 'sobre_tabela' | 'sobre_grupo_filho'
export type Unidade = 'UN' | 'PC' | 'CX' | 'PCT' | 'MT' | 'KG' | 'M2'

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
  refFornecedor: string
  precoOferta?: number
  grupoPai: string
  grupoFilho: string
  imagem: string
  ativo: boolean
  criadoEm: string
}

export type ProdutoVendedor = Omit<Produto, 'custo' | 'precoOferta'> & {
  precos: Record<1 | 2 | 3, number>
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
  percTabela1?: number
  percTabela2?: number
  percTabela3?: number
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

export interface TabelaPreco {
  id: 1 | 2 | 3
  nome: string
  margem: number
}

export interface CondicaoPagamento {
  id: string
  nome: string
  prazoDias: number
  parcelas: number
  descontoPercentual: number
  ativo: boolean
  observacoes: string
}

export interface ItemDocumento {
  codigo: string
  descricao: string
  grupoFilho: string
  quantidade: number
  /** Tabela de preço deste item (1, 2 ou 3). Ausente em documentos antigos: vale a tabela do documento. */
  tabela?: 1 | 2 | 3
  precoTabela: number
  precoNegociado: number
  descontoItem: number
  total: number
}

export interface LinhaComissao {
  codigo: string
  produto: string
  grupoFilho: string
  tabela: number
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
  tabelaPreco: 1 | 2 | 3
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
