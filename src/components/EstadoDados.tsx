import { AlertTriangle, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Skeleton de lista enquanto o carregamento busca no PocketBase. */
export function ListaCarregando({ linhas = 6 }: { linhas?: number }) {
  return (
    <div className="animate-pulse space-y-3" aria-hidden="true">
      {Array.from({ length: linhas }).map((_, i) => (
        <div key={i} className="h-10 rounded-lg bg-slate-100" />
      ))}
    </div>
  )
}

/**
 * Caixa de erro do carregamento de dados. `mensagem` deve ser o ERRO REAL
 * (mensagem do PocketBase/rede) — nunca um texto genérico: quando a lista
 * não abre, é esse texto que o usuário traz de volta para o diagnóstico.
 */
export function ListaErro({
  mensagem,
  tentarNovamente,
}: {
  /** Mensagem da causa real; quando vazia, cai para um texto padrão. */
  mensagem?: string
  tentarNovamente?: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-4"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-semibold text-red-800">Não foi possível carregar os dados</p>
          <p className="mt-1 break-words text-sm text-red-700">
            {mensagem && mensagem.trim()
              ? mensagem
              : 'Erro desconhecido (sem mensagem do servidor).'}
          </p>
        </div>
      </div>
      {tentarNovamente && (
        <div>
          <button
            type="button"
            onClick={tentarNovamente}
            className="inline-flex items-center gap-2 rounded-md border border-red-300 bg-white px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Tentar novamente
          </button>
        </div>
      )}
    </div>
  )
}

/** Pequeno "carregando…" inline (cabeçalhos, sino de notificações). */
export function CarregandoCompacto({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-sm text-slate-500')}>
      <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
      {texto}
    </span>
  )
}
