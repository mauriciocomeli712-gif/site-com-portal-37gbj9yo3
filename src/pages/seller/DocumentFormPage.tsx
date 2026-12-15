import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  BadgePercent,
  CheckCircle2,
  PackagePlus,
  Search,
  Trash2,
} from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { moeda, normaliza, percentual } from '@/lib/format'
import { orcamentoEditavel } from '@/lib/edicao'
import { comissaoDoDocumento } from '@/lib/comissao'
import { calcularAcrescimo, percentualAcrescimo, rotuloAcrescimo } from '@/lib/acrescimo'
import { violacoesTetoDesconto } from '@/lib/tabelaItem'
import { diferencasDocumento, diferencasItens } from '@/lib/aprovacao'
import { mensagemErro, produtosComPrecos, useDadosVendedor, useSolar } from '@/store/SolarStore'
import { useColecoes } from '@/store/use-colecoes'
import { urlImagemProduto } from '@/lib/imagens-produto'
import { ImagemProdutoFila } from '@/components/ImagemProdutoFila'
import type { ItemDocumento, TipoDocumento } from '@/types'

export default function DocumentFormPage({
  tipo = 'orcamento',
  admin = false,
}: {
  tipo?: Extract<TipoDocumento, 'orcamento' | 'bonificacao'>
  /** Modo gestor: edita um PEDIDO aguardando aprovação (rota /admin/documentos/:id/editar). */
  admin?: boolean
}) {
  const dados = useDadosVendedor()
  const solar = useSolar()
  const banco = solar.banco
  // condições, clientes, documentos e vendedores chegam SOB DEMANDA (fase 2 do
  // boot não baixa mais nada): o formulário pede o que usa, em paralelo
  useColecoes(
    admin
      ? ['condicoes', 'clientes', 'documentos']
      : ['condicoes', 'documentos', 'clientes', 'vendedores'],
  )
  const navigate = useNavigate()
  const { documentoId } = useParams()
  // modo edição: vendedor edita orçamento aberto; gestor edita pedido aguardando aprovação
  const emEdicao = documentoId
    ? (admin ? banco.documentos : dados.documentos).find((item) => item.id === documentoId)
    : undefined
  const editavel =
    !!emEdicao && orcamentoEditavel(emEdicao, banco.documentos, admin ? 'admin' : 'vendedor')
  const editando = !!documentoId
  // prefill dos dados do documento quando a base termina de carregar em modo edição
  const preenchido = editando && !!emEdicao
  const [clienteId, setClienteId] = useState('')
  const [tabela, setTabela] = useState('')
  const [condicaoId, setCondicaoId] = useState('')
  const [busca, setBusca] = useState('')
  const [itens, setItens] = useState<ItemDocumento[]>([])
  const [descontoGeral, setDescontoGeral] = useState(0)
  const [acrescimoGeral, setAcrescimoGeral] = useState(0)
  const [observacoes, setObservacoes] = useState('')
  const [justificativa, setJustificativa] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const bonificacao = tipo === 'bonificacao'
  useEffect(() => {
    if (!preenchido) return
    setClienteId(emEdicao!.clienteId)
    setTabela(emEdicao!.tabelaPrecoId ?? emEdicao!.tabelaPreco)
    setCondicaoId(emEdicao!.condicaoPagamentoId || dados.condicoes[0]?.id || '')
    // itens vindos do PocketBase podem vir malformados (legado/parcial):
    // normaliza ANTES de renderizar/editar para nunca estourar a tela
    setItens(
      (emEdicao!.itens ?? [])
        .filter((item): item is ItemDocumento => !!item && typeof item === 'object')
        .map((item) => ({
          ...item,
          quantidade: Number(item.quantidade) || 0,
          precoTabela: Number(item.precoTabela) || 0,
          precoNegociado: Number(item.precoNegociado) || 0,
          descontoItem: Number.isFinite(Number(item.descontoItem))
            ? Number(item.descontoItem)
            : item.precoTabela > 0
              ? Math.max(0, (1 - item.precoNegociado / item.precoTabela) * 100)
              : 0,
          total: Number(item.total) || 0,
        })),
    )
    setDescontoGeral(emEdicao!.descontoGeral)
    setAcrescimoGeral(emEdicao!.acrescimoGeral)
    setObservacoes(emEdicao!.observacoes)
    setJustificativa(emEdicao!.justificativa ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preenchido])
  const listaClientes = admin ? banco.clientes : dados.clientes
  const listaProdutos = useMemo(() => produtosComPrecos(banco), [banco])
  const tabelaPadraoId = tabela || banco.tabelas[0]?.id || ''
  const sugestoes = useMemo(() => {
    const termo = normaliza(busca)
    if (termo.length < 2) return []
    return listaProdutos
      .filter(
        (produto) =>
          normaliza(`${produto.codigo} ${produto.descricao}`).includes(termo) &&
          !itens.some((item) => item.codigo === produto.codigo),
      )
      .slice(0, 8)
  }, [busca, itens, listaProdutos])

  const adicionar = (codigo: string) => {
    const produto = listaProdutos.find((item) => item.codigo === codigo)
    if (!produto) return
    const precoTabela = produto.precos[tabelaPadraoId] ?? 0
    const precoNegociado = bonificacao ? 0 : precoTabela
    setItens((atual) => [
      ...atual,
      {
        codigo: produto.codigo,
        descricao: produto.descricao,
        grupoFilho: produto.grupoFilho,
        quantidade: produto.multiploVenda,
        tabela: tabelaPadraoId,
        precoTabela,
        precoNegociado,
        descontoItem: bonificacao ? 100 : 0,
        total: precoNegociado * produto.multiploVenda,
      },
    ])
    setBusca('')
  }

  const atualizarItem = (codigo: string, alteracao: Partial<ItemDocumento>) =>
    setItens((atuais) =>
      atuais.map((item) => {
        if (item.codigo !== codigo) return item
        const proximo = { ...item, ...alteracao }
        proximo.total = Math.round(proximo.quantidade * proximo.precoNegociado * 100) / 100
        proximo.descontoItem =
          proximo.precoTabela > 0
            ? Math.max(0, (1 - proximo.precoNegociado / proximo.precoTabela) * 100)
            : 0
        return proximo
      }),
    )

  const validarQuantidade = (codigo: string) => {
    const produto = listaProdutos.find((item) => item.codigo === codigo)
    const item = itens.find((valor) => valor.codigo === codigo)
    if (!produto || !item) return
    const multiplo = produto.multiploVenda
    const ajustada = Math.max(multiplo, Math.ceil(item.quantidade / multiplo) * multiplo)
    if (ajustada !== item.quantidade) {
      atualizarItem(codigo, { quantidade: ajustada })
      setMensagem(
        `A quantidade de ${produto.codigo} foi ajustada para ${ajustada}, respeitando o múltiplo ${multiplo}.`,
      )
    }
  }

  // seletor geral: define apenas a tabela padrão para itens NOVOS;
  // os itens já presentes mantêm a tabela escolhida em cada linha
  const trocarTabela = (nova: string) => setTabela(nova)

  // seletor da linha: cada item pode usar sua própria tabela
  const trocarTabelaItem = (codigo: string, nova: string) =>
    setItens((atuais) =>
      atuais.map((item) => {
        if (item.codigo !== codigo) return item
        const produto = listaProdutos.find((valor) => valor.codigo === codigo)
        if (!produto) return item
        const precoTabela = produto.precos[nova] ?? 0
        // ao trocar a tabela, a negociação zera: a faixa da nova tabela pode ter outro teto
        const precoNegociado = bonificacao ? 0 : precoTabela
        return {
          ...item,
          tabela: nova,
          precoTabela,
          precoNegociado,
          descontoItem: bonificacao ? 100 : 0,
          total: Math.round(precoNegociado * item.quantidade * 100) / 100,
        }
      }),
    )

  const subtotal = itens.reduce((soma, item) => soma + item.total, 0)
  // acréscimo financeiro da condição escolhida: % sobre o total APÓS descontos
  // (fixo = uma vez; mensal = meses = teto(prazoDias/30), boleto 90d = 3 meses).
  // O custo financeiro entra POR CIMA do preço já descontado e fica EMBUTIDO no
  // unitário de cada item (precoUnitarioFinal) — não existe mais linha
  // "Acréscimo financeiro" no resumo/PDF. Condição sem acréscimo (0/ausente):
  // percentual 0, precoUnitarioFinal = precoNegociado e total igual ao anterior.
  const condicaoSelecionada = banco.condicoes.find((item) => item.id === condicaoId)
  const baseAposDescontos = Math.max(0, subtotal - (bonificacao ? 0 : descontoGeral))
  const acrescimoFinanceiro = bonificacao
    ? undefined
    : calcularAcrescimo(condicaoSelecionada, baseAposDescontos)
  const valorAcrescimoFinanceiro =
    acrescimoFinanceiro && acrescimoFinanceiro.percentual > 0 ? acrescimoFinanceiro.valor : 0
  const fatorAcrescimo =
    baseAposDescontos > 0 ? 1 + valorAcrescimoFinanceiro / baseAposDescontos : 1
  const total = Math.max(0, subtotal - descontoGeral + acrescimoGeral + valorAcrescimoFinanceiro)
  // unitário carregado por item: negociação → × fator (mesma regra do total).
  // Em linhas bonificadas/descontadas a 100% o item não paga financeiro.
  const unitarioCarregado = (item: ItemDocumento): number =>
    item.precoNegociado <= 0 ? 0 : Math.round(item.precoNegociado * fatorAcrescimo * 100) / 100
  const totalCarregado = (item: ItemDocumento): number =>
    Math.round(unitarioCarregado(item) * item.quantidade * 100) / 100
  const abaixoPiso = itens.filter(
    (item) =>
      item.precoNegociado <
      item.precoTabela * (1 - dados.configuracaoComercial.pisoNegociacaoPercentual / 100),
  )
  const valorBonificado = bonificacao
    ? itens.reduce((soma, item) => soma + item.precoTabela * item.quantidade, 0)
    : 0
  // visão do gestor: comissão por linha do rascunho atual — base da margem bruta (somente admin)
  const comissaoRascunho = useMemo(() => {
    if (!admin || !emEdicao) return undefined
    try {
      return comissaoDoDocumento(
        { ...emEdicao, itens },
        banco.produtos,
        banco.vendedores,
        banco.politicas,
        banco.tabelas,
        banco.gruposFilhos,
      )
    } catch {
      // cálculo defensivo: falha aqui nunca pode derrubar a tela inteira
      return undefined
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin, emEdicao, itens])

  const salvar = async () => {
    setErro('')
    setMensagem('')
    // TODAS as validações e a gravação vivem no MESMO try/catch: uma exceção em
    // qualquer caminho (criar, edição do gestor, reenvio do vendedor — pedido ou
    // orçamento) vira mensagem amigável no formulário, nunca tela de erro.
    try {
      if (editando && (!emEdicao || !editavel))
        throw new Error(
          'Este documento não pode mais ser editado (não é orçamento aberto ou já virou pedido).',
        )
      if (!clienteId) throw new Error('Selecione um cliente da sua carteira.')
      if (!itens.length) throw new Error('Adicione ao menos um produto ao documento.')
      if (!condicaoId) throw new Error('Selecione a condição de pagamento.')
      if ((abaixoPiso.length > 0 || bonificacao) && justificativa.trim().length < 10)
        throw new Error(
          bonificacao
            ? 'A justificativa da bonificação é obrigatória e deve ser detalhada.'
            : 'O preço está abaixo do piso. Informe uma justificativa com pelo menos 10 caracteres.',
        )
      if (bonificacao && valorBonificado > dados.configuracaoComercial.limiteBonificacao)
        throw new Error(
          `O valor bonificado ${moeda(valorBonificado)} ultrapassa o limite de ${moeda(dados.configuracaoComercial.limiteBonificacao)}.`,
        )
      if (!bonificacao) {
        // validação do teto: nunca lança — devolve a lista de violações com
        // mensagem pronta (item, desconto, teto e tabela); salvar só segue sem violações
        const violacoes = violacoesTetoDesconto(itens, banco.tabelas, tabelaPadraoId)
        if (violacoes.length)
          throw new Error(
            violacoes.map((v) => v.mensagem).join(' ') +
              ' Ajuste o preço negociado ou escolha uma faixa com teto maior.',
          )
      }
      setSalvando(true)
      // campos compartilhados entre criação e edição (mesmas validações: piso,
      // teto por faixa da tabela da linha, múltiplo de venda)
      const campos = {
        clienteId,
        vendedorId: emEdicao?.vendedorId ?? dados.vendedor!.id,
        tabelaPreco: tabelaPadraoId,
        condicaoPagamentoId: condicaoId,
        // snapshot POR ITEM: unitário já carregado com o financeiro
        // (precoUnitarioFinal) + o líquido (precoNegociado) — a nota do PDF e a
        // reabertura do pedido usam o valor da emissão, não o de hoje
        itens: bonificacao
          ? itens
          : itens.map((item) => ({
              ...item,
              precoUnitarioFinal: unitarioCarregado(item),
            })),
        subtotal,
        descontoGeral: bonificacao ? 0 : descontoGeral,
        acrescimoGeral: bonificacao ? 0 : acrescimoGeral,
        // snapshot do acréscimo financeiro (grava no documento; condição sem
        // acréscimo grava undefined e o total não muda)
        acrescimoFinanceiro:
          acrescimoFinanceiro && acrescimoFinanceiro.percentual > 0
            ? acrescimoFinanceiro
            : undefined,
        total: bonificacao ? 0 : total,
        observacoes,
        justificativa: justificativa || undefined,
      }
      if (editando) {
        // grava no MESMO registro: número, data de emissão e histórico preservados
        // gestor edita antes de aprovar: status NÃO muda (segue aguardando_aprovacao);
        // vendedor reenvia documento devolvido (pedido ou orçamento): volta para a fila
        const reenvio = !admin && emEdicao!.status === 'devolvido'
        const statusFinal = admin || !reenvio ? emEdicao!.status : 'aguardando_aprovacao'
        // relato item a item do que o gestor alterou (antes → depois), gravado
        // junto com o status no MESMO payload do PocketBase: alimenta o banner
        // do vendedor quando o documento é devolvido/aprovado
        const alteracoes =
          admin && emEdicao
            ? [
                ...diferencasItens(emEdicao.itens ?? [], itens),
                ...diferencasDocumento(
                  {
                    descontoGeral: emEdicao.descontoGeral,
                    acrescimoGeral: emEdicao.acrescimoGeral,
                    condicaoPagamentoId: emEdicao.condicaoPagamentoId,
                  },
                  {
                    descontoGeral,
                    acrescimoGeral,
                    condicaoPagamentoId: condicaoId,
                  },
                ),
              ]
            : undefined
        await (admin ? solar : dados).editarDocumento(documentoId!, {
          ...campos,
          status: statusFinal,
          // NO PAYLOAD do mesmo update: sem isto, o relato do gestor não
          // sobrevive ao recarregar (era visível só no estado local)
          ...(alteracoes !== undefined ? { alteracoesGestor: alteracoes } : {}),
        })
        const nomeTipo = emEdicao!.tipo === 'pedido' ? 'Pedido' : 'Orçamento'
        navigate(`${admin ? '/admin' : '/vendedor'}/documentos/${documentoId}`, {
          state: {
            sucesso: admin
              ? `${nomeTipo} ${emEdicao!.numero} atualizado com sucesso. O documento continua aguardando sua aprovação.`
              : reenvio
                ? `${nomeTipo} ${emEdicao!.numero} reenviado para aprovação.`
                : `${emEdicao!.numero} atualizado com sucesso.`,
          },
        })
        return
      }
      const documento = await dados.criarDocumento({
        ...campos,
        tipo,
        // aprovação obrigatória: orçamento nasce direto na fila do gestor
        status: bonificacao ? 'rascunho' : 'aguardando_aprovacao',
        origemBonificacao: bonificacao ? 'Bonificação comercial' : undefined,
      })
      navigate(`/vendedor/documentos/${documento.id}`, {
        state: {
          sucesso: bonificacao
            ? `${documento.numero} criado. O log de notificação foi registrado e o e-mail do gestor foi preparado.`
            : `${documento.numero} criado e enviado para a aprovação do gestor.`,
        },
      })
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível emitir o documento.')
      setSalvando(false)
    }
  }

  // documento ainda não carregado (base carregando) ou inexistente: nunca ler
  // campos de emEdicao indefinido
  if (editando && !emEdicao)
    return (
      <div className="surface mx-auto max-w-xl p-10 text-center">
        <h1 className="text-xl font-bold text-brand">
          {solar.carregando ? 'Carregando documento…' : 'Documento não encontrado'}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {solar.carregando
            ? 'Aguarde um instante enquanto o documento é carregado.'
            : admin
              ? 'Este documento não está disponível para edição pelo gestor.'
              : 'Este documento não está na sua carteira ou não existe mais.'}
        </p>
        {!solar.carregando && (
          <Link
            to={`${admin ? '/admin' : '/vendedor'}/documentos`}
            className="btn-accent mt-5 inline-flex rounded-lg px-4 py-2"
          >
            Voltar aos documentos
          </Link>
        )}
      </div>
    )

  if (editando && !editavel)
    return (
      <div className="surface mx-auto max-w-xl p-10 text-center">
        <h1 className="text-xl font-bold text-brand">Edição indisponível</h1>
        <p className="mt-2 text-sm text-slate-500">
          {admin
            ? 'Somente documentos aguardando aprovação podem ser editados pelo gestor.'
            : 'Somente orçamentos abertos (ainda não convertidos em pedido) podem ser editados.'}
        </p>
        <Link
          to={`${admin ? '/admin' : '/vendedor'}/documentos/${documentoId}`}
          className="btn-accent mt-5 inline-flex rounded-lg px-4 py-2"
        >
          Voltar ao documento
        </Link>
      </div>
    )

  return (
    <div className="mx-auto max-w-[1400px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-accent">
            {admin ? 'Edição pelo gestor' : editando ? 'Edição de orçamento' : 'Emissão comercial'}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-brand sm:text-3xl">
            {admin
              ? `Ajustar ${emEdicao!.tipo === 'orcamento' ? 'orçamento' : 'pedido'} ${emEdicao!.numero}`
              : editando
                ? emEdicao!.tipo === 'pedido'
                  ? `Editar pedido ${emEdicao!.numero}`
                  : `Editar orçamento ${emEdicao!.numero}`
                : bonificacao
                  ? 'Nova bonificação'
                  : 'Novo orçamento'}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {admin
              ? 'Altere valores, quantidades e condições antes de aprovar. O vendedor recebe o detalhe do que mudou junto com a decisão.'
              : editando
                ? 'Altere itens, tabelas, descontos e condições — o número e a data de emissão são preservados.'
                : bonificacao
                  ? `Limite por documento: ${moeda(dados.configuracaoComercial.limiteBonificacao)}.`
                  : 'Monte o documento com preços, negociação e condição de pagamento.'}
          </p>
        </div>
      </div>
      {(erro || mensagem) && (
        <div
          role={erro ? 'alert' : 'status'}
          className={`mt-5 rounded-lg border px-4 py-3 text-sm ${erro ? 'border-red-200 bg-red-50 text-red-700' : 'border-blue-200 bg-blue-50 text-blue-700'}`}
        >
          {erro || mensagem}
        </div>
      )}
      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="surface p-5">
            <h2 className="font-bold text-brand">1. Cliente e condições</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <label className="text-sm font-semibold">
                Cliente da carteira
                <select
                  value={clienteId}
                  onChange={(e) => setClienteId(e.target.value)}
                  className="mt-2 h-11 w-full rounded-lg border bg-white px-3 font-normal"
                >
                  <option value="">Selecione...</option>
                  {listaClientes.map((cliente) => (
                    <option key={cliente.codigo} value={cliente.codigo}>
                      {cliente.codigo} — {cliente.fantasia}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Tabela padrão dos itens
                <select
                  value={tabela}
                  onChange={(e) => trocarTabela(e.target.value)}
                  className="mt-2 h-11 w-full rounded-lg border bg-white px-3 font-normal"
                >
                  {banco.tabelas.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Condição de pagamento
                <select
                  value={condicaoId}
                  onChange={(e) => setCondicaoId(e.target.value)}
                  className="mt-2 h-11 w-full rounded-lg border bg-white px-3 font-normal"
                >
                  <option value="">Selecione...</option>
                  {banco.condicoes
                    .filter((c) => c.ativo)
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.nome}
                      </option>
                    ))}
                </select>
                {condicaoSelecionada && rotuloAcrescimo(condicaoSelecionada) && (
                  <span className="mt-1 block text-xs font-normal text-amber-700">
                    Acréscimo financeiro: {rotuloAcrescimo(condicaoSelecionada)}
                  </span>
                )}
              </label>
            </div>
          </section>
          <section className="surface p-5">
            <h2 className="font-bold text-brand">2. Produtos</h2>
            <div className="relative mt-4">
              <Search className="absolute left-3 top-3 h-5 w-5 text-slate-400" />
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Busque por código ou descrição para adicionar"
                className="h-11 w-full rounded-lg border pl-10 pr-3"
              />
              {sugestoes.length > 0 && (
                <div className="absolute inset-x-0 top-12 z-20 overflow-hidden rounded-lg border bg-white shadow-xl">
                  {sugestoes.map((produto) => (
                    <button
                      key={produto.codigo}
                      onClick={() => adicionar(produto.codigo)}
                      className="flex w-full items-center gap-3 border-b px-4 py-3 text-left hover:bg-slate-50"
                    >
                      <ImagemProdutoFila
                        src={urlImagemProduto(produto, true)}
                        alt=""
                        className="h-10 w-10 flex-none rounded border"
                      />
                      <span className="min-w-0 flex-1">
                        <strong className="block text-xs text-brand">{produto.codigo}</strong>
                        <span className="block truncate text-sm">{produto.descricao}</span>
                      </span>
                      <span className="font-bold tabular text-brand">
                        {moeda(produto.precos[tabelaPadraoId] ?? 0)}
                      </span>
                      <PackagePlus className="h-4 w-4 text-accent" />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-3">Produto</th>
                    <th className="px-3 py-3">Tabela</th>
                    <th className="px-3 py-3">Quantidade</th>
                    <th className="px-3 py-3 text-right">Preço tabela</th>
                    {!bonificacao && <th className="px-3 py-3 text-right">Negociação %</th>}
                    <th className="px-3 py-3 text-right">
                      Preço {bonificacao ? 'bonificado' : 'negociado'}
                    </th>
                    <th className="px-3 py-3 text-right">Total</th>
                    {admin && (
                      <>
                        <th className="px-3 py-3 text-right">Custo un.</th>
                        <th className="px-3 py-3 text-right">Margem bruta</th>
                      </>
                    )}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {itens.map((item) => {
                    // produto pode ter saído da lista (inativado/excluído): renderizar sem crashar
                    const produto = listaProdutos.find((valor) => valor.codigo === item.codigo)
                    const multiplo = produto?.multiploVenda ?? 1
                    const critico =
                      item.precoNegociado <
                      item.precoTabela *
                        (1 - dados.configuracaoComercial.pisoNegociacaoPercentual / 100)
                    // dados exclusivos do gestor: custo unitário e margem bruta da linha
                    const custoUnit = admin
                      ? (banco.produtos.find((p) => p.codigo === item.codigo)?.custo ?? 0)
                      : 0
                    const comissaoLinha = admin
                      ? (comissaoRascunho?.linhas.find((l) => l.codigo === item.codigo)?.valor ?? 0)
                      : 0
                    const margemBruta =
                      admin && item.total > 0
                        ? ((item.total - custoUnit * item.quantidade - comissaoLinha) /
                            item.total) *
                          100
                        : 0
                    return (
                      <tr
                        key={item.codigo}
                        className={`border-t ${critico && !bonificacao ? 'bg-red-50' : ''}`}
                      >
                        <td className="px-3 py-3">
                          <strong className="text-xs text-brand">{item.codigo}</strong>
                          <p className="max-w-xs text-xs">{item.descricao}</p>
                          {produto && (
                            <span className="text-[10px] text-slate-400">
                              Múltiplo {produto.multiploVenda}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <select
                            aria-label={`Tabela de preço do item ${item.codigo}`}
                            value={item.tabela ?? tabela}
                            onChange={(e) => trocarTabelaItem(item.codigo, e.target.value)}
                            className="h-10 w-28 rounded-lg border bg-white px-2"
                          >
                            {banco.tabelas.map((opcao) => (
                              <option key={opcao.id} value={opcao.id}>
                                {opcao.nome}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-3">
                          <input
                            type="number"
                            min={multiplo}
                            step={multiplo}
                            value={item.quantidade}
                            onChange={(e) =>
                              atualizarItem(item.codigo, {
                                quantidade: Math.max(0, Number(e.target.value)),
                              })
                            }
                            onBlur={() => validarQuantidade(item.codigo)}
                            className="h-10 w-24 rounded-lg border px-2 text-right"
                          />
                        </td>
                        <td className="px-3 py-3 text-right font-semibold tabular">
                          {moeda(item.precoTabela)}
                        </td>
                        {!bonificacao && (
                          <td className="px-3 py-3 text-right">
                            <input
                              type="number"
                              min="-100"
                              max="100"
                              step="0.1"
                              value={item.descontoItem.toFixed(2)}
                              onChange={(e) => {
                                const perc = Number(e.target.value)
                                atualizarItem(item.codigo, {
                                  precoNegociado: Math.max(0, item.precoTabela * (1 - perc / 100)),
                                })
                              }}
                              className="h-10 w-24 rounded-lg border px-2 text-right"
                            />
                          </td>
                        )}
                        <td className="px-3 py-3 text-right">
                          <input
                            disabled={bonificacao}
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.precoNegociado}
                            onChange={(e) =>
                              atualizarItem(item.codigo, {
                                precoNegociado: Math.max(0, Number(e.target.value)),
                              })
                            }
                            className="h-10 w-28 rounded-lg border px-2 text-right disabled:bg-slate-100"
                          />
                          {critico && !bonificacao && (
                            <span className="mt-1 block text-[10px] font-bold text-red-600">
                              Abaixo do piso
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-bold tabular">
                          {/* unitário carregado: negociação + financeiro da condição */}
                          {moeda(totalCarregado(item))}
                          {unitarioCarregado(item) !== item.precoNegociado && (
                            <span className="mt-1 block text-[10px] font-normal text-slate-400">
                              un. {moeda(unitarioCarregado(item))}
                            </span>
                          )}
                        </td>
                        {admin && (
                          <>
                            <td className="px-3 py-3 text-right tabular">{moeda(custoUnit)}</td>
                            <td
                              className={`px-3 py-3 text-right tabular ${margemBruta < 0 ? 'font-bold text-red-600' : ''}`}
                            >
                              {percentual(margemBruta)}
                            </td>
                          </>
                        )}
                        <td className="px-2">
                          <button
                            onClick={() =>
                              setItens((atuais) =>
                                atuais.filter((valor) => valor.codigo !== item.codigo),
                              )
                            }
                            aria-label={`Remover ${item.codigo}`}
                            className="text-red-500"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {!itens.length && (
                <div className="py-10 text-center text-sm text-slate-400">
                  Busque e adicione produtos ao documento.
                </div>
              )}
            </div>
          </section>
          <section className="surface p-5">
            <h2 className="font-bold text-brand">3. Negociação e observações</h2>
            {!bonificacao && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-semibold">
                  Desconto geral (R$)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={descontoGeral}
                    onChange={(e) => setDescontoGeral(Math.max(0, Number(e.target.value)))}
                    className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                  />
                </label>
                <label className="text-sm font-semibold">
                  Acréscimo geral (R$)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={acrescimoGeral}
                    onChange={(e) => setAcrescimoGeral(Math.max(0, Number(e.target.value)))}
                    className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                  />
                </label>
              </div>
            )}
            <label className="mt-4 block text-sm font-semibold">
              Observações
              <textarea
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                rows={3}
                className="mt-2 w-full rounded-lg border p-3 font-normal"
              />
            </label>
            {(bonificacao || abaixoPiso.length > 0) && (
              <label className="mt-4 block text-sm font-semibold text-amber-800">
                Justificativa obrigatória
                <textarea
                  value={justificativa}
                  onChange={(e) => setJustificativa(e.target.value)}
                  rows={3}
                  placeholder={
                    bonificacao
                      ? 'Descreva o motivo e a origem da bonificação'
                      : 'Explique a negociação abaixo do piso'
                  }
                  className="mt-2 w-full rounded-lg border border-amber-300 bg-amber-50 p-3 font-normal"
                />
              </label>
            )}
          </section>
        </div>
        <aside className="h-fit space-y-4 xl:sticky xl:top-20">
          <section className="surface p-5">
            <h2 className="font-bold text-brand">Resumo</h2>
            <div className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Itens</span>
                <strong>{itens.length}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Subtotal</span>
                <strong>{moeda(bonificacao ? valorBonificado : subtotal)}</strong>
              </div>
              {!bonificacao && (
                <>
                  <div className="flex justify-between text-red-600">
                    <span>Desconto geral</span>
                    <strong>- {moeda(descontoGeral)}</strong>
                  </div>
                  <div className="flex justify-between text-green-700">
                    <span>Acréscimo</span>
                    <strong>+ {moeda(acrescimoGeral)}</strong>
                  </div>
                  {valorAcrescimoFinanceiro > 0 && condicaoSelecionada && (
                    <div className="rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">
                      Os preços já incluem acréscimo financeiro de{' '}
                      <strong>
                        {percentualAcrescimo(condicaoSelecionada).toFixed(2).replace('.', ',')}%
                      </strong>{' '}
                      referente à condição: {condicaoSelecionada.nome}
                    </div>
                  )}
                </>
              )}
              <div className="border-t pt-4">
                <div className="flex items-end justify-between">
                  <span className="font-semibold">
                    {bonificacao ? 'Valor concedido' : 'Total final'}
                  </span>
                  <strong className="text-2xl tabular text-brand">
                    {moeda(bonificacao ? valorBonificado : total)}
                  </strong>
                </div>
              </div>
            </div>
            {bonificacao && (
              <div
                className={`mt-4 rounded-lg p-3 text-xs ${valorBonificado > dados.configuracaoComercial.limiteBonificacao ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}
              >
                <div className="flex items-center gap-2">
                  {valorBonificado > dados.configuracaoComercial.limiteBonificacao ? (
                    <AlertTriangle className="h-4 w-4" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}{' '}
                  Limite disponível: {moeda(dados.configuracaoComercial.limiteBonificacao)}
                </div>
              </div>
            )}
            <button
              disabled={salvando}
              onClick={salvar}
              className="btn-accent mt-5 w-full rounded-lg py-3 font-bold disabled:opacity-50"
            >
              {salvando
                ? 'Salvando...'
                : admin
                  ? 'Salvar ajustes'
                  : bonificacao
                    ? 'Emitir bonificação'
                    : 'Salvar orçamento'}
            </button>
            <p className="mt-3 text-center text-[11px] leading-4 text-slate-400">
              {admin
                ? 'Ao salvar, o documento continua aguardando aprovação.'
                : 'A emissão registra a notificação e prepara um e-mail para o gestor.'}
            </p>
          </section>
          {abaixoPiso.length > 0 && !bonificacao && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-800">
              <AlertTriangle className="mb-2 h-5 w-5" />
              <strong>{abaixoPiso.length} item(ns) abaixo do piso.</strong>
              <br />É necessário justificar antes da emissão.
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
