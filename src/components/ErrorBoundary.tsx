import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  erro: Error | null
}

/**
 * ErrorBoundary global: qualquer exceção durante a renderização mostra uma
 * mensagem amigável (com o erro para depuração) em vez de tela em branco.
 * O botão "Recarregar" remonta a árvore; "Início" volta para a home pública.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { erro: null }

  static getDerivedStateFromError(erro: Error): State {
    return { erro }
  }

  componentDidCatch(erro: Error, info: ErrorInfo) {
    // diagnóstico no console: stack do erro e árvore de componentes
    console.error('Erro de renderização capturado pelo ErrorBoundary:', erro, info)
  }

  render() {
    if (this.state.erro) {
      return (
        <div
          role="alert"
          className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-slate-50 px-6 text-center"
        >
          <h1 className="text-2xl font-bold text-slate-900">Algo deu errado</h1>
          <p className="max-w-md text-sm text-slate-600">
            Ocorreu um erro inesperado ao exibir esta página. Você pode tentar recarregar ou voltar
            ao início.
          </p>
          <pre className="max-w-full overflow-auto rounded-lg border border-slate-200 bg-white px-4 py-3 text-left text-xs text-slate-500">
            {this.state.erro.message}
          </pre>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => this.setState({ erro: null })}
              className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
            >
              Tentar novamente
            </button>
            <a
              href="/"
              className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Ir para o início
            </a>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
