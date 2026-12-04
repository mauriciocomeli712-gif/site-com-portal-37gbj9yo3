import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import type { Produto, TabelaPreco } from '@/types'

export type SituacaoFiltro = 'todos' | 'ativos' | 'inativos'
export type FotoFiltro = 'todas' | 'com' | 'sem'

export interface FiltrosAvancados {
  situacao: SituacaoFiltro
  precoMin: string
  precoMax: string
  custoMin: string
  custoMax: string
  foto: FotoFiltro
}

export const filtrosAvancadosVazios: FiltrosAvancados = {
  situacao: 'todos',
  precoMin: '',
  precoMax: '',
  custoMin: '',
  custoMax: '',
  foto: 'todas',
}

/**
 * Converte o texto digitado (vírgula como separador decimal) em número.
 * Vazio ou inválido devolve undefined — ou seja, SEM limite naquele lado.
 * Aceita também "1.234,56" (pontos como milhar quando há vírgula).
 */
export const paraNumeroFiltro = (texto: string): number | undefined => {
  const limpo = texto.trim()
  if (!limpo) return undefined
  const valor = Number(limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo)
  return Number.isFinite(valor) && valor >= 0 ? valor : undefined
}

/** Quantos filtros avançados estão em uso (contador no botão de expandir). */
export const totalFiltrosAvancados = (filtro: FiltrosAvancados): number => {
  let total = 0
  if (filtro.situacao !== 'todos') total += 1
  if (filtro.foto !== 'todas') total += 1
  for (const valor of [filtro.precoMin, filtro.precoMax, filtro.custoMin, filtro.custoMax])
    if (valor.trim()) total += 1
  return total
}

/** true se algum filtro avançado está em uso (faz "Limpar filtros" aparecer). */
export const temFiltrosAvancados = (filtro: FiltrosAvancados): boolean =>
  totalFiltrosAvancados(filtro) > 0

/**
 * Camada de filtro em memória — combina com os filtros básicos
 * (busca, marca, grupo pai, grupo filho) aplicados antes dela.
 * Preço de venda usa a margem da tabela de referência (a mesma do vendedor).
 */
export const aplicarFiltrosAvancados = (
  lista: Produto[],
  filtro: FiltrosAvancados,
  tabelaReferencia?: TabelaPreco,
): Produto[] => {
  const precoMin = paraNumeroFiltro(filtro.precoMin)
  const precoMax = paraNumeroFiltro(filtro.precoMax)
  const custoMin = paraNumeroFiltro(filtro.custoMin)
  const custoMax = paraNumeroFiltro(filtro.custoMax)
  if (!temFiltrosAvancados(filtro)) return lista
  return lista.filter((produto) => {
    if (filtro.situacao === 'ativos' && !produto.ativo) return false
    if (filtro.situacao === 'inativos' && produto.ativo) return false
    if (filtro.foto === 'com' && !produto.imagem?.trim()) return false
    if (filtro.foto === 'sem' && produto.imagem?.trim()) return false
    if (
      (custoMin !== undefined && produto.custo < custoMin) ||
      (custoMax !== undefined && produto.custo > custoMax)
    )
      return false
    if (precoMin !== undefined || precoMax !== undefined) {
      // mesma regra de preço do vendedor: custo × (1 + margem da tabela)/100,
      // com margem por grupo filho → grupo pai → global da tabela
      const margem =
        tabelaReferencia?.margensGrupo?.[produto.grupoFilho] ||
        tabelaReferencia?.margensGrupo?.[produto.grupoPai] ||
        tabelaReferencia?.margem ||
        0
      const preco = Math.round(produto.custo * (1 + margem / 100) * 100) / 100
      if (
        (precoMin !== undefined && preco < precoMin) ||
        (precoMax !== undefined && preco > precoMax)
      )
        return false
    }
    return true
  })
}

const classeInput = 'h-11 w-full rounded-lg border bg-white px-3 text-sm'

