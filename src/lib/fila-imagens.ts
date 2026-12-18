/**
 * Fila global de download de imagens de produto (FRENTE B no front).
 *
 * Por que existe: a página de categoria com muitos produtos disparava DEZENAS
 * de requisições de miniatura NO MESMO INSTANTE (todas com `loading="lazy"` —
 * o lazy só adia o que está fora da viewport, e a grade toda nasce dentro dela
 * no primeiro paint) e o backend respondia 429 "Too Many Requests" em massa. O
 * rate limit do temporal de imagens chegava a bloquear também as requisições
 * de DADOS das coleções do painel admin (clientes, condições, documentos,
 * notificações), que então falhavam com "Não foi possível carregar os dados".
 *
 * Como funciona:
 *  - no máximo LIMITE_CONCORRENCIA downloads simultâneos; o restante fica em
 *    fila e cada conclusão libera a próxima (visíveis primeiro);
 *  - 429 ou falha de rede reenfileira com recuo crescente (800ms → 2s → 5s),
 *    no máximo MAX_TENTATIVAS tentativas — sem cascata de erros no console;
 *  - nada de dados passa por aqui: a fila é exclusiva de <img> de produto; as
 *    buscas de coleções do painel não competem com ela.
 */

/** Downloads simultâneos — abaixo do teto do rate limit do backend. */
const LIMITE_CONCORRENCIA = 6

/** Recuo crescente em ms entre tentativas (1ª falha → 800ms, 2ª → 2s, 3ª → 5s). */
const RECUOS_MS = [800, 2000, 5000]

/** No máximo 3 tentativas (original + 2 reenfileiradas) antes de desistir. */
const MAX_TENTATIVAS = 3

type Tarefa = {
  url: string
  tentativa: number
  /** id do setTimeout do recuo (para poder cancelar na limpeza). */
  timer: ReturnType<typeof setTimeout> | null
  /** Quem aguarda esta url (mesma thumb pedida por vários cartões baixa UMA vez). */
  esperando: Set<(erro?: Error) => void>
}

class FilaImagens {
  private emEspera = new Map<string, Tarefa>()
  private ativos = new Set<string>()
  private falhados = new Set<string>()
  private tentativaDe = new Map<string, number>()

  /** Baixa `url` respeitando a concorrência; resolve quando a thumb está em cache. */
  carregar(url: string): Promise<string> {
    if (!url) return Promise.reject(new Error('sem url de imagem'))
    if (this.falhados.has(url)) {
      // falha PRÓPRIA não é permanente: se a URL voltar a ser pedida num ciclo
      // posterior (ex.: após o cron migrar/corrigir a foto no servidor), tenta
      // de novo — uma tentativa a mais por rodada, nunca em cascata imediata.
      const tentativas = this.tentativaDe.get(url) ?? 0
      if (tentativas >= MAX_TENTATIVAS * 2) return Promise.reject(new Error('imagem falhou'))
      this.falhados.delete(url)
    }
    const existente = this.emEspera.get(url)
    if (existente)
      return new Promise((resolve, reject) => existente.esperando.add(esperar(resolve, reject)))
    if (this.ativos.has(url)) return Promise.resolve(url)
    const tarefa: Tarefa = {
      url,
      tentativa: this.tentativaDe.get(url) ?? 0,
      timer: null,
      esperando: new Set(),
    }
    this.emEspera.set(url, tarefa)
    this.agendar()
    return new Promise((resolve, reject) => tarefa.esperando.add(esperar(resolve, reject)))
  }

  /** Cancela o pedido de `url` (componente desmontou / navegação). */
  cancelar(url: string): void {
    const tarefa = this.emEspera.get(url)
    if (!tarefa) return
    if (tarefa.timer !== null) window.clearTimeout(tarefa.timer)
    this.emEspera.delete(url)
  }

  private agendar(): void {
    while (this.ativos.size < LIMITE_CONCORRENCIA) {
      const proxima = this.emEspera.values().next().value as Tarefa | undefined
      if (!proxima) return
      this.emEspera.delete(proxima.url)
      this.ativos.add(proxima.url)
      this.iniciar(proxima)
    }
  }

  private iniciar(tarefa: Tarefa): void {
    const imagem = new Image()
    imagem.decoding = 'async'
    const concluir = () => {
      this.ativos.delete(tarefa.url)
      this.falhados.delete(tarefa.url)
      for (const avisar of tarefa.esperando) avisar()
      tarefa.esperando.clear()
      this.agendar()
    }
    const reenfileirar = () => {
      this.ativos.delete(tarefa.url)
      tarefa.tentativa += 1
      this.tentativaDe.set(tarefa.url, tarefa.tentativa)
      if (tarefa.tentativa >= MAX_TENTATIVAS) {
        // desiste em silêncio: quem esperava fica com o placeholder
        this.falhados.add(tarefa.url)
        for (const avisar of tarefa.esperando) avisar(new Error('imagem falhou'))
        tarefa.esperando.clear()
        this.agendar()
        return
      }
      const recuo = RECUOS_MS[Math.min(tarefa.tentativa - 1, RECUOS_MS.length - 1)]
      tarefa.timer = setTimeout(() => {
        tarefa.timer = null
        this.emEspera.set(tarefa.url, tarefa)
        this.agendar()
      }, recuo)
      this.agendar()
    }
    imagem.onload = concluir
    imagem.onerror = reenfileirar
    imagem.src = tarefa.url
  }
}

/** Converte o aviso da fila em resolve/reject da promise do consumidor. */
const esperar =
  (resolver: (valor: string) => void, rejeitar: (erro: Error) => void) => (erro?: Error) =>
    erro ? rejeitar(erro) : resolver('')

/** Singleton — a mesma fila atende catálogo, admin e vendedor. */
export const filaImagens = new FilaImagens()
