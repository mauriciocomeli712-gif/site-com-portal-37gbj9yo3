export const moeda = (valor: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor || 0)

export const numero = (valor: number, casas = 2) =>
  new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  }).format(valor || 0)

export const percentual = (valor: number) => `${numero(valor, 2)}%`

/** Data válida ou fallback (0 = 31/12/1969 epoch; rótulo tratado pela tela). */
const dataSegura = (valor: string | Date | number | null | undefined): Date => {
  const d = valor instanceof Date ? valor : new Date(valor ?? 0)
  return Number.isNaN(d.getTime()) ? new Date(0) : d
}

export const dataBR = (valor: string | Date | number | null | undefined) =>
  new Intl.DateTimeFormat('pt-BR').format(dataSegura(valor))

export const dataHoraBR = (valor: string | Date | number | null | undefined) =>
  new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
    dataSegura(valor),
  )

export const somenteDigitos = (valor: string) => valor.replace(/\D/g, '')

export const mascaraDocumento = (valor: string) => {
  const d = somenteDigitos(valor).slice(0, 14)
  if (d.length <= 11) {
    return d
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
  }
  return d
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d{1,2})$/, '$1-$2')
}

export const mascaraTelefone = (valor: string) => {
  const d = somenteDigitos(valor).slice(0, 13)
  const local = d.startsWith('55') ? d.slice(2) : d
  if (local.length <= 10) return local.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3')
  return local.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3')
}

export const mascaraCep = (valor: string) =>
  somenteDigitos(valor)
    .slice(0, 8)
    .replace(/(\d{5})(\d)/, '$1-$2')

export const slug = (valor: string) =>
  (valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

export const normaliza = (valor: string) =>
  (valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/**
 * Chave de comparação para filtros (marca, grupo): trim + espaços internos
 * colapsados + normaliza. " TEK BOND " e "Tek  Bond" caem na MESMA chave,
 * mas marcas genuinamente diferentes ("TEKBOND" × "TEK BOND") continuam
 * distintas — a comparação por chave nunca casa marca parecida errada.
 */
export const chaveFiltro = (valor: string) =>
  (valor ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/**
 * Deriva opções de filtro de valores crus (ex. marca de cada produto):
 * agrupa variantes pela chaveFiltro e elege como rótulo a grafia mais
 * frequente (empate: a menor, depois a primeira vista). Valor vazio/só
 * espaços nunca gera opção.
 */
export const agrupaOpcoes = (
  valores: Array<string | undefined>,
): Array<{ chave: string; rotulo: string; total: number }> => {
  const grupos = new Map<string, { rotulos: Map<string, number>; total: number }>()
  for (const valor of valores) {
    const bruto = (valor ?? '').trim().replace(/\s+/g, ' ')
    if (!bruto) continue
    const chave = chaveFiltro(bruto)
    const grupo = grupos.get(chave) ?? { rotulos: new Map<string, number>(), total: 0 }
    grupo.rotulos.set(bruto, (grupo.rotulos.get(bruto) ?? 0) + 1)
    grupo.total += 1
    grupos.set(chave, grupo)
  }
  return Array.from(grupos.entries()).map(([chave, grupo]) => {
    let rotulo = ''
    let melhorTotal = 0
    for (const [texto, total] of grupo.rotulos) {
      if (total > melhorTotal || (total === melhorTotal && texto.length < rotulo.length)) {
        rotulo = texto
        melhorTotal = total
      }
    }
    return { chave, rotulo, total: grupo.total }
  })
}

export const id = (prefixo: string) =>
  `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

export const hashSenha = (texto: string) => {
  let hash = 2166136261
  for (let i = 0; i < texto.length; i += 1) {
    hash ^= texto.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}`
}

export const downloadTexto = (
  conteudo: string,
  nome: string,
  tipo = 'text/plain;charset=utf-8',
) => {
  const blob = new Blob([conteudo], { type: tipo })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = nome
  link.click()
  URL.revokeObjectURL(url)
}

export const paraNumeroCsv = (valor: string) => {
  const limpo = valor.trim().replace(/\./g, '').replace(',', '.')
  const resultado = Number(limpo)
  return Number.isFinite(resultado) ? resultado : NaN
}

export const escapaCsv = (valor: unknown) => {
  const texto = String(valor ?? '')
  // campo com separador/aspas/quebra precisa ir entre aspas (aspas dobradas),
  // senão o CSV exportado perde colunas e não pode ser reimportado
  if (/[;"\r\n]/.test(texto)) return `"${texto.replace(/"/g, '""')}"`
  return texto
}

/** Divide uma linha de CSV (separador ';') respeitando campos entre aspas. */
export const parsearLinhaCsv = (linha: string): string[] => {
  const campos: string[] = []
  let atual = ''
  let dentro = false
  for (let i = 0; i < linha.length; i += 1) {
    const caractere = linha[i]
    if (dentro) {
      if (caractere === '"') {
        if (linha[i + 1] === '"') {
          atual += '"'
          i += 1
        } else {
          dentro = false
        }
      } else {
        atual += caractere
      }
    } else if (caractere === '"') {
      dentro = true
    } else if (caractere === ';') {
      campos.push(atual)
      atual = ''
    } else {
      atual += caractere
    }
  }
  campos.push(atual)
  return campos.map((campo) => campo.trim())
}
