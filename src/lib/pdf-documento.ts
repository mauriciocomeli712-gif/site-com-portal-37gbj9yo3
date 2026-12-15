import { jsPDF } from 'jspdf'
import type {
  Cliente,
  CondicaoPagamento,
  Configuracoes,
  Documento,
  TabelaPreco,
  Vendedor,
} from '@/types'
import { moeda, dataBR } from '@/lib/format'
import { numeroDaTabela, tabelaDoItem } from '@/lib/tabelaItem'
import { rotuloAcrescimoSnapshot } from '@/lib/acrescimo'

const AZUL = [15, 42, 71] as const
const LARANJA = [234, 88, 12] as const
const CINZA = [100, 116, 139] as const
const CLARO = [241, 245, 249] as const
const ZEBRA = [246, 248, 251] as const
const BORDA = [226, 232, 240] as const
const TEXTO = [30, 41, 59] as const

type Rgb = readonly [number, number, number] | readonly number[]

const MARGEM = 14
const ALTURA_RODAPE = 22 // reserva fixa: nada é desenhado abaixo de altura - ALTURA_RODAPE

const desenharTelhado = (doc: jsPDF, x: number, y: number) => {
  // fallback da marca "SOLAR": telhado laranja sobre a letra O em um wordmark azul
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(26)
  doc.setTextColor(...AZUL)
  const texto = 'S'
  doc.text(texto, x, y)
  const larguraS = doc.getTextWidth(texto)
  // casa (quadrado) + telhado (triângulo) no lugar do "O"
  const casa = larguraS * 0.72
  const alturaCasa = 5.4
  const alturaTelhado = 4.6
  const base = y - 9.2
  doc.setFillColor(...AZUL)
  doc.rect(x + larguraS + 1.2, base - alturaCasa, casa, alturaCasa, 'F')
  doc.setFillColor(...LARANJA)
  doc.triangle(
    x + larguraS + 1.2 - 1.6,
    base - alturaCasa,
    x + larguraS + 1.2 + casa + 1.6,
    base - alturaCasa,
    x + larguraS + 1.2 + casa / 2,
    base - alturaCasa - alturaTelhado,
    'F',
  )
  // resto do wordmark
  doc.setTextColor(...AZUL)
  doc.text('LAR', x + larguraS * 2 + casa + 3.4, y)
}

/**
 * Desenha a logo real (campo file logoArquivo de configuracoesSite) preservando a
 * proporção natural da imagem — nunca cortada. Cabe dentro da caixa máxima do
 * cartão branco do cabeçalho (42×15 mm). O chamador desenha o cartão branco sob
 * a logo: wordmark escuro nunca fica sobre o azul do cabeçalho.
 */
const desenharLogo = async (doc: jsPDF, url: string, x: number, yBase: number) => {
  const MAX_LARG = 42
  const MAX_ALT = 15
  try {
    const resposta = await fetch(url, { mode: 'cors' })
    if (!resposta.ok) throw new Error(`logo ${resposta.status}`)
    const blob = await resposta.blob()
    if (blob.type === 'image/svg+xml') throw new Error('svg sem proporção confiável no canvas')
    const formato = blob.type === 'image/png' ? 'PNG' : 'JPEG'
    const dados = await new Promise<string>((resolve, reject) => {
      const leitor = new FileReader()
      leitor.onload = () => resolve(String(leitor.result))
      leitor.onerror = () => reject(new Error('falha ao ler a logo'))
      leitor.readAsDataURL(blob)
    })
    const dimensoes = await new Promise<{ w: number; h: number }>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 })
      img.onerror = () => reject(new Error('falha ao medir a logo'))
      img.src = dados
    })
    // ajuste "contain": usa a imagem inteira, sem cortar nada
    const escala = Math.min(MAX_LARG / dimensoes.w, MAX_ALT / dimensoes.h)
    const largura = dimensoes.w * escala
    const altura = dimensoes.h * escala
    doc.addImage(dados, formato, x, yBase - altura, largura, altura)
    return
  } catch {
    desenharTelhado(doc, x + 3, yBase - 5)
  }
}

