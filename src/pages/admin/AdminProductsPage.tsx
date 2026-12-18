import { useEffect, useRef, useState } from 'react'
import {
  Banknote,
  Download,
  FileSpreadsheet,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react'
import { AdminPage } from '@/components/AdminPage'
import pb from '@/lib/pocketbase/client'
import { garantirAuthPb } from '@/lib/pocketbase/auth'
import { listarTudo, mapearProduto } from '@/lib/pb-data'
import {
  agrupaOpcoes,
  chaveFiltro,
  downloadTexto,
  escapaCsv,
  normaliza,
  paraNumeroCsv,
  parsearLinhaCsv,
} from '@/lib/format'
import {
  chaveCodigo,
  checarProdutoDuplicado,
  checarClienteDuplicado,
  produtosPorCodigo,
  ehViolacaoCodigoUnico,
  mensagemCodigoDuplicado,
} from '@/lib/duplicidade'
import { custoAtualDoProduto, registrarHistoricoCusto } from '@/lib/historico-custos'
import { urlImagemProduto } from '@/lib/imagens-produto'
import { ImagemProdutoFila } from '@/components/ImagemProdutoFila'
import { EmbalagemBadges } from '@/components/EmbalagemBadges'
import { useSolar } from '@/store/SolarStore'
import FiltrosAvancadosProdutos, {
  aplicarFiltrosAvancados,
  type FiltrosAvancados,
  filtrosAvancadosVazios,
  temFiltrosAvancados,
} from './FiltrosAvancadosProdutos'
import ModalAtualizarCusto from './ModalAtualizarCusto'
import ModalHistoricoCusto from './ModalHistoricoCusto'
import ModalImportarCustos from './ModalImportarCustos'
import type { Produto, Unidade } from '@/types'

const CABECALHO =
  'codigo;descricao;observacao;marca;custo;unidade;multiploVenda;pesoUnitario;refFornecedor;precoOferta;grupoPai;grupoFilho;qtdPorCaixa;qtdPorPallet'
/** Cabeçalho anterior às colunas de embalagem (v0.0.118): ainda aceito na importação. */
const CABECALHO_LEGADO = CABECALHO.replace(';qtdPorCaixa;qtdPorPallet', '')
const vazio: Produto = {
  id: '',
  codigo: '',
  descricao: '',
  observacao: '',
  marca: '',
  custo: 0,
  unidade: 'UN',
  multiploVenda: 1,
  pesoUnitario: 0,
  refFornecedor: '',
  grupoPai: '',
  grupoFilho: '',
  imagem: '',
  ativo: true,
  criadoEm: '',
}
interface Relatorio {
  lidas: number
  criados: number
  atualizados: number
  erros: Array<{ linha: number; motivo: string }>
  preview: Array<Record<string, string>>
  arquivo: string
}

export default function AdminProductsPage() {
  const { banco, recarregar } = useSolar()
  // catálogo/grupos vêm da fase 1 do boot; import de custos lê histórico no pb direto
  const [busca, setBusca] = useState('')
  const [filtroMarca, setFiltroMarca] = useState('')
  const [filtroPai, setFiltroPai] = useState('')
  const [filtroFilho, setFiltroFilho] = useState('')
  const [avancados, setAvancados] = useState<FiltrosAvancados>(filtrosAvancadosVazios)
  const [avancadosAbertos, setAvancadosAbertos] = useState(false)
  const [resultadoBusca, setResultadoBusca] = useState<Produto[] | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [modal, setModal] = useState(false)
  const [produto, setProduto] = useState<Produto>(vazio)
  const [produtoCusto, setProdutoCusto] = useState<Produto | null>(null)
  const [produtoHistorico, setProdutoHistorico] = useState<Produto | null>(null)
  const [modalCustos, setModalCustos] = useState(false)
  const [relatorio, setRelatorio] = useState<Relatorio | null>(null)
  const arquivoRef = useRef<HTMLInputElement>(null)
  const exportandoRef = useRef(false)
  const importandoRef = useRef(false)
  const pais = Array.from(new Set(banco.gruposFilhos.map((item) => item.grupoPai))).sort((a, b) =>
    a.localeCompare(b),
  )
  const filhosDoPai = banco.gruposFilhos
    .filter((item) => item.grupoPai === produto.grupoPai)
    .sort((a, b) => a.ordemExibicao - b.ordemExibicao || a.nome.localeCompare(b.nome))
  // fallback local (instantâneo) enquanto o banco não responde
  const produtosLocais = banco.produtos.filter((item) =>
    normaliza(
      `${item.codigo} ${item.descricao} ${item.marca} ${item.refFornecedor ?? ''}`,
    ).includes(normaliza(busca)),
  )
  // a busca consulta TODAS as páginas do banco (mesma via da exportação CSV),
  // garantindo que o resultado da busca bata com o CSV mesmo se a cópia em
  // memória da store estiver desatualizada; filtro ~ do PocketBase é
  // case-insensitive e trata codigo como texto ("2135" acha por código).
  const termoNormalizado = normaliza(busca.trim())
  useEffect(() => {
    if (!termoNormalizado) {
      setResultadoBusca(null)
      setBuscando(false)
      return
    }
    const termo = busca.trim().replace(/"/g, '\\"')
    const filtro =
      `(codigo ~ "${termo}" || descricao ~ "${termo}" || ` +
      `marca ~ "${termo}" || refFornecedor ~ "${termo}")`
    setBuscando(true)
    // guarda o termo desta rodada: resposta de um termo antigo não sobrescreve
    // a do atual (a cópia local já cobre o intervalo entre digitar e chegar)
    let vigente = true
    const temporizador = window.setTimeout(() => {
      listarTudo('produtos', mapearProduto, filtro, '-created')
        .then((encontrados) => {
          if (vigente) setResultadoBusca(encontrados)
        })
        .catch(() => {
          if (vigente) setResultadoBusca(null)
        })
        .finally(() => {
          if (vigente) setBuscando(false)
        })
    }, 250)
    return () => {
      vigente = false
      window.clearTimeout(temporizador)
    }
    // filtro deriva de busca, termoNormalizado de busca — sem risco de desatualização
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [termoNormalizado, busca])
  const produtos = resultadoBusca ?? produtosLocais
  const totalProdutos = resultadoBusca
    ? Math.max(banco.produtos.length, resultadoBusca.length)
    : banco.produtos.length
  // preço de venda de referência = primeira tabela ativa (mesma base do
  // formulário do vendedor, que usa banco.tabelas[0] como padrão)
  const tabelaPadrao = banco.tabelas.find((tabela) => tabela.ativo)
  // ---- filtros combináveis (marca, grupo pai, grupo filho) ----
  // opções de marca: união dos produtos em memória com o resultado da busca
  // (a busca consulta todas as páginas do banco e pode revelar marcas que a
  // cópia paginada da store ainda não traz); agrupadas por chave normalizada —
  // variantes com espaço extra/caixa diferente viram UMA opção, e o filtro
  // compara pela mesma chave, então selecionar uma marca nunca puxa outra
  const opcoesMarcas = agrupaOpcoes(
    [...banco.produtos, ...(resultadoBusca ?? [])].map((item) => item.marca),
  ).sort((a, b) => a.rotulo.localeCompare(b.rotulo))
  const marcas = opcoesMarcas.map((opcao) => opcao.rotulo)
  const paisFiltro = Array.from(new Set(banco.gruposFilhos.map((item) => item.grupoPai))).sort(
    (a, b) => a.localeCompare(b),
  )
  const filhosDisponiveis = filtroPai
    ? banco.gruposFilhos
        .filter((item) => normaliza(item.grupoPai) === normaliza(filtroPai))
        .sort((a, b) => a.ordemExibicao - b.ordemExibicao || a.nome.localeCompare(b.nome))
    : Array.from(
        new Map(banco.gruposFilhos.map((item) => [normaliza(item.nome), item])).values(),
      ).sort((a, b) => a.ordemExibicao - b.ordemExibicao || a.nome.localeCompare(b.nome))
  const temFiltro =
    Boolean(filtroMarca) ||
    Boolean(filtroPai) ||
    Boolean(filtroFilho) ||
    Boolean(busca) ||
    temFiltrosAvancados(avancados)
  const limparFiltros = () => {
    setBusca('')
    setFiltroMarca('')
    setFiltroPai('')
    setFiltroFilho('')
    setAvancados(filtrosAvancadosVazios)
  }
  // comparação null-safe via chaveFiltro (trim + espaços colapsados + normaliza):
  // o valor escolhido no select casa com a MESMA chave usada para derivar as
  // opções — produto com marca " TEK BOND " aparece quando se escolhe
  // "TEK BOND", e marca genuinamente diferente ("TEKBOND") NÃO aparece
  const aplicarFiltros = (lista: Produto[]) =>
    lista.filter(
      (item) =>
        (!filtroMarca || chaveFiltro(item.marca) === chaveFiltro(filtroMarca)) &&
        (!filtroPai || chaveFiltro(item.grupoPai) === chaveFiltro(filtroPai)) &&
        (!filtroFilho || chaveFiltro(item.grupoFilho) === chaveFiltro(filtroFilho)),
    )
  // filtros avançados combinam com os básicos: camada adicional em memória
  // sobre a lista JÁ filtrada (aplicarFiltros), sem tocar em gravação/sync
  const produtosFiltrados = aplicarFiltrosAvancados(
    aplicarFiltros(produtos),
    avancados,
    tabelaPadrao,
  )
  // contador mostra o "X de Y produtos" com TODOS os filtros (básicos + avançados)
  const totalComAvancados = aplicarFiltrosAvancados(produtos, avancados, tabelaPadrao).length
  const selecionarPai = (valor: string) => {
    setFiltroPai(valor)
    // filho escolhido pode não pertencer ao novo pai — limpa para não travar a lista
    if (
      filtroFilho &&
      valor &&
      !banco.gruposFilhos.some(
        (item) => normaliza(item.grupoPai) === normaliza(valor) && item.nome === filtroFilho,
      )
    )
      setFiltroFilho('')
  }
  const abrirNovo = () => {
    // imagem começa VAZIA: o placeholder antigo (img.usecurling.com) era baixado
    // pelo cron migraImagensProdutos e gravado em imagemArquivo — e aí a foto
    // real informada depois nunca aparecia (o cron pula quem já tem arquivo e o
    // front prefere o arquivo). Produto sem imagem mostra o placeholder limpo.
    setProduto({ ...vazio, criadoEm: new Date().toISOString() })
    setModal(true)
  }
  const salvar = async () => {
    if (
      !produto.codigo.trim() ||
      !produto.descricao.trim() ||
      !produto.marca.trim() ||
      produto.custo <= 0
    )
      return alert('Preencha código, descrição, marca e custo.')
    if (!produto.grupoPai || !produto.grupoFilho)
      return alert('Selecione o Grupo Pai e o Grupo Filho já cadastrados.')
    const paiValido = banco.gruposFilhos.some((item) => item.grupoPai === produto.grupoPai)
    const filhoValido = banco.gruposFilhos.some(
      (item) => item.grupoPai === produto.grupoPai && item.nome === produto.grupoFilho,
    )
    if (!paiValido || !filhoValido)
      return alert('Grupo Pai ou Grupo Filho inválido. Selecione apenas grupos já cadastrados.')
    // anti-duplicidade: consulta direto no banco (a cópia da store é paginada e
    // pode estar incompleta) se já existe OUTRO produto com o mesmo código —
    // em edição/ativação, o próprio registro é excluído da comparação.
    // E manter o PRÓPRIO código atual nunca é duplicidade (mesmo que exista
    // outro registro gêmeo com o mesmo código no banco — caso 3030): a checagem
    // só roda quando o código é trocado por um diferente do que o produto já tem.
    const codigoAtualNoBanco = produto.id
      ? (banco.produtos.find((item) => item.id === produto.id)?.codigo ?? '')
      : ''
    const mantemProprioCodigo =
      produto.id !== '' && chaveCodigo(produto.codigo) === chaveCodigo(codigoAtualNoBanco)
    const duplicado = mantemProprioCodigo
      ? false
      : await checarProdutoDuplicado(produto.codigo, produto.id || undefined)
    if (duplicado) return alert(`Já existe um produto com o código ${produto.codigo}.`)
    try {
      // toda gravação exige sessão PocketBase (regras @request.auth.id != ''):
      // sem isso o PATCH anônimo em registro existente devolve 404
      await garantirAuthPb()
      const carga = {
        codigo: produto.codigo,
        descricao: produto.descricao,
        observacao: produto.observacao ?? '',
        marca: produto.marca,
        custo: produto.custo,
        unidade: produto.unidade,
        multiploVenda: produto.multiploVenda,
        pesoUnitario: produto.pesoUnitario,
        // embalagem opcional (migration 0015): vazio grava null = não informado
        quantidadePorCaixa: produto.quantidadePorCaixa ?? null,
        quantidadePorPallet: produto.quantidadePorPallet ?? null,
        refFornecedor: produto.refFornecedor ?? '',
        precoOferta: produto.precoOferta ?? null,
        grupoPai: produto.grupoPai,
        grupoFilho: produto.grupoFilho,
        imagem: produto.imagem,
        ativo: produto.ativo,
        criadoEm: produto.criadoEm,
      }
      // em edição grava no registro aberto (produto.id) — nunca num achado por
      // código (gêmeos 3030/3026). Produto novo só chega aqui porque a checagem
      // de duplicidade NÃO achou NENHUM registro com o código no BANCO, então
      // create é seguro — procurar "existente" na cópia paginada em memória era
      // o vetor restante de gêmeo (podia mirar registro de outra página/grafo).
      const alvoId = produto.id
      if (alvoId) await pb.collection('produtos').update(alvoId, carga)
      else await pb.collection('produtos').create(carga)
      recarregar()
      setModal(false)
    } catch (erro) {
      if (ehViolacaoCodigoUnico(erro)) return alert(mensagemCodigoDuplicado(produto.codigo))
      alert(
        `Falha ao salvar o produto ${produto.codigo}: ${
          erro instanceof Error ? erro.message : 'erro desconhecido'
        }`,
      )
    }
  }
  // atualização rápida de custo: grava SOMENTE o campo custo (payload de um
  // campo — nunca nome, código, preço, grupos ou ativo), fora do caminho de
  // salvar produto completo para não acionar a checagem de código duplicado.
  // Histórico: lê o custo ATUAL do banco antes do PATCH (nunca o estado da
  // tela) e registra a alteração na coleção historicoCustos; se o custo do
  // banco já for igual ao novo, o próprio registrador não grava nada.
  const salvarCusto = async (alvo: Produto, custo: number) => {
    // sessão PocketBase antes do PATCH (PATCH anônimo em registro existente devolve 404)
    await garantirAuthPb()
    const anterior = await custoAtualDoProduto(alvo.id)
    await pb.collection('produtos').update(alvo.id, { custo })
    try {
      await registrarHistoricoCusto(alvo.id, alvo.codigo, anterior, custo)
    } catch (erroHistorico) {
      // o custo foi gravado; falha isolada no histórico não deve bloquear a tela
      console.warn('Falha ao registrar histórico de custo:', erroHistorico)
    }
    recarregar()
  }
  const excluir = async (alvo: Produto) => {
    if (!window.confirm(`Excluir definitivamente o produto ${alvo.codigo}?`)) return
    try {
      // sessão PocketBase antes do delete (DELETE anônimo devolve 404) e, se o
      // token morreu entre a checagem e a chamada, renova e tenta DE NOVO —
      // "The requested resource wasn't found" em registro existente é 99% sessão
      await garantirAuthPb()
      try {
        await pb.collection('produtos').delete(alvo.id)
      } catch (primeiro) {
        const status = (primeiro as { status?: number }).status
        if (status !== 404) throw primeiro
        // 404 em registro que a tela acabou de listar pode ser token válido só
        // no formato: força reautenticação e repete a exclusão do MESMO id
        pb.authStore.clear()
        await garantirAuthPb()
        await pb.collection('produtos').delete(alvo.id)
      }
      recarregar()
    } catch (erro) {
      alert(
        `Falha ao excluir o produto ${alvo.codigo}: ${
          erro instanceof Error ? erro.message : 'erro desconhecido'
        }. Se o erro persistir, recarregue a página (F5) e tente novamente.`,
      )
    }
  }
  // exportação lê TODAS as páginas direto do banco (não a cópia paginada da
  // store): garante que o CSV contenha exatamente os produtos gravados,
  // batendo com o total da listagem
  const exportar = async () => {
    const exportando = exportandoRef.current
    if (exportando) return
    exportandoRef.current = true
    try {
      const todos = await listarTudo('produtos', mapearProduto, undefined, '-created')
      const linhas = todos.map((p) =>
        [
          p.codigo,
          p.descricao,
          p.observacao,
          p.marca,
          p.custo.toFixed(2).replace('.', ','),
          p.unidade,
          p.multiploVenda,
          p.pesoUnitario.toFixed(2).replace('.', ','),
          p.refFornecedor,
          p.precoOferta?.toFixed(2).replace('.', ',') ?? '',
          p.grupoPai,
          p.grupoFilho,
          p.quantidadePorCaixa ?? '',
          p.quantidadePorPallet ?? '',
        ]
          .map(escapaCsv)
          .join(';'),
      )
      downloadTexto(
        `\uFEFF${[CABECALHO, ...linhas].join('\n')}`,
        'catalogo-solar.csv',
        'text/csv;charset=utf-8',
      )
      if (todos.length !== banco.produtos.length)
        alert(
          `Exportado ${todos.length} itens direto do banco (a listagem em memória mostrava ${banco.produtos.length}). Recarregue a página para sincronizar.`,
        )
    } catch (erro) {
      alert(
        `Falha ao exportar o catálogo: ${erro instanceof Error ? erro.message : 'erro desconhecido'}`,
      )
    } finally {
      exportandoRef.current = false
    }
  }
  const importar = async (arquivo: File) => {
    if (!arquivo.name.toLowerCase().endsWith('.csv')) {
      setRelatorio({
        lidas: 0,
        criados: 0,
        atualizados: 0,
        erros: [
          {
            linha: 0,
            motivo:
              'Formato não suportado neste navegador. Salve a planilha como CSV UTF-8 separado por ponto e vírgula.',
          },
        ],
        preview: [],
        arquivo: arquivo.name,
      })
      return
    }
    const texto = (await arquivo.text()).replace(/^\uFEFF/, '')
    const brutas = texto.split(/\r?\n/)
    // descarta linhas realmente vazias e um eventual marcador de cabeçalho
    // (ex.: linha "CABECALHO") ANTES das colunas — o arquivo pode vir sem ele
    const ehVaziaOuMarcador = (linha: string) => {
      const limpa = linha
        .trim()
        .replace(/^"+|"+$/g, '')
        .toUpperCase()
      return !limpa || limpa === 'CABECALHO'
    }
    let inicio = 0
    while (inicio < brutas.length && ehVaziaOuMarcador(brutas[inicio])) inicio += 1
    const linhas = brutas.slice(inicio)
    const cabecalho = (linhas.shift() ?? '').trim()
    // aceita o cabeçalho atual (com embalagem) e o antigo (sem as colunas) —
    // no legado os campos de caixa/palete simplesmente não vêm na linha.
    // Comparação célula a célula (trim + caixa): espaços sobrando, quebra \r ou
    // variação de caixa no cabeçalho não rejeitam mais o arquivo inteiro
    const normalizaCabecalho = (h: string) =>
      h
        .split(';')
        .map((c) => c.trim())
        .join(';')
        .toLowerCase()
    const cabecalhoNormalizado = normalizaCabecalho(cabecalho)
    const aceitos = [CABECALHO, CABECALHO_LEGADO].map(normalizaCabecalho)
    if (!aceitos.includes(cabecalhoNormalizado)) {
      setRelatorio({
        lidas: 0,
        criados: 0,
        atualizados: 0,
        erros: [{ linha: 1, motivo: `Cabeçalho inválido. Use exatamente: ${CABECALHO}` }],
        preview: [],
        arquivo: arquivo.name,
      })
      return
    }
    const campos = (
      cabecalhoNormalizado === normalizaCabecalho(CABECALHO) ? CABECALHO : CABECALHO_LEGADO
    ).split(';')
    const validos: Produto[] = []
    const erros: Relatorio['erros'] = []
    const preview: Relatorio['preview'] = []
    let ignoradas = 0
    linhas.forEach((linha, indice) => {
      const valores = parsearLinhaCsv(linha)
      // linha totalmente vazia (só separadores/espaços — lixo comum no fim de
      // planilhas exportadas): ignora em silêncio; não é erro e não conta como lida
      if (valores.every((campo) => !campo)) {
        ignoradas += 1
        return
      }
      const obj = Object.fromEntries(campos.map((campo, i) => [campo, (valores[i] ?? '').trim()]))
      if (preview.length < 5) preview.push(obj)
      const faltantes = [
        'codigo',
        'descricao',
        'marca',
        'custo',
        'unidade',
        'grupoPai',
        'grupoFilho',
      ].filter((campo) => !obj[campo])
      const custo = paraNumeroCsv(obj.custo)
      const multiplo = paraNumeroCsv(obj.multiploVenda)
      const peso = paraNumeroCsv(obj.pesoUnitario)
      const oferta = obj.precoOferta ? paraNumeroCsv(obj.precoOferta) : undefined
      // embalagem (opcional): inteiro >= 0; vazio = não informado
      const porCaixa = obj.qtdPorCaixa ? Math.trunc(paraNumeroCsv(obj.qtdPorCaixa)) : undefined
      const porPallet = obj.qtdPorPallet ? Math.trunc(paraNumeroCsv(obj.qtdPorPallet)) : undefined
      if (
        faltantes.length ||
        !Number.isFinite(custo) ||
        custo <= 0 ||
        !Number.isFinite(multiplo) ||
        multiplo <= 0 ||
        !Number.isFinite(peso) ||
        (oferta !== undefined && !Number.isFinite(oferta)) ||
        (porCaixa !== undefined && !Number.isFinite(porCaixa)) ||
        (porPallet !== undefined && !Number.isFinite(porPallet))
      ) {
        erros.push({
          linha: inicio + indice + 2,
          motivo: faltantes.length
            ? `Campos obrigatórios ausentes: ${faltantes.join(', ')}`
            : 'Valor numérico inválido em custo, múltiplo, peso, oferta ou embalagem.',
        })
        return
      }
      validos.push({
        id: '',
        codigo: obj.codigo,
        descricao: obj.descricao,
        observacao: obj.observacao,
        marca: obj.marca,
        custo,
        unidade: obj.unidade as Unidade,
        multiploVenda: multiplo,
        pesoUnitario: peso,
        refFornecedor: obj.refFornecedor,
        precoOferta: oferta,
        quantidadePorCaixa: porCaixa || undefined,
        quantidadePorPallet: porPallet || undefined,
        grupoPai: obj.grupoPai,
        grupoFilho: obj.grupoFilho,
        // URL da foto: só aceita http(s) vinda da planilha (coluna opcional
        // "imagem"); vazio/garbage fica sem imagem — nunca um placeholder fixo,
        // que o cron gravava no banco e bloqueava a foto real depois
        imagem: /^https?:\/\//i.test(obj.imagem ?? '') ? (obj.imagem ?? '').trim() : '',
        ativo: true,
        criadoEm: new Date().toISOString(),
      })
    })
    // grava direto no PocketBase, em lotes paralelos, e conta o que de fato gravou:
    // relatório só mostra criados/atualizados confirmados; falha vira linha de erro.
    // (antes passava por atualizarBanco/sincronizar, que engolia falhas e reportava tudo)
    await garantirAuthPb()
    const cargaDe = (item: Produto) => ({
      codigo: item.codigo,
      descricao: item.descricao,
      observacao: item.observacao,
      marca: item.marca,
      custo: item.custo,
      unidade: item.unidade,
      multiploVenda: item.multiploVenda,
      pesoUnitario: item.pesoUnitario,
      refFornecedor: item.refFornecedor,
      precoOferta: item.precoOferta ?? null,
      // embalagem opcional: vazio/0 grava null = não informado (mesma regra do salvar)
      quantidadePorCaixa: item.quantidadePorCaixa ?? null,
      quantidadePorPallet: item.quantidadePorPallet ?? null,
      grupoPai: item.grupoPai,
      grupoFilho: item.grupoFilho,
      imagem: item.imagem ?? '',
      ativo: item.ativo,
      criadoEm: item.criadoEm,
    })
    let criados = 0
    let atualizados = 0
    const falhasEscrita: Relatorio['erros'] = []
    const tamanhoLote = 8
    // cache de código → id: evita um lookup por linha; cada lookup não encontrado
    // só é consultado uma vez mesmo que o código apareça em várias linhas — e é
    // invalidado/reescrevo após cada create (linhas repetidas no MESMO arquivo
    // atualizam o registro que a própria importação criou, nunca criam gêmeo).
    // Lookup via produtosPorCodigo: comparação normalizada (trim/caixa, mesma
    // tolerância da checagem de duplicidade) e, com gêmeos pré-existentes no
    // banco (caso 3026/3030), atualiza o mais recente (-created) em vez de
    // escolher "o primeiro" por id — nunca cria um novo registro nesses casos.
    const cacheIdPorCodigo = new Map<string, string | null>()
    const idNoBanco = async (codigo: string): Promise<string | null> => {
      const chave = chaveCodigo(codigo)
      if (cacheIdPorCodigo.has(chave)) return cacheIdPorCodigo.get(chave) ?? null
      try {
        const gemeos = await produtosPorCodigo(codigo)
        const alvo = gemeos[0]?.id ?? null
        cacheIdPorCodigo.set(chave, alvo)
        return alvo
      } catch {
        return null
      }
    }
    // criação bloqueada pela trava do banco (índice único de codigo): refaz a
    // linha como ATUALIZAÇÃO do registro existente — nunca cria gêmeo
    const gravar = async (item: Produto): Promise<'criado' | 'atualizado'> => {
      const idBanco = await idNoBanco(item.codigo)
      if (idBanco) {
        await pb.collection('produtos').update(idBanco, cargaDe(item))
        return 'atualizado'
      }
      try {
        const criado = await pb.collection('produtos').create(cargaDe(item))
        cacheIdPorCodigo.set(chaveCodigo(item.codigo), criado.id)
        return 'criado'
      } catch (erro) {
        if (!ehViolacaoCodigoUnico(erro)) throw erro
        // o lookup do cache tinha ficado velho (registro chegou por outro
        // caminho): reconsulta o banco e atualiza o registro que a trava apontou
        const gemeos = await produtosPorCodigo(item.codigo)
        const alvo = gemeos[0]?.id
        if (!alvo) throw erro
        cacheIdPorCodigo.set(chaveCodigo(item.codigo), alvo)
        await pb.collection('produtos').update(alvo, cargaDe(item))
        return 'atualizado'
      }
    }
    for (let inicio = 0; inicio < validos.length; inicio += tamanhoLote) {
      const lote = validos.slice(inicio, inicio + tamanhoLote)
      const resultados = await Promise.allSettled(lote.map((item) => gravar(item)))
      resultados.forEach((resultado, posicao) => {
        const item = lote[posicao]
        if (resultado.status === 'fulfilled') {
          if (resultado.value === 'criado') criados += 1
          else atualizados += 1
        } else {
          falhasEscrita.push({
            linha: 0,
            motivo: `${item.codigo} — ${resultado.reason instanceof Error ? resultado.reason.message : 'falha ao gravar'}`,
          })
        }
      })
    }
    if (criados + atualizados > 0) recarregar()
    setRelatorio({
      lidas: linhas.length - ignoradas,
      criados,
      atualizados,
      erros: [...erros, ...falhasEscrita],
      preview,
      arquivo: arquivo.name,
    })
    if (arquivoRef.current) arquivoRef.current.value = ''
  }
  const importarCsv = async (arquivo: File) => {
    if (importandoRef.current) return
    importandoRef.current = true
    // limpa o input JÁ: se a leitura/escrita falhar, reselecionar o MESMO
    // arquivo precisa disparar onChange de novo (antes o valor ficava preso
    // e a segunda tentativa era um no-op silencioso — "não faz nada")
    if (arquivoRef.current) arquivoRef.current.value = ''
    try {
      await importar(arquivo)
    } catch (erro) {
      // qualquer falha real (leitura, sessão, rede) aparece no relatório —
      // nunca uma rejeição silenciosa sem feedback na tela
      setRelatorio({
        lidas: 0,
        criados: 0,
        atualizados: 0,
        erros: [
          {
            linha: 0,
            motivo: `Falha ao importar: ${
              erro instanceof Error ? erro.message : 'erro desconhecido'
            }. Verifique se o arquivo é um CSV UTF-8 separado por ponto e vírgula e tente novamente.`,
          },
        ],
        preview: [],
        arquivo: arquivo.name,
      })
    } finally {
      importandoRef.current = false
    }
  }
  return (
    <AdminPage
      titulo="Produtos"
      subtitulo="CRUD completo, custos administrativos e conciliação por código via CSV canônico."
      acao={
        <div className="flex flex-wrap gap-2">
          <button
            onClick={exportar}
            className="flex items-center gap-2 rounded-lg border bg-white px-4 py-2.5 text-sm font-bold text-brand"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </button>
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border bg-white px-4 py-2.5 text-sm font-bold text-brand">
            <Upload className="h-4 w-4" />
            Importar CSV
            <input
              ref={arquivoRef}
              type="file"
              accept=".csv,.xls,.xlsx"
              className="sr-only"
              onChange={(e) => e.target.files?.[0] && void importarCsv(e.target.files[0])}
            />
          </label>
          <button
            onClick={() => setModalCustos(true)}
            className="flex items-center gap-2 rounded-lg border bg-white px-4 py-2.5 text-sm font-bold text-brand"
          >
            <Banknote className="h-4 w-4" />
            Importar custos
          </button>
          <button
            onClick={abrirNovo}
            className="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold"
          >
            <Plus className="h-4 w-4" />
            Novo produto
          </button>
        </div>
      }
    >
      {relatorio && (
        <section className="mb-5 rounded-lg border bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2 font-bold text-brand">
                <FileSpreadsheet className="h-5 w-5 text-accent" />
                Relatório de importação
              </h2>
              <p className="mt-1 text-xs text-slate-500">{relatorio.arquivo}</p>
            </div>
            <button onClick={() => setRelatorio(null)} className="text-xs font-bold text-slate-500">
              Fechar
            </button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-4">
              <strong className="text-2xl text-brand">{relatorio.lidas}</strong>
              <p className="text-xs text-slate-500">linhas lidas</p>
            </div>
            <div className="rounded-lg bg-green-50 p-4">
              <strong className="text-2xl text-green-700">{relatorio.criados}</strong>
              <p className="text-xs text-green-700">criados</p>
            </div>
            <div className="rounded-lg bg-blue-50 p-4">
              <strong className="text-2xl text-blue-700">{relatorio.atualizados}</strong>
              <p className="text-xs text-blue-700">atualizados</p>
            </div>
            <div className="rounded-lg bg-red-50 p-4">
              <strong className="text-2xl text-red-700">{relatorio.erros.length}</strong>
              <p className="text-xs text-red-700">erros</p>
            </div>
          </div>
          {relatorio.lidas !==
            relatorio.criados + relatorio.atualizados + relatorio.erros.length && (
            <p className="mt-3 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">
              Atenção: linhas lidas ≠ criados + atualizados + erros. Verifique linhas duplicadas
              (código repetido) no arquivo.
            </p>
          )}
          {relatorio.preview.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <p className="mb-2 text-xs font-bold uppercase text-slate-500">Prévia lida</p>
              <table className="w-full min-w-[700px] text-xs">
                <thead>
                  <tr className="bg-slate-50">
                    {Object.keys(relatorio.preview[0])
                      .slice(0, 6)
                      .map((campo) => (
                        <th key={campo} className="px-3 py-2 text-left">
                          {campo}
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody>
                  {relatorio.preview.map((linha, indice) => (
                    <tr key={indice} className="border-t">
                      {Object.values(linha)
                        .slice(0, 6)
                        .map((valor, i) => (
                          <td key={i} className="max-w-48 truncate px-3 py-2">
                            {valor}
                          </td>
                        ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {relatorio.erros.length > 0 && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
              <p className="text-xs font-bold uppercase text-red-700">Linhas rejeitadas</p>
              {relatorio.erros.map((erro) => (
                <p key={`${erro.linha}-${erro.motivo}`} className="mt-2 text-xs text-red-700">
                  Linha {erro.linha || '—'}: {erro.motivo}
                </p>
              ))}
            </div>
          )}
        </section>
      )}
      <section className="surface">
        <div className="sticky top-16 z-20 rounded-t-lg border-b bg-white">
          <div className="p-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs font-semibold text-slate-500">
                Buscar
                <div className="relative mt-1 w-full sm:w-72">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Código, descrição ou marca"
                    className="h-11 w-full rounded-lg border pl-10 pr-3 text-sm"
                  />
                </div>
              </label>
              <label className="text-xs font-semibold text-slate-500">
                Marca
                <select
                  value={filtroMarca}
                  onChange={(e) => setFiltroMarca(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border bg-white px-3 text-sm sm:w-48"
                >
                  <option value="">Todas</option>
                  {opcoesMarcas.map((opcao) => (
                    <option key={opcao.chave} value={opcao.rotulo}>
                      {opcao.rotulo}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-500">
                Grupo Pai
                <select
                  value={filtroPai}
                  onChange={(e) => selecionarPai(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border bg-white px-3 text-sm sm:w-48"
                >
                  <option value="">Todos</option>
                  {paisFiltro.map((pai) => (
                    <option key={pai} value={pai}>
                      {pai}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-500">
                Grupo Filho
                <select
                  value={filtroFilho}
                  onChange={(e) => setFiltroFilho(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border bg-white px-3 text-sm disabled:bg-slate-100 disabled:text-slate-400 sm:w-48"
                >
                  <option value="">Todos</option>
                  {filhosDisponiveis.map((filho) => (
                    <option key={filho.id} value={filho.nome}>
                      {filho.nome}
                    </option>
                  ))}
                </select>
              </label>
              <FiltrosAvancadosProdutos
                valor={avancados}
                tabelaReferencia={tabelaPadrao}
                aberto={avancadosAbertos}
                onAlternar={() => setAvancadosAbertos((atual) => !atual)}
                onChange={setAvancados}
              />
              {temFiltro && (
                <button
                  onClick={limparFiltros}
                  className="h-11 rounded-lg border px-4 text-sm font-bold text-brand"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          </div>
          <p className="px-4 pb-3 text-xs text-slate-500">
            {produtosFiltrados.length} de {totalComAvancados} produtos{' '}
            {busca || temFiltro ? 'encontrados' : 'cadastrados'}
            {buscando ? ' · buscando no banco…' : ''}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Produto</th>
                <th className="px-4 py-3">Marca</th>
                <th className="px-4 py-3">Grupo</th>
                <th className="px-4 py-3 text-right">Custo</th>
                <th className="px-4 py-3">Unidade</th>
                <th className="px-4 py-3">Situação</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {produtosFiltrados.map((item) => (
                <tr key={item.codigo} className="border-t hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <ImagemProdutoFila
                        src={urlImagemProduto(item, true)}
                        fallbackSrc={item.imagem || undefined}
                        alt=""
                        className="h-11 w-11 flex-none rounded border"
                      />
                      <div>
                        <strong className="text-brand">{item.codigo}</strong>
                        <p className="max-w-md text-xs">{item.descricao}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">{item.marca}</td>
                  <td className="px-4 py-3">
                    <p>{item.grupoPai}</p>
                    <p className="text-xs text-slate-400">{item.grupoFilho}</p>
                  </td>
                  <td className="px-4 py-3 text-right font-bold tabular">
                    {item.custo.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </td>
                  <td className="px-4 py-3">
                    {item.unidade} · múlt. {item.multiploVenda}
                    <EmbalagemBadges
                      className="mt-1"
                      quantidadePorCaixa={item.quantidadePorCaixa}
                      quantidadePorPallet={item.quantidadePorPallet}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-bold ${item.ativo ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-500'}`}
                    >
                      {item.ativo ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => setProdutoHistorico(item)}
                        aria-label={`Ver histórico de custo de ${item.codigo}`}
                        className="rounded border p-2 text-brand"
                      >
                        <History className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setProdutoCusto(item)}
                        aria-label={`Atualizar custo de ${item.codigo}`}
                        className="rounded border p-2 text-brand"
                      >
                        <Banknote className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => {
                          setProduto(item)
                          setModal(true)
                        }}
                        aria-label={`Editar ${item.codigo}`}
                        className="rounded border p-2 text-brand"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => excluir(item)}
                        aria-label={`Excluir ${item.codigo}`}
                        className="rounded border p-2 text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {modal && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="w-full max-w-3xl rounded-lg bg-white p-6 shadow-2xl">
            <div className="flex justify-between">
              <h2 className="text-xl font-bold text-brand">
                {banco.produtos.some((item) => item.codigo === produto.codigo)
                  ? 'Editar produto'
                  : 'Novo produto'}
              </h2>
              <button onClick={() => setModal(false)}>✕</button>
            </div>
            <div className="mt-5 grid max-h-[65vh] gap-4 overflow-y-auto pr-2 sm:grid-cols-2">
              {[
                ['Código', 'codigo'],
                ['Descrição', 'descricao'],
                ['Marca', 'marca'],
                ['Referência fornecedor', 'refFornecedor'],
                ['Imagem (URL)', 'imagem'],
              ].map(([rotulo, campo]) => (
                <label
                  key={campo}
                  className={`text-sm font-semibold ${campo === 'descricao' || campo === 'imagem' ? 'sm:col-span-2' : ''}`}
                >
                  {rotulo}
                  <input
                    value={String(produto[campo as keyof Produto] ?? '')}
                    onChange={(e) => setProduto({ ...produto, [campo]: e.target.value })}
                    className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                  />
                </label>
              ))}
              <label className="text-sm font-semibold">
                Grupo Pai
                <select
                  value={produto.grupoPai}
                  onChange={(e) =>
                    setProduto({ ...produto, grupoPai: e.target.value, grupoFilho: '' })
                  }
                  className="mt-2 h-11 w-full rounded-lg border bg-white px-3 font-normal"
                >
                  <option value="">Selecione o grupo pai</option>
                  {pais.map((pai) => (
                    <option key={pai} value={pai}>
                      {pai}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Grupo Filho
                <select
                  value={produto.grupoFilho}
                  onChange={(e) => setProduto({ ...produto, grupoFilho: e.target.value })}
                  disabled={!produto.grupoPai}
                  className="mt-2 h-11 w-full rounded-lg border bg-white px-3 font-normal disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">
                    {produto.grupoPai ? 'Selecione o grupo filho' : 'Escolha o grupo pai primeiro'}
                  </option>
                  {filhosDoPai.map((filho) => (
                    <option key={filho.id} value={filho.nome}>
                      {filho.nome}
                      {!filho.ativo ? ' (inativo)' : ''}
                    </option>
                  ))}
                </select>
              </label>
              {[
                ['Custo', 'custo'],
                ['Múltiplo de venda', 'multiploVenda'],
                ['Peso unitário', 'pesoUnitario'],
                ['Qtd. por caixa (opcional)', 'quantidadePorCaixa'],
                ['Qtd. por palete (opcional)', 'quantidadePorPallet'],
                ['Preço oferta (opcional)', 'precoOferta'],
              ].map(([rotulo, campo]) => (
                <label key={campo} className="text-sm font-semibold">
                  {rotulo}
                  <input
                    type="number"
                    step="0.01"
                    value={(produto[campo as keyof Produto] as number) ?? ''}
                    onChange={(e) =>
                      setProduto({
                        ...produto,
                        [campo]: e.target.value === '' ? undefined : Number(e.target.value),
                      })
                    }
                    className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                  />
                </label>
              ))}
              <label className="text-sm font-semibold">
                Unidade
                <select
                  value={produto.unidade}
                  onChange={(e) => setProduto({ ...produto, unidade: e.target.value as Unidade })}
                  className="mt-2 h-11 w-full rounded-lg border bg-white px-3 font-normal"
                >
                  {['UN', 'PC', 'CX', 'PCT', 'MT', 'KG', 'M2'].map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-end gap-2 pb-3 text-sm">
                <input
                  type="checkbox"
                  checked={produto.ativo}
                  onChange={(e) => setProduto({ ...produto, ativo: e.target.checked })}
                />
                Produto ativo
              </label>
              <label className="sm:col-span-2 text-sm font-semibold">
                Observação
                <textarea
                  value={produto.observacao}
                  onChange={(e) => setProduto({ ...produto, observacao: e.target.value })}
                  rows={3}
                  className="mt-2 w-full rounded-lg border p-3 font-normal"
                />
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setModal(false)} className="rounded-lg border px-4 py-2">
                Cancelar
              </button>
              <button onClick={salvar} className="btn-accent rounded-lg px-5 py-2 font-bold">
                Salvar produto
              </button>
            </div>
          </div>
        </div>
      )}
      {produtoCusto && (
        <ModalAtualizarCusto
          produto={produtoCusto}
          onSalvar={salvarCusto}
          onFechar={() => setProdutoCusto(null)}
        />
      )}
      {produtoHistorico && (
        <ModalHistoricoCusto
          produto={produtoHistorico}
          onFechar={() => setProdutoHistorico(null)}
        />
      )}
      {modalCustos && (
        <ModalImportarCustos onImportado={recarregar} onFechar={() => setModalCustos(false)} />
      )}
    </AdminPage>
  )
}
