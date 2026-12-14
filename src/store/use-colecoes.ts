import { useEffect, useRef } from 'react'
import type { ColecaoSecundaria } from '@/lib/pb-data'
import { useSolar } from '@/store/SolarStore'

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
 */
export function useColecoes(colecoes: ColecaoSecundaria[]): void {
  const { carregarColecoes } = useSolar()
  // chave estável: evita re-executar o efeito a cada render (arrays literais)
  const chave = colecoes.join('|')
  const ultima = useRef<string | null>(null)
  useEffect(() => {
    if (ultima.current === chave) return
    ultima.current = chave
    void carregarColecoes(colecoes)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, carregarColecoes])
}
