/**
 * Cache local do "banco" (SolarDatabase) em localStorage.
 *
 * Objetivo: a página de categoria (e todo o site) abrir IMEDIATA — o boot
 * desenha a partir deste cache e revalida as coleções do PocketBase em fases
 * por trás (SolarStore). Chave versionada: qualquer mudança de formato de
 * dados invalida o cache antigo em vez de quebrar o render.
 *
 * SLIM: guarda SOMENTE o que o site público renderiza (catálogo, grupos,
 * tabelas de preço e configurações do site). Documentos, clientes, leads,
 * notificações e avisos NÃO entram — são tela de vendedor/gestor, chegam na
 * revalidação e não podem pesar a leitura/escrita do cache no boot (a
 * serialização de ~1000 documentos travava a página de categoria logo após o
 * primeiro desenho — regressão da v0.0.97).
 */
import type { SolarDatabase } from '@/types'

const CHAVE_CACHE = 'solar-banco-cache'
/** Mesma versão do schema do banco (SolarStore: bancoVazio/bancoDe). */
const VERSAO_SCHEMA = 3
/** Versão do FORMATO do cache: bump descarta caches antigos (ex.: mudar o slim). */
const VERSAO_CACHE = 2

interface CacheBanco {
  cacheVersion: number
  schemaVersion: number
  salvoEm: string
  configId?: string
  banco: SolarDatabase
}

/** Coleções que NÃO vão para o cache (não fazem parte da render pública). */
const FORA_DO_CACHE: (keyof SolarDatabase)[] = [
  'documentos',
  'clientes',
  'vendedores',
  'politicas',
  'condicoes',
  'leads',
  'notificacoes',
]

/** Copia o banco descartando as coleções pesadas que a home não usa. */
const paraCache = (banco: SolarDatabase): SolarDatabase => {
  const copia = { ...banco } as SolarDatabase
  for (const campo of FORA_DO_CACHE) {
    // campo opcional (avisos) também sai; undefined não serializa no JSON
    ;(copia as unknown as Record<string, unknown>)[campo] = []
  }
  copia.avisos = []
  return copia
}

/**
 * Lê o cache. Devolve null quando ausente, corrompido, de outra versão de
 * formato/schema ou sem produtos (cache "vazio" não deve desenhar catálogo vazio).
 */
export const lerCacheBanco = (): { banco: SolarDatabase; configId?: string } | null => {
  try {
    const bruto = localStorage.getItem(CHAVE_CACHE)
    if (!bruto) return null
    const cache = JSON.parse(bruto) as CacheBanco
    const banco = cache?.banco
    if (!banco || cache.cacheVersion !== VERSAO_CACHE || cache.schemaVersion !== VERSAO_SCHEMA)
      return null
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
      cacheVersion: VERSAO_CACHE,
      schemaVersion: VERSAO_SCHEMA,
      salvoEm: new Date().toISOString(),
      configId,
      banco: paraCache(banco),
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
