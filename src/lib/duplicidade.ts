import { listarTudo, mapearCliente, mapearProduto } from '@/lib/pb-data'
import { somenteDigitos } from '@/lib/format'
import type { Cliente, Produto } from '@/types'

/**
 * Barreiras anti-duplicidade: checagem direta no banco (nunca na cópia em
 * memória da store, que é paginada e pode estar incompleta).
 */

const escaparFiltro = (valor: string) => valor.replace(/\\/g, '\\\\').replace(/"/g, '\\"')

/** Chave de comparação de código: trim + minúsculas ("2135" == " 2135"). */
export const chaveCodigo = (codigo: string): string => codigo.trim().toLowerCase()

/** Chave de comparação de documento: só dígitos ("12.345.678/0001-90" == "12345678000190"). */
export const chaveDocumento = (documento: string): string => somenteDigitos(documento)

/**
 * Procura um produto com o mesmo código (comparação normalizada). O filtro `~`
 * do PocketBase é case-insensitive e acha o código mesmo com espaços nas
 * bordas; a igualdade exata é decidida aqui pela chave normalizada.
 */
export async function produtoComCodigo(
  codigo: string,
  excluirId?: string,
): Promise<Produto | undefined> {
  const limpo = codigo.trim()
  if (!limpo) return undefined
  const filtro = `codigo ~ "${escaparFiltro(limpo)}"`
  const candidatos = await listarTudo('produtos', mapearProduto, filtro, '-created')
  const alvo = chaveCodigo(limpo)
  return candidatos.find((p) => chaveCodigo(p.codigo) === alvo && p.id !== excluirId)
}

/**
 * Procura um cliente com o mesmo CNPJ/CPF comparando apenas os dígitos (o
 * CNPJ pode estar com ou sem máscara no banco, então o filtro não resolve —
 * carrega os clientes com documento e decide pela chave normalizada).
 */
export async function clienteComDocumento(
  documento: string,
  excluirId?: string,
): Promise<Cliente | undefined> {
  const alvo = chaveDocumento(documento)
  if (!alvo) return undefined
  const todos = await listarTudo('clientes', mapearCliente, 'cnpjCpf != ""', '-created')
  return todos.find((c) => chaveDocumento(c.cnpjCpf) === alvo && c.id !== excluirId)
}

/**
 * Lista TODOS os produtos com o mesmo código (comparação normalizada, ordem
 * de criação decrescente). Serve para os caminhos de gravação distinguirem
 * "nenhum registro" (cria) de "existe um" (atualiza) e de "gêmeos
 * pré-existentes" (atualiza o mais recente — caso 3026/3030 — sem criar novo).
 */
export async function produtosPorCodigo(codigo: string): Promise<Produto[]> {
  const limpo = (codigo ?? '').trim()
  if (!limpo) return []
  const filtro = `codigo ~ "${escaparFiltro(limpo)}"`
  const candidatos = await listarTudo('produtos', mapearProduto, filtro, '-created')
  const alvo = chaveCodigo(limpo)
  return candidatos.filter((p) => chaveCodigo(p.codigo) === alvo)
}

/** true se OUTRO produto (id diferente) já usa o mesmo código. */
export async function checarProdutoDuplicado(codigo: string, excluirId?: string): Promise<boolean> {
  return Boolean(await produtoComCodigo(codigo, excluirId))
}

/** true se OUTRO cliente (id diferente) já usa o mesmo CNPJ/CPF. */
export async function checarClienteDuplicado(
  documento: string,
  excluirId?: string,
): Promise<boolean> {
  return Boolean(await clienteComDocumento(documento, excluirId))
}
