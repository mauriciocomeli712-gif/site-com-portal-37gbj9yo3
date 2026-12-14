import { useCallback, useEffect, useRef, useState } from 'react'
import type { ColecaoSecundaria } from '@/lib/pb-data'
import { useSolar } from '@/store/SolarStore'

export type StatusColecao = 'carregando' | 'pronto' | 'erro'

/**
 * Carrega coleções secundárias SOB DEMANDA: cada tela do painel chama este
 * hook com as coleções que usa; o fetch dispara na montagem (uma vez por
 * sessão, com cache em memória no SolarStore), em paralelo entre coleções.
 *
 * O cache em memória vive no SolarStore; gravações (atualizarBanco etc.)
 * invalidam a coleção afetada, e a próxima montagem de tela revalida.
 *
 * Coleções que a tela usa mas que já chegaram na fase 1 do boot (vendedores,
 * tabelas) ou que outra tela já trouxe: a chamada é "no-op" (cache pronto).
 *
 * Retorna o STATUS COMBINADO das coleções pedidas — 'carregando' enquanto
 * qualquer uma busca, 'erro' se qualquer uma falhou e 'pronto' só quando
 * todas chegaram. O status é estado reativo no SolarStore (statusColecoes),
 * então carregando/erro redesenham a tela: antes o erro só aparecia no
 * console e a lista ficava em branco sem explicação. `tentarNovamente`
 * refaz a busca das coleções que estão em 'erro'.
 *
 * `mensagemErro` traz a CAUSA REAL da última falha (mensagem do PocketBase,
 * rede ou timeout de 15s) — as telas a exibem na caixa de erro, nunca um
 * texto genérico: se ainda falhar, o usuário traz o texto exato.
 */
export function useColecoes(colecoes: ColecaoSecundaria[]): {
  status: StatusColecao
  mensagemErro: string
  tentarNovamente: () => void
} {
  const { carregarColecoes, statusColecoes, errosColecoes } = useSolar()
  // chave estável: evita re-executar o efeito a cada render (arrays literais)
  const chave = colecoes.join('|')
  const ultima = useRef<string | null>(null)
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    if (ultima.current === chave && tentativa === 0) return
    ultima.current = chave
    void carregarColecoes(colecoes)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, carregarColecoes, tentativa])

  const tentarNovamente = useCallback(() => setTentativa((t) => t + 1), [])

  // status combinado das coleções PEDIDAS por esta tela (reativo no render:
  // muda de 'carregando' → 'pronto'/'erro' e a tela redesenha).
  // 'ausente' (ainda não pedida nesta sessão) conta como 'carregando': o
  // efeito acima dispara o fetch na montagem e o skeleton já está de pé.
  const estados = colecoes.map((c) => {
    const s = statusColecoes[c] ?? 'ausente'
    return s === 'ausente' ? 'carregando' : s
  })
  const status: StatusColecao = estados.some((s) => s === 'erro')
    ? 'erro'
    : estados.some((s) => s === 'carregando')
      ? 'carregando'
      : 'pronto'

  // causa real da falha: a primeira mensagem entre as coleções pedidas
  const mensagemErro = (() => {
    for (const c of colecoes) {
      const msg = errosColecoes?.[c]
      if (msg) return msg
    }
    return ''
  })()

  return { status, mensagemErro, tentarNovamente }
}
