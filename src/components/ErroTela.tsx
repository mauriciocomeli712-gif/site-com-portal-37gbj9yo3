import { Component, type ErrorInfo, type ReactNode } from 'react'
import { ListaErro } from '@/components/EstadoDados'

type Props = { children: ReactNode; onTentarNovamente?: () => void }
type State = { erro: Error | null }

/**
 * Error boundary LOCAL de tela (área de conteúdo do painel).
 * Se um registro malformado ou um erro de render derrubar a tela,
 * o usuário vê a mensagem real do erro + "Tentar novamente" em vez
 * de tela em branco — e o AppShell/sidebar continuam montados,
 * porque o boundary envolve só o conteúdo, nunca a estrutura externa.
 */
export class ErroTela extends Component<Props, State> {
  state: State = { erro: null }

  static getDerivedStateFromError(erro: Error): State {
    return { erro }
  }

  componentDidCatch(erro: Error, info: ErrorInfo) {
    console.error('[ErroTela] falha na tela:', erro.message, info.componentStack)
  }

  render() {
    if (this.state.erro) {
      return (
        <div className="py-6">
          <ListaErro
            mensagem={this.state.erro.message || 'Erro inesperado ao renderizar a tela.'}
            tentarNovamente={() => {
              this.setState({ erro: null })
              this.props.onTentarNovamente?.()
            }}
          />
        </div>
      )
    }
    return this.props.children
  }
}