const rodapeInstitucional = (doc: jsPDF, config: Configuracoes) => {
  const altura = doc.internal.pageSize.getHeight()
  const largura = doc.internal.pageSize.getWidth()
  doc.setDrawColor(...LARANJA)
  doc.setLineWidth(0.8)
  doc.line(MARGEM, altura - ALTURA_RODAPE + 4, largura - MARGEM, altura - ALTURA_RODAPE + 4)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(...CINZA)
  doc.text(
    `${config.nomeFantasia} · ${config.telefones} · ${config.emailGestor}`,
    MARGEM,
    altura - ALTURA_RODAPE + 9,
  )
  doc.text(
    `${config.endereco}, ${config.numero} — ${config.cidade}/${config.uf} · CEP ${config.cep}`,
    MARGEM,
    altura - ALTURA_RODAPE + 13,
  )
}

const rodapePaginacao = (doc: jsPDF, totalPaginas: number) => {
  // desenhada por último, quando o total de páginas já é conhecido
  const altura = doc.internal.pageSize.getHeight()
  const largura = doc.internal.pageSize.getWidth()
  const atual = doc.getCurrentPageInfo().pageNumber
  if (totalPaginas <= 1) return
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  doc.setTextColor(...CINZA)
  doc.text(`Página ${atual} de ${totalPaginas}`, largura - MARGEM, altura - 7, { align: 'right' })
}

/** Rodapé completo de uma página já fechada (institucional + numeração, quando houver). */
const fecharPagina = (doc: jsPDF, config: Configuracoes, totalPaginas: number) => {
  rodapeInstitucional(doc, config)
  rodapePaginacao(doc, totalPaginas)
}

interface Coluna {
  rotulo: string
  x: number
  alinhar: 'left' | 'right'
}

const colunasDe = (larguraUtil: number): Coluna[] => {
  const direita = MARGEM + larguraUtil - 2
  return [
    { rotulo: 'CÓDIGO', x: MARGEM + 2, alinhar: 'left' },
    { rotulo: 'DESCRIÇÃO', x: MARGEM + 20, alinhar: 'left' },
    { rotulo: 'QTD', x: direita - 46, alinhar: 'right' },
    { rotulo: 'PREÇO UNIT.', x: direita - 24, alinhar: 'right' },
    { rotulo: 'SUBTOTAL', x: direita, alinhar: 'right' },
  ]
}

