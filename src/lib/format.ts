export const moeda = (valor: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor || 0)

export const numero = (valor: number, casas = 2) =>
  new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  }).format(valor || 0)

export const percentual = (valor: number) => `${numero(valor, 2)}%`

export const dataBR = (valor: string | Date) =>
  new Intl.DateTimeFormat('pt-BR').format(typeof valor === 'string' ? new Date(valor) : valor)

export const dataHoraBR = (valor: string | Date) =>
  new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
    typeof valor === 'string' ? new Date(valor) : valor,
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
