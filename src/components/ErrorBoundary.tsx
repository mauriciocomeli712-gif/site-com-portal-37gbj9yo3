import { Component, Fragment, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  erro: Error | null
  /** Incrementado a cada "Tentar novamente": força re-mount limpo da árvore. */
  tentativa: number
  /** true quando o erro veio de mutação externa de DOM (tradutor/extensão). */
  mutacaoExterna: boolean
}

/**
 * Erros clássicos de MUTAÇÃO EXTERNA de DOM (tradutor automático do navegador,
 * extensões): o React tenta mover/inserir nós que a extensão já mexeu e o
 * navegador lança. São TRANSIENTES — remontar a árvore com key nova resolve.
 */
const MUTACAO_EXTERNA =
  /Failed to execute '(insertBefore|removeChild|appendChild)' on '(Node|Element)'.*?(not a child|is not a child)/i

/**
 * Uma auto-recuperação por sessão: se o tradutor mexer de novo logo em seguida,
 * aí sim a tela de erro aparece (com o botão manual). Evita laço infinito
 * remonta→traduz→remonta.
 */
const CHAVE_AUTO_REMONTAGEM = 'solar-boundary-remount'

const autoRemontagemDisponivel = (): boolean => {
  try {
    return sessionStorage.getItem(CHAVE_AUTO_REMONTAGEM) !== '1'
  } catch {
    return true
  }
}

const marcarAutoRemontagem = (): void => {
  try {
    sessionStorage.setItem(CHAVE_AUTO_REMONTAGEM, '1')
  } catch {
    /* sem storage: segue com o comportamento manual */
  }
}

/**
 * ErrorBoundary global: qualquer exceção durante a renderização mostra uma
 * mensagem amigável (com o erro para depuração) em vez de tela em branco.
 *
 * Erros de mutação externa de DOM (tradutor do navegador) são tratados de
 * forma diferente: o boundary remonta a árvore SOZINHO, uma vez, sem exibir
 * a tela de erro — o usuário nem vê que houve o problema (caso do preview
 * externo, v0.0.97). "Tentar novamente" limpa o erro E remonta a árvore com
 * uma key nova (remontTentativa): o React descarta todo o DOM corrompido e
 * recria tudo do zero.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { erro: null, tentativa: 0, mutacaoExterna: false }

  static getDerivedStateFromError(erro: Error): Partial<State> {
    return { erro, mutacaoExterna: MUTACAO_EXTERNA.test(erro.message ?? '') }
  }

  componentDidCatch(erro: Error, info: ErrorInfo) {
    // diagnóstico no console: stack do erro e árvore de componentes
    console.error('Erro de renderização capturado pelo ErrorBoundary:', erro, info)
    // mutação externa de DOM: remonta sozinho, uma vez por sessão, sem tela de erro
    if (this.state.mutacaoExterna && autoRemontagemDisponivel()) {
      marcarAutoRemontagem()
      this.remontarTentativa()
    }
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
