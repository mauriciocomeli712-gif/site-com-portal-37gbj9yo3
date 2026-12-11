/**
 * Biblioteca de imagens de produto (FRENTE B no front).
 *
 * O produto pode ter a foto em DUAS fontes:
 *  - `imagemArquivo`: campo file do PocketBase (imagem migrada para o banco ou
 *    upload novo feito no admin) — é a fonte preferida, servida pelo próprio
 *    backend com thumb 320px nas listagens;
 *  - `imagem`: URL externa original (Plastilit/Multilit/Balaroti/Realce…),
 *    mantida como backup e fallback quando o download da migração falhou.
 *
 * O RecordModel cru do PocketBase é quem sabe responder os dois campos; o tipo
 * `Produto` da store carrega a URL já resolvida em `imagemUrl`.
 */
import pb from '@/lib/pocketbase/client'
import type { Produto } from '@/types'

/** Produto tem imagem gravada como arquivo no banco (migrada ou upload novo). */
export const temArquivoImagem = (
  produto: Pick<Produto, 'imagemArquivo'> & Partial<Pick<Produto, 'id'>>,
): boolean => Boolean(produto.imagemArquivo)

/**
 * URL pronta para render: arquivo do próprio backend (com thumb nas listagens
 * quando disponível) ou, na falta dele, a URL externa original (fallback).
 */
export const urlImagemProduto = (
  produto: Pick<Produto, 'imagemArquivo' | 'imagem' | 'imagemUrl'> & {
    id?: string
    imagemThumbUrl?: string
  },
  thumb = false,
): string => {
  if (produto.imagemArquivo) {
    if (thumb && produto.imagemThumbUrl) return produto.imagemThumbUrl
    return produto.imagemUrl || ''
  }
  return produto.imagem || ''
}

/** Nome do arquivo no campo file `imagemArquivo` a partir do registro cru do PB. */
export const arquivoImagemDe = (registro: { imagemArquivo?: unknown }): string =>
  typeof registro.imagemArquivo === 'string' ? registro.imagemArquivo : ''

/** URL de arquivo do PocketBase (registro cru + nome do arquivo + thumb opcional). */
export const urlArquivoPb = (
  registro: Record<string, unknown>,
  nomeArquivo: string,
  thumb?: string,
): string => pb.files.getURL(registro, nomeArquivo, thumb ? { thumb } : undefined)
