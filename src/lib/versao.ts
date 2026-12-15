/**
 * Marcador de versão do build: lê a versão direto do package.json (sem alterá-lo
 * — o arquivo é protegido). Serve para o usuário confirmar no navegador QUAL
 * bundle está executando (bundle antigo em cache já foi confundido com bug não
 * corrigido). Aparece no rodapé do site público e na base da sidebar do painel.
 */
import versaoPkg from '../../package.json'

export const VERSAO: string = versaoPkg.version