const cabecalhoTabela = (doc: jsPDF, y: number, larguraUtil: number) => {
  doc.setFillColor(...AZUL)
  doc.rect(MARGEM, y, larguraUtil, 8, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  colunasDe(larguraUtil).forEach((coluna) =>
    doc.text(coluna.rotulo, coluna.x, y + 5.3, { align: coluna.alinhar }),
  )
  return y + 8
}

const limiteY = (doc: jsPDF) => doc.internal.pageSize.getHeight() - ALTURA_RODAPE

type LinhaTotal = [string, string, boolean]

const BLOCO_TOTAIS_LARGURA = 78
const ROTULO_RECUO = 4

/**
 * Linhas do bloco de totais. O acréscimo financeiro tem linha(s) própria(s)
 * antes do TOTAL FINAL (rótulo longo quebrado em várias linhas pelo desenho).
 * Sem acréscimo, nenhuma linha nova é gerada (layout como sempre foi).
 */
const linhasDeTotais = (documento: Documento): LinhaTotal[] => [
  ...(documento.subtotal ? ([['Subtotal', moeda(documento.subtotal), false]] as LinhaTotal[]) : []),
  ...(documento.descontoGeral
    ? ([['Desconto', `- ${moeda(documento.descontoGeral)}`, false]] as LinhaTotal[])
    : []),
  ...(documento.acrescimoGeral
    ? ([['Acréscimo', moeda(documento.acrescimoGeral), false]] as LinhaTotal[])
    : []),
  ...(documento.acrescimoFinanceiro && documento.acrescimoFinanceiro.percentual > 0
    ? ([
        [
          `Acréscimo financeiro (${rotuloAcrescimoSnapshot(documento.acrescimoFinanceiro)})`,
          moeda(documento.acrescimoFinanceiro.valor),
          false,
        ],
      ] as LinhaTotal[])
    : []),
  ['TOTAL FINAL', moeda(documento.total), true],
]

export const gerarPdfDocumento = async (
  documento: Documento,
  cliente: Cliente | undefined,
  config: Configuracoes,
  condicao?: CondicaoPagamento,
  vendedor?: Vendedor,
  tabelas: TabelaPreco[] = [],
) => {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const largura = doc.internal.pageSize.getWidth()
  const larguraUtil = largura - MARGEM * 2

  // ---------- cabeçalho ----------
  doc.setFillColor(...AZUL)
  doc.rect(0, 0, largura, 34, 'F')
  doc.setFillColor(...LARANJA)
  doc.rect(0, 34, largura, 1.6, 'F')

  // cartão branco para a logo: wordmark escuro nunca fica sobre o azul do cabeçalho
  doc.setFillColor(255, 255, 255)
  doc.roundedRect(MARGEM, 4.5, 46, 25, 2, 2, 'F')
  await desenharLogo(doc, config.logo, MARGEM + 2, 25.5)
  doc.setFontSize(7.5)
  doc.setTextColor(...CINZA)
  doc.setFont('helvetica', 'bold')
  doc.text('ATACADO DA CONSTRUÇÃO', MARGEM, 39.5)

  doc.setFontSize(16)
  doc.setTextColor(255, 255, 255)
  const titulo =
    documento.tipo === 'orcamento'
      ? 'ORÇAMENTO'
      : documento.tipo === 'pedido'
        ? 'PEDIDO'
        : 'BONIFICAÇÃO'
  doc.text(titulo, largura - MARGEM, 19, { align: 'right' })
  doc.setFontSize(9.5)
  doc.setTextColor(226, 232, 240)
  doc.setFont('helvetica', 'normal')
  doc.text(`Nº ${documento.numero}`, largura - MARGEM, 25.5, { align: 'right' })
  doc.text(`Emissão: ${dataBR(documento.dataCriacao)}`, largura - MARGEM, 30.5, {
    align: 'right',
  })

  // ---------- caixas cliente / vendedor ----------
  let y = 46
  const alturaCaixa = 40
  const meiaCaixa = larguraUtil / 2 - 2
  const caixa = (x: number, titulo: string) => {
    doc.setFillColor(...CLARO)
    doc.roundedRect(x, y, meiaCaixa, alturaCaixa, 1.5, 1.5, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...AZUL)
    doc.text(titulo, x + 4, y + 6)
    doc.setDrawColor(...LARANJA)
    doc.setLineWidth(0.6)
    doc.line(x + 4, y + 8, x + 4 + 14, y + 8)
    return y + 13
  }
  const par = (rotulo: string, valor: string, x: number, yAtual: number) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.8)
    doc.setTextColor(...CINZA)
    doc.text(rotulo.toUpperCase(), x, yAtual)
    doc.setFontSize(8.5)
    doc.setTextColor(...TEXTO)
    doc.text(valor || '—', x, yAtual + 3.8)
    return yAtual + 8.8
  }

  let yc = caixa(MARGEM, 'DADOS DO CLIENTE')
  yc = par('Cliente', cliente?.fantasia ?? documento.clienteId, MARGEM + 4, yc)
  yc = par('CNPJ/CPF', cliente?.cnpjCpf ?? '—', MARGEM + 4, yc)
  yc = par(
    'Endereço',
    [cliente?.endereco, cliente?.numero, cliente?.cidade, cliente?.uf].filter(Boolean).join(', ') ||
      '—',
    MARGEM + 4,
    yc,
  )
  yc = par('Contato', cliente?.nomeComprador ?? '—', MARGEM + 4, yc)

  const xDir = MARGEM + larguraUtil / 2 + 2
  let yv = caixa(xDir, 'DADOS DA SOLAR')
  yv = par('Razão social', config.razaoSocial, xDir + 4, yv)
  yv = par('CNPJ', config.cnpj, xDir + 4, yv)
  yv = par('Telefones', config.telefones, xDir + 4, yv)
  yv = par('E-mail do gestor', config.emailGestor, xDir + 4, yv)

  // ---------- faixa de metadados ----------
  y += alturaCaixa + 5
  const yMeta = y
  const alturaMeta = 9
  doc.setFillColor(...CLARO)
  doc.roundedRect(MARGEM, yMeta, larguraUtil, alturaMeta, 1.5, 1.5, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(...AZUL)
  doc.text(`Emissão: ${dataBR(documento.dataCriacao)}`, MARGEM + 4, yMeta + 5.8)
  // o documento guarda só o ID do vendedor: o nome vem do registro resolvido pelo chamador
  doc.text(`Vendedor: ${vendedor?.nome || '—'}`, MARGEM + 62, yMeta + 5.8)
  doc.text(`Status: ${documento.status}`, MARGEM + larguraUtil - 4, yMeta + 5.8, { align: 'right' })

  // ---------- tabela de itens ----------
  y = yMeta + alturaMeta + 8
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(...AZUL)
  doc.text('ITENS', MARGEM, y)
  y += 4

  const colunas = colunasDe(larguraUtil)
  const larguraDesc = larguraUtil - 98
  y = cabecalhoTabela(doc, y, larguraUtil)

  doc.setFont('helvetica', 'normal')
  const desenharLinha = (indice: number, item: (typeof documento.itens)[number]) => {
    const alturaLinha = 7.5
    if (indice % 2 === 1) {
      doc.setFillColor(...ZEBRA)
      doc.rect(MARGEM, y, larguraUtil, alturaLinha, 'F')
    }
    // bordas sutis entre as linhas
    doc.setDrawColor(...BORDA)
    doc.setLineWidth(0.2)
    doc.line(MARGEM, y + alturaLinha, MARGEM + larguraUtil, y + alturaLinha)
    doc.setFontSize(8)
    doc.setTextColor(...TEXTO)
    doc.text(item.codigo, MARGEM + 2, y + 5)
    doc.text(doc.splitTextToSize(item.descricao, larguraDesc - 9)[0] ?? '', MARGEM + 20, y + 5)
    // número da tabela usada neste item (só o número — o nome vai no bloco de metadados)
    doc.setFontSize(6.5)
    doc.setTextColor(...CINZA)
    const numeroTabelaItem = numeroDaTabela(tabelas, tabelaDoItem(item, documento.tabelaPreco))
    doc.text(numeroTabelaItem, MARGEM + 20 + larguraDesc, y + 5, {
      align: 'right',
    })
    doc.setFontSize(8)
    doc.setTextColor(...TEXTO)
    doc.text(String(item.quantidade), colunas[2].x, y + 5, { align: 'right' })
    doc.text(moeda(item.precoNegociado), colunas[3].x, y + 5, { align: 'right' })
    doc.text(
      moeda(Math.round(item.precoNegociado * item.quantidade * 100) / 100),
      colunas[4].x,
      y + 5,
      {
        align: 'right',
      },
    )
    return y + alturaLinha
  }

  documento.itens.forEach((item, indice) => {
    if (y + 7.5 > limiteY(doc)) {
      doc.addPage()
      y = 20
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9)
      doc.setTextColor(...AZUL)
      doc.text(`${titulo} — ${documento.numero} (continuação)`, MARGEM, y)
      y += 4
      y = cabecalhoTabela(doc, y, larguraUtil)
      doc.setFont('helvetica', 'normal')
    }
    y = desenharLinha(indice, item)
  })

  // ---------- totais ----------
  y += 5
  const alturaBloco = 9
  const linhasTotais = linhasDeTotais(documento)
  // altura real do bloco: rótulo longo do acréscimo financeiro pode quebrar em
  // mais de uma linha (splitTextToSize na largura REAL da 1ª linha do bloco)
  const alturaBlocoTotais =
    linhasTotais.reduce((soma, [rotulo, , destaque]) => {
      if (destaque) return soma + alturaBloco
      const quebras = (
        doc.splitTextToSize(rotulo, BLOCO_TOTAIS_LARGURA - ROTULO_RECUO - 34) as string[]
      ).length
      return soma + (quebras > 1 ? 6.5 * quebras : 6.5)
    }, 0) + 2
  if (y + alturaBlocoTotais > limiteY(doc)) {
    doc.addPage()
    y = 20
  }
  for (const [rotulo, valor, destaque] of linhasTotais) {
    if (destaque) {
      doc.setFillColor(...LARANJA)
      doc.roundedRect(
        largura - MARGEM - BLOCO_TOTAIS_LARGURA,
        y,
        BLOCO_TOTAIS_LARGURA,
        alturaBloco,
        1.5,
        1.5,
        'F',
      )
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10.5)
      doc.setTextColor(255, 255, 255)
      // TOTAL FINAL: reduz a fonte até rótulo + valor caberem lado a lado no
      // bloco (mínimo 7.5pt) — nunca sobrepõem dentro do retângulo laranja
      let tamanhoTotal = 10.5
      while (tamanhoTotal > 7.5) {
        doc.setFontSize(tamanhoTotal)
        const larguraRotulo = doc.getTextWidth(rotulo)
        const larguraValor = doc.getTextWidth(valor)
        if (larguraRotulo + larguraValor <= BLOCO_TOTAIS_LARGURA - ROTULO_RECUO * 2) break
        tamanhoTotal -= 0.5
      }
      doc.setFontSize(tamanhoTotal)
      doc.text(rotulo, largura - MARGEM - BLOCO_TOTAIS_LARGURA + ROTULO_RECUO, y + 6)
      doc.text(valor, largura - MARGEM - ROTULO_RECUO, y + 6, { align: 'right' })
    } else {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8.5)
      doc.setTextColor(...AZUL)
      // rótulo longo (ex.: "Acréscimo financeiro (2,09% ao mês (3 meses) = 6,27%)"):
      // quebra em várias linhas na largura real — 1ª linha com reserva de 34mm
      // para o valor, linhas de continuação com 70mm — e o valor fica na 1ª
      const partes = doc.splitTextToSize(
        rotulo,
        BLOCO_TOTAIS_LARGURA - ROTULO_RECUO - 34,
      ) as string[]
      const linhasRotulo =
        partes.length > 1
          ? ([partes[0], ...doc.splitTextToSize(partes.slice(1).join(' '), 70)] as string[])
          : partes
      doc.text(
        linhasRotulo[0] ?? '',
        largura - MARGEM - BLOCO_TOTAIS_LARGURA + ROTULO_RECUO,
        y + 4.5,
      )
      linhasRotulo.slice(1).forEach((parte, i) => {
        doc.text(
          parte,
          largura - MARGEM - BLOCO_TOTAIS_LARGURA + ROTULO_RECUO,
          y + 4.5 + (i + 1) * 3.6,
        )
      })
      doc.text(valor, largura - MARGEM - ROTULO_RECUO, y + 4.5, { align: 'right' })
      y += (linhasRotulo.length - 1) * 3.6
    }
    y += destaque ? alturaBloco + 2 : 6.5
  }

  // ---------- condição de pagamento / validade / observações ----------
  y += 4
  const xEsq = MARGEM
  const desenharBloco = (titulo: string, linhasTexto: string[]) => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...AZUL)
    doc.text(titulo, xEsq, y)
    y += 4
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.8)
    doc.setTextColor(...TEXTO)
    doc.text(linhasTexto, xEsq, y)
    y += linhasTexto.length * 3.6 + 4
  }
  // o documento guarda só o ID da condição: o nome vem do registro resolvido pelo chamador
  if (documento.condicaoPagamentoId) desenharBloco('CONDIÇÃO DE PAGAMENTO', [condicao?.nome || '—'])
  if (documento.tipo === 'orcamento')
    desenharBloco('VALIDADE', ['Preços válidos por 7 dias a partir da data de emissão.'])
  if (documento.observacoes) {
    const obs = doc.splitTextToSize(documento.observacoes, larguraUtil) as string[]
    desenharBloco('OBSERVAÇÕES', obs.slice(0, 4))
  }

  // ---------- rodapés ----------
  const totalPaginas = doc.getNumberOfPages()
  for (let pagina = 1; pagina <= totalPaginas; pagina++) {
    doc.setPage(pagina)
    fecharPagina(doc, config, totalPaginas)
  }
  return doc
}

export const baixarPdfDocumento = async (
  documento: Documento,
  cliente: Cliente | undefined,
  config: Configuracoes,
  condicao?: CondicaoPagamento,
  vendedor?: Vendedor,
  tabelas: TabelaPreco[] = [],
) => {
  const doc = await gerarPdfDocumento(documento, cliente, config, condicao, vendedor, tabelas)
  doc.save(`${documento.numero}.pdf`)
}