interface Props {
  valor: FiltrosAvancados
  /** Tabela de referência do preço de venda (primeira cadastrada — a padrão do vendedor). */
  tabelaReferencia?: TabelaPreco
  aberto: boolean
  onAlternar: () => void
  onChange: (filtro: FiltrosAvancados) => void
}

/** Linha expansível de filtros avançados da listagem de produtos do admin. */
export default function FiltrosAvancadosProdutos({
  valor,
  tabelaReferencia,
  aberto,
  onAlternar,
  onChange,
}: Props) {
  const total = totalFiltrosAvancados(valor)
  const definir = (parcial: Partial<FiltrosAvancados>) => onChange({ ...valor, ...parcial })
  return (
    <div className="border-t bg-white">
      <button
        type="button"
        onClick={onAlternar}
        aria-expanded={aberto}
        className="flex w-full items-center gap-2 px-4 py-2.5 text-xs font-bold text-brand hover:text-accent"
      >
        <SlidersHorizontal className="h-4 w-4 text-accent" />
        Filtros avançados
        {total > 0 && (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-brand">
            {total} {total === 1 ? 'ativo' : 'ativos'}
          </span>
        )}
        <ChevronDown
          className={`ml-auto h-4 w-4 text-slate-400 transition-transform motion-safe:duration-200 ${aberto ? 'rotate-180' : ''}`}
        />
      </button>
      {aberto && (
        <div className="flex flex-wrap items-end gap-3 px-4 pb-4">
          <label className="text-xs font-semibold text-slate-500">
            Situação
            <select
              value={valor.situacao}
              onChange={(e) => definir({ situacao: e.target.value as SituacaoFiltro })}
              className="mt-1 h-11 w-40 rounded-lg border bg-white px-3 text-sm"
            >
              <option value="todos">Todos</option>
              <option value="ativos">Ativos</option>
              <option value="inativos">Inativos</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-500">
            Preço de venda{tabelaReferencia ? ` (${tabelaReferencia.nome})` : ''}
            <div className="mt-1 flex items-center gap-2">
              <input
                value={valor.precoMin}
                onChange={(e) => definir({ precoMin: e.target.value })}
                placeholder="mín"
                inputMode="decimal"
                autoComplete="off"
                aria-label="Preço de venda mínimo"
                className={`${classeInput} w-28`}
              />
              <span aria-hidden="true" className="text-slate-400">
                –
              </span>
              <input
                value={valor.precoMax}
                onChange={(e) => definir({ precoMax: e.target.value })}
                placeholder="máx"
                inputMode="decimal"
                autoComplete="off"
                aria-label="Preço de venda máximo"
                className={`${classeInput} w-28`}
              />
            </div>
          </label>
          <label className="text-xs font-semibold text-slate-500">
            Custo
            <div className="mt-1 flex items-center gap-2">
              <input
                value={valor.custoMin}
                onChange={(e) => definir({ custoMin: e.target.value })}
                placeholder="mín"
                inputMode="decimal"
                autoComplete="off"
                aria-label="Custo mínimo"
                className={`${classeInput} w-28`}
              />
              <span aria-hidden="true" className="text-slate-400">
                –
              </span>
              <input
                value={valor.custoMax}
                onChange={(e) => definir({ custoMax: e.target.value })}
                placeholder="máx"
                inputMode="decimal"
                autoComplete="off"
                aria-label="Custo máximo"
                className={`${classeInput} w-28`}
              />
            </div>
          </label>
          <label className="text-xs font-semibold text-slate-500">
            Foto
            <select
              value={valor.foto}
              onChange={(e) => definir({ foto: e.target.value as FotoFiltro })}
              className="mt-1 h-11 w-40 rounded-lg border bg-white px-3 text-sm"
            >
              <option value="todas">Todas</option>
              <option value="com">Com foto</option>
              <option value="sem">Sem foto</option>
            </select>
          </label>
        </div>
      )}
    </div>
  )
}
