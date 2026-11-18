import { jsPDF } from 'jspdf'
import type { Cliente, Configuracoes, Documento } from '@/types'
import { moeda, dataBR } from '@/lib/format'

const AZUL = [15, 42, 71] as const
const LARANJA = [234, 88, 12] as const
const CINZA = [100, 116, 139] as const
const CLARO = [241, 245, 249] as const

type Rgb = readonly [number, number, number] | readonly number[]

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
 * cabeçalho (42×15 mm). Devolve a base y onde o cabeçalho deve continuar.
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
    desenharTelhado(doc, x, yBase - 3)
    doc.setFontSize(8)
    doc.setTextColor(203, 213, 225)
    doc.setFont('helvetica', 'bold')
    doc.text('ATACADO DA CONSTRUÇÃO', x, yBase + 2.5)
  }
}

const linhaRodape = (doc: jsPDF, config: Configuracoes) => {
  const altura = doc.internal.pageSize.getHeight()
  const largura = doc.internal.pageSize.getWidth()
  doc.setDrawColor(...LARANJA)
  doc.setLineWidth(0.8)
  doc.line(14, altura - 16, largura - 14, altura - 16)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(...CINZA)
  doc.text(`${config.nomeFantasia} · ${config.telefones} · ${config.emailGestor}`, 14, altura - 11)
  doc.text(
    `${config.endereco}, ${config.numero} — ${config.cidade}/${config.uf} · CEP ${config.cep}`,
    14,
    altura - 7.5,
  )
}

