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

/**
 * Monta as linhas do bloco de totais. `rotuloFinanceiro` já vem quebrado em
 * várias linhas de texto (quando o acréscimo existe): a primeira leva o valor,
 * as seguintes continuam o rótulo — cada uma com seu próprio y, sem colisão.
 * Sem acréscimo financeiro, nenhuma linha extra é gerada (layout como antes).
 * v0.0.114: a quebra usa a LARGURA REAL disponível para o rótulo dentro do
 * bloco (78 mm menos recuo de 4 mm à esquerda e 34 mm reservados ao valor),
 * não uma constante solta de 80 mm — que era maior que o próprio bloco e
 * desenhava a primeira linha por cima do valor.
 */
const BLOCO_TOTAIS_LARGURA = 78
const ROTULO_RECUO = 4
const VALOR_RESERVA_1A_LINHA = 34 // espaço do valor "+ R$ …" na linha do rótulo

/**
 * Monta as linhas do bloco de totais. `rotuloFinanceiro` já vem quebrado em
 * várias linhas de texto (quando o acréscimo existe): a primeira leva o valor,
 * as seguintes continuam o rótulo — cada uma com seu próprio y, sem colisão.
 * Sem acréscimo financeiro, nenhuma linha extra é gerada (layout como antes).
 */
const linhasDeTotais = (documento: Documento, rotuloFinanceiro: string[]): LinhaTotal[] => [
  ['Subtotal', moeda(documento.subtotal), false],
  ...(documento.descontoGeral
    ? ([['Desconto', `- ${moeda(documento.descontoGeral)}`, false]] as LinhaTotal[])
    : []),
  ...(documento.acrescimoGeral
    ? ([['Acréscimo', moeda(documento.acrescimoGeral), false]] as LinhaTotal[])
    : []),
  ...(rotuloFinanceiro.length
    ? ([
        [rotuloFinanceiro[0], `+ ${moeda(documento.acrescimoFinanceiro?.valor ?? 0)}`, false],
        ...rotuloFinanceiro.slice(1).map((parte) => [parte, '', false] as LinhaTotal),
      ] as LinhaTotal[])
    : []),
  [rotuloFinanceiro.length ? 'TOTAL FINAL (COM ACRÉSCIMO)' : 'TOTAL', moeda(documento.total), true],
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
    doc.text(moeda(item.total), colunas[4].x, y + 5, { align: 'right' })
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
  // Cada linha de total tem seu próprio y: rótulo à esquerda, valor à direita.
  // O rótulo longo do acréscimo financeiro é quebrado em quantas linhas forem
  // precisas (splitTextToSize) e o valor acompanha a PRIMEIRA dessas linhas —
  // nada se sobrepõe, e o bloco laranja do total só começa depois da última.
  // Quebra o rótulo do acréscimo financeiro respeitando a geometria REAL do
  // bloco: a 1ª linha divide em BLOCO_TOTAIS_LARGURA − recuo − reserva do
  // VALOR (que é desenhado na mesma linha); as linhas de continuação usam
  // quase todo o bloco. A largura antiga (80 mm) era MAIOR que o bloco
  // (78 mm) e a 1ª linha cobria o valor — causa do PDF "embaralhado".
  const rotuloFinanceiro = (snapshot: NonNullable<Documento['acrescimoFinanceiro']>): string[] => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    const texto = [
      'Acréscimo financeiro',
      snapshot.condicaoNome ? `(${snapshot.condicaoNome})` : '',
      rotuloAcrescimoSnapshot(snapshot),
    ]
      .filter(Boolean)
      .join(' ')
    const larguraContinuacao = BLOCO_TOTAIS_LARGURA - ROTULO_RECUO * 2
    const larguraPrimeira = larguraContinuacao - VALOR_RESERVA_1A_LINHA
    const palavras = texto.split(' ')
    const primeira: string[] = []
    while (
      palavras.length &&
      doc.getTextWidth([...primeira, palavras[0]].join(' ')) <= larguraPrimeira
    ) {
      primeira.push(palavras.shift() as string)
    }
    // palavra única mais larga que a 1ª linha: entra sozinha mesmo assim
    if (!primeira.length && palavras.length) primeira.push(palavras.shift() as string)
    const resto = palavras.join(' ')
    if (!resto) return primeira
    return [primeira.join(' '), ...(doc.splitTextToSize(resto, larguraContinuacao) as string[])]
  }
  const linhasTotais = linhasDeTotais(
    documento,
    documento.acrescimoFinanceiro && documento.acrescimoFinanceiro.percentual > 0
      ? rotuloFinanceiro(documento.acrescimoFinanceiro)
      : [],
  )
  // garante espaço para o bloco de totais + condições antes do rodapé
  const alturaBlocoTotais =
    linhasTotais.reduce((soma, [, , destaque]) => soma + (destaque ? alturaBloco : 6.5), 0) + 2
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
      doc.setTextColor(255, 255, 255)
      // "TOTAL FINAL (COM ACRÉSCIMO)" em 10.5pt + o valor não cabem juntos nos
      // 78 mm do bloco: reduz a fonte (mínimo 7.5pt) até rótulo e valor caberem
      // lado a lado sem se cruzarem.
      let corpoRotulo = 10.5
      doc.setFontSize(corpoRotulo)
      const larguraValor = doc.getTextWidth(valor)
      const larguraDisponivel = BLOCO_TOTAIS_LARGURA - ROTULO_RECUO * 2
      while (corpoRotulo > 7.5 && doc.getTextWidth(rotulo) + larguraValor + 2 > larguraDisponivel) {
        corpoRotulo -= 0.5
        doc.setFontSize(corpoRotulo)
      }
      doc.text(rotulo, largura - MARGEM - BLOCO_TOTAIS_LARGURA + ROTULO_RECUO, y + 6)
      doc.text(valor, largura - MARGEM - ROTULO_RECUO, y + 6, { align: 'right' })
    } else {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8.5)
      doc.setTextColor(...AZUL)
      doc.text(rotulo, largura - MARGEM - BLOCO_TOTAIS_LARGURA + ROTULO_RECUO, y + 4.5)
      doc.text(valor, largura - MARGEM - ROTULO_RECUO, y + 4.5, { align: 'right' })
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
