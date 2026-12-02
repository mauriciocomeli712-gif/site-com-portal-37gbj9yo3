import { Component, Fragment, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  erro: Error | null
  /** Incrementado a cada "Tentar novamente": força re-mount limpo da árvore. */
  tentativa: number
}

/**
 * ErrorBoundary global: qualquer exceção durante a renderização mostra uma
 * mensagem amigável (com o erro para depuração) em vez de tela em branco.
 *
 * "Tentar novamente" limpa o erro E remonta a árvore com uma key nova
 * (remountTentativa): o React descarta todo o DOM corrompido — inclusive por
 * mutação externa, como extensões de tradução automática que inserem nós por
 * fora — e recria tudo do zero.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { erro: null, tentativa: 0 }

  static getDerivedStateFromError(erro: Error): Partial<State> {
    return { erro }
  }

  componentDidCatch(erro: Error, info: ErrorInfo) {
    // diagnóstico no console: stack do erro e árvore de componentes
    console.error('Erro de renderização capturado pelo ErrorBoundary:', erro, info)
  }

  /** Remonta a árvore inteira com key nova (recupera de DOM corrompido). */
  remontarTentativa() {
    this.setState((estado) => ({ erro: null, tentativa: estado.tentativa + 1 }))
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
              onClick={() => this.remontarTentativa()}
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
    // Fragment com key: ao mudar a key o React desmonta a subárvore inteira e
    // monta uma nova — recupera de DOM corrompido por mutação externa
    return <Fragment key={this.state.tentativa}>{this.props.children}</Fragment>
  }
}