export const gerarPdfDocumento = async (
  documento: Documento,
  cliente: Cliente | undefined,
  config: Configuracoes,
) => {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const largura = doc.internal.pageSize.getWidth()

  // ---------- cabeçalho ----------
  doc.setFillColor(...AZUL)
  doc.rect(0, 0, largura, 34, 'F')
  doc.setFillColor(...LARANJA)
  doc.rect(0, 34, largura, 1.6, 'F')
  await desenharLogo(doc, config.logo, 14, 28)
  doc.setFontSize(8)
  doc.setTextColor(203, 213, 225)
  doc.setFont('helvetica', 'bold')
  doc.text('ATACADO DA CONSTRUÇÃO', 14, 25.5)
  doc.setFontSize(16)
  doc.setTextColor(255, 255, 255)
  const titulo =
    documento.tipo === 'orcamento'
      ? 'ORÇAMENTO'
      : documento.tipo === 'pedido'
        ? 'PEDIDO'
        : 'BONIFICAÇÃO'
  doc.text(titulo, largura - 14, 19, { align: 'right' })
  doc.setFontSize(9.5)
  doc.setFont('helvetica', 'normal')
  doc.text(documento.numero, largura - 14, 25.5, { align: 'right' })

  // ---------- dados ----------
  let y = 46
  const colunaEsquerda = 14
  const colunaDireita = largura / 2 + 6

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(...AZUL)
  doc.text('DADOS DO CLIENTE', colunaEsquerda, y)
  doc.text('DADOS DA SOLAR', colunaDireita, y)
  y += 1.5
  doc.setDrawColor(...CLARO)
  doc.setLineWidth(0.4)
  doc.line(colunaEsquerda, y, colunaEsquerda + 78, y)
  doc.line(colunaDireita, y, colunaDireita + 78, y)
  y += 5.5

  const par = (rotulo: string, valor: string, x: number) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...CINZA)
    doc.text(rotulo.toUpperCase(), x, y)
    doc.setFontSize(9)
    doc.setTextColor(30, 41, 59)
    doc.text(valor || '—', x, y + 4.2)
    y += 10
  }

  const yInicial = y
  par('Cliente', cliente?.fantasia ?? documento.clienteId, colunaEsquerda)
  par('CNPJ/CPF', cliente?.cnpjCpf ?? '—', colunaEsquerda)
  par(
    'Endereço',
    [cliente?.endereco, cliente?.numero, cliente?.cidade, cliente?.uf].filter(Boolean).join(', ') ||
      '—',
    colunaEsquerda,
  )
  par('Contato', cliente?.nomeComprador ?? '—', colunaEsquerda)

  y = yInicial
  par('Razão social', config.razaoSocial, colunaDireita)
  par('CNPJ', config.cnpj, colunaDireita)
  par('Telefones', config.telefones, colunaDireita)
  par('E-mail do gestor', config.emailGestor, colunaDireita)

  // metadados
  y = Math.max(y, yInicial + 40) + 2
  doc.setFillColor(...CLARO)
  doc.roundedRect(14, y, largura - 28, 10, 1.5, 1.5, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(...AZUL)
  doc.text(`Emissão: ${dataBR(documento.dataCriacao)}`, 18, y + 6.2)
  doc.text(`Vendedor: ${documento.vendedorId}`, 78, y + 6.2)
  doc.text(`Tabela de preço: ${documento.tabelaPreco}`, 118, y + 6.2)
  doc.text(`Status: ${documento.status}`, largura - 18, y + 6.2, { align: 'right' })

  // ---------- tabela de itens ----------
  y += 18
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(...AZUL)
  doc.text('ITENS', 14, y)
  y += 3
  doc.setFillColor(...AZUL)
  doc.rect(14, y, largura - 28, 7, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(7.5)
  const colunas = [
    { rotulo: 'CÓDIGO', x: 16, alinhar: 'left' as const },
    { rotulo: 'DESCRIÇÃO', x: 34, alinhar: 'left' as const },
    { rotulo: 'QTD', x: 116, alinhar: 'right' as const },
    { rotulo: 'PREÇO UNIT.', x: 140, alinhar: 'right' as const },
    { rotulo: 'SUBTOTAL', x: 162, alinhar: 'right' as const },
  ]
  const textoColuna = (coluna: (typeof colunas)[number], valor: string) =>
    doc.text(valor, coluna.x, y + 4.8, { align: coluna.alinhar })
  colunas.forEach((coluna) => textoColuna(coluna, coluna.rotulo))
  y += 7

  doc.setFont('helvetica', 'normal')
  documento.itens.forEach((item, indice) => {
    if (y > doc.internal.pageSize.getHeight() - 34) {
      linhaRodape(doc, config)
      doc.addPage()
      y = 18
      doc.setFillColor(...AZUL)
      doc.rect(14, y, largura - 28, 7, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7.5)
      colunas.forEach((coluna) => textoColuna(coluna, coluna.rotulo))
      y += 7
      doc.setFont('helvetica', 'normal')
    }
    if (indice % 2 === 1) {
      doc.setFillColor(...CLARO)
      doc.rect(14, y, largura - 28, 7, 'F')
    }
    doc.setFontSize(8)
    doc.setTextColor(30, 41, 59)
    doc.text(item.codigo, 16, y + 4.8)
    doc.text(doc.splitTextToSize(item.descricao, 78)[0] ?? '', 34, y + 4.8)
    doc.text(String(item.quantidade), 116, y + 4.8, { align: 'right' })
    doc.text(moeda(item.precoNegociado), 140, y + 4.8, { align: 'right' })
    doc.text(moeda(item.total), 162, y + 4.8, { align: 'right' })
    y += 7
  })

  // ---------- totais ----------
  y += 4
  const totais: Array<[string, string, boolean]> = [
    ['Subtotal', moeda(documento.subtotal), false],
    ...(documento.descontoGeral
      ? ([['Desconto', `- ${moeda(documento.descontoGeral)}`, false]] as Array<
          [string, string, boolean]
        >)
      : []),
    ...(documento.acrescimoGeral
      ? ([['Acréscimo', moeda(documento.acrescimoGeral), false]] as Array<
          [string, string, boolean]
        >)
      : []),
    ['TOTAL', moeda(documento.total), true],
  ]
  for (const [rotulo, valor, destaque] of totais) {
    const alturaLinha = destaque ? 9 : 6.5
    if (destaque) {
      doc.setFillColor(...LARANJA)
      doc.roundedRect(largura - 92, y, 78, alturaLinha, 1.5, 1.5, 'F')
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(destaque ? 10 : 8.5)
    const corTotal: [number, number, number] = destaque
      ? [255, 255, 255]
      : [AZUL[0], AZUL[1], AZUL[2]]
    doc.setTextColor(...corTotal)
    doc.text(rotulo, largura - 88, y + (destaque ? 6 : 4.5))
    doc.text(valor, largura - 18, y + (destaque ? 6 : 4.5), { align: 'right' })
    y += alturaLinha + 1
  }

  // ---------- condição de pagamento / observações ----------
  y += 4
  if (documento.condicaoPagamentoId || documento.observacoes) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(...AZUL)
    if (documento.condicaoPagamentoId) {
      doc.text('CONDIÇÃO DE PAGAMENTO', 14, y)
      y += 4.5
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.setTextColor(30, 41, 59)
      doc.text(documento.condicaoPagamentoId, 14, y)
      y += 8
    }
    if (documento.observacoes) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.5)
      doc.setTextColor(...AZUL)
      doc.text('OBSERVAÇÕES', 14, y)
      y += 4.5
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.setTextColor(30, 41, 59)
      const linhas = doc.splitTextToSize(documento.observacoes, largura - 28) as string[]
      doc.text(linhas.slice(0, 3), 14, y)
      y += linhas.length * 4
    }
  }

  linhaRodape(doc, config)
  return doc
}

export const baixarPdfDocumento = async (
  documento: Documento,
  cliente: Cliente | undefined,
  config: Configuracoes,
) => {
  const doc = await gerarPdfDocumento(documento, cliente, config)
  doc.save(`${documento.numero}.pdf`)
}
