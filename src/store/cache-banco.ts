/**
 * Cache local do "banco" (SolarDatabase) em localStorage.
 *
 * Objetivo: a página de categoria (e todo o site) abrir IMEDIATA — o boot
 * desenha a partir deste cache e revalida as coleções do PocketBase em fases
 * por trás (SolarStore). Chave versionada: qualquer mudança de formato de
 * dados invalida o cache antigo em vez de quebrar o render.
 */
import type { SolarDatabase } from '@/types'

const CHAVE_CACHE = 'solar-banco-cache'
/** Mesma versão do schema do banco (SolarStore: bancoVazio/bancoDe). */
const VERSAO_SCHEMA = 3

interface CacheBanco {
  schemaVersion: number
  salvoEm: string
  configId?: string
  banco: SolarDatabase
}

/**
 * Lê o cache. Devolve null quando ausente, corrompido, de outra versão de
 * schema ou sem produtos (cache "vazio" não deve desenhar um catálogo vazio).
 */
export const lerCacheBanco = (): { banco: SolarDatabase; configId?: string } | null => {
  try {
    const bruto = localStorage.getItem(CHAVE_CACHE)
    if (!bruto) return null
    const cache = JSON.parse(bruto) as CacheBanco
    const banco = cache?.banco
    if (!banco || cache.schemaVersion !== VERSAO_SCHEMA) return null
    if (!Array.isArray(banco.produtos) || banco.produtos.length === 0) return null
    return { banco, configId: cache.configId }
  } catch {
    return null
  }
}

/** Grava o cache (falha de quota/privacidade é silenciosa: cache é otimização). */
export const salvarCacheBanco = (banco: SolarDatabase, configId?: string): void => {
  try {
    const cache: CacheBanco = {
      schemaVersion: VERSAO_SCHEMA,
      salvoEm: new Date().toISOString(),
      configId,
      banco,
    }
    localStorage.setItem(CHAVE_CACHE, JSON.stringify(cache))
  } catch {
    try {
      localStorage.removeItem(CHAVE_CACHE)
    } catch {
      /* sem storage disponível: segue sem cache */
    }
  }
}
