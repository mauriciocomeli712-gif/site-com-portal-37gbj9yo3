import { useEffect, useId, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Loader2, X } from 'lucide-react'
import { garantirAuthPb, MENSAGEM_SESSAO_EXPIRADA } from '@/lib/pocketbase/auth'
import { listarTudo, mapearProduto } from '@/lib/pb-data'
import { normaliza } from '@/lib/format'
import { gravarCustos } from '@/lib/custos-gravacao'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/**
 * Importação em massa de CUSTOS por código do produto (CSV, separador ; ou ,
 * com cabeçalho flexível). Atualiza SOMENTE o campo custo via PATCH direto no
 * PocketBase — mesmo caminho do salvarCusto (garantirAuthPb antes, payload de
 * um campo): nunca cria produto nem toca nome/código/preço/grupos/ativo.
 */

type Etapa = 'arquivo' | 'confirmar' | 'executando' | 'resultado'

interface LinhaEncontrada {
  linha: number
  codigo: string
  custo: number
  /** Quantidades de embalagem opcionais: undefined = não informado na linha. */
  porCaixa?: number
  porPallet?: number
  idBanco: string
}
interface LinhaProblema {
  linha: number
  motivo: string
}
interface Analise {
  lidas: number
  encontradas: LinhaEncontrada[]
  naoEncontrados: string[]
  invalidas: LinhaProblema[]
}

interface RelatorioCusto extends Analise {
  atualizados: number
  errosGravacao: LinhaProblema[]
  /** Linhas que ainda receberam 429 após as tentativas: candidatas a "Tentar novamente". */
  reprocessar: LinhaEncontrada[]
  arquivo: string
}

interface Progresso {
  feitos: number
  total: number
}

interface ModalImportarCustosProps {
  onImportado: () => void
  onFechar: () => void
}

/** Chave de casamento de código: trim + minúsculas + sem zeros à esquerda. */
const chaveImport = (codigo: string): string => {
  const limpo = (codigo ?? '').trim().toLowerCase()
  return /^\d+$/.test(limpo) ? limpo.replace(/^0+(?=\d)/, '') : limpo
}

const escaparFiltro = (valor: string) => valor.replace(/\\/g, '\\\\').replace(/"/g, '\\"')

/**
 * Planilha modelo: cabeçalhos minúsculos (o leitor já casa "codigo" e "custo")
 * + 3 linhas de exemplo com custo no formato brasileiro. BOM UTF-8 para o
 * Excel abrir acentos corretamente; ponto-e-vírgula, que o Excel BR entende.
 */
const MODELO_CSV = [
  'codigo;custo;qtdPorCaixa;qtdPorPallet',
  '12345;45,90;24;;',
  '67890;1234,50;;48',
  '24680;89,99;10;2',
].join('\n')

/** Gera o CSV modelo no navegador (Blob + link de download), sem backend. */
const baixarModelo = () => {
  const blob = new Blob([`\uFEFF${MODELO_CSV}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'modelo-custos.csv'
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/**
 * Aceita "1234,56", "1234.56" e milhar brasileiro "1.234,56" / "1.234".
 * Com os dois separadores, o último é o decimal; só pontos em grupos de 3
 * dígitos é milhar ("1.234" = 1234); caso contrário o ponto é decimal.
 */
export const custoDoTexto = (valor: string): number => {
  const texto = valor.trim()
  if (!texto) return NaN
  let limpo = texto
  if (texto.includes(',')) {
    limpo =
      texto.lastIndexOf(',') > texto.lastIndexOf('.')
        ? texto.replace(/\./g, '').replace(/,/g, '.')
        : texto.replace(/,/g, '')
  } else if (texto.includes('.')) {
    const grupos = texto.split('.')
    const milhar = grupos.length > 1 && /^-?\d{1,3}(\.\d{3})+$/.test(texto)
    if (milhar) limpo = texto.replace(/\./g, '')
  }
  const resultado = Number(limpo)
  return Number.isFinite(resultado) ? resultado : NaN
}

/** Divide uma linha de CSV respeitando campos entre aspas (separador variável). */
const parsearLinha = (linha: string, separador: string): string[] => {
  const campos: string[] = []
  let atual = ''
  let dentro = false
  for (let i = 0; i < linha.length; i += 1) {
    const caractere = linha[i]
    if (dentro) {
      if (caractere === '"') {
        if (linha[i + 1] === '"') {
          atual += '"'
          i += 1
        } else {
          dentro = false
        }
      } else {
        atual += caractere
      }
    } else if (caractere === '"') {
      dentro = true
    } else if (caractere === separador) {
      campos.push(atual)
      atual = ''
    } else {
      atual += caractere
    }
  }
  campos.push(atual)
  return campos.map((campo) => campo.trim())
}

const ehColunaCodigo = (cabecalho: string): boolean => {
  const n = normaliza(cabecalho)
  return n === 'code' || n === 'cod' || n === 'sku' || n.includes('codigo')
}
const ehColunaCusto = (cabecalho: string): boolean => {
  const n = normaliza(cabecalho)
  return n === 'cost' || n.includes('custo')
}
const ehColunaPorCaixa = (cabecalho: string): boolean => normaliza(cabecalho) === 'qtdporcaixa'
const ehColunaPorPallet = (cabecalho: string): boolean => normaliza(cabecalho) === 'qtdporpallet'

/** Inteiro >= 0 a partir do texto do CSV; vazio/inválido = undefined. */
const quantidadeDaTexto = (valor: string): number | undefined => {
  if (!valor.trim()) return undefined
  const n = Math.trunc(Number(valor.replace(/\./g, '').replace(',', '.')))
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

const detectarSeparador = (texto: string): string => {
  const primeira = texto.split(/\r?\n/).find((l) => l.trim()) ?? ''
  const pv = (primeira.match(/;/g) ?? []).length
  const vg = (primeira.match(/,/g) ?? []).length
  return vg > pv ? ',' : ';'
}

export default function ModalImportarCustos({ onImportado, onFechar }: ModalImportarCustosProps) {
  const id = useId()
  const [etapa, setEtapa] = useState<Etapa>('arquivo')
  const [analise, setAnalise] = useState<Analise | null>(null)
  const [relatorio, setRelatorio] = useState<RelatorioCusto | null>(null)
  const [erro, setErro] = useState('')
  const [arquivoNome, setArquivoNome] = useState('')
  const [progresso, setProgresso] = useState<Progresso>({ feitos: 0, total: 0 })
  const arquivoRef = useRef<HTMLInputElement>(null)
  const executandoRef = useRef(false)

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null
    return () => anterior?.focus?.()
  }, [])
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && etapa !== 'executando') onFechar()
    }
    document.addEventListener('keydown', aoTeclar)
    return () => document.removeEventListener('keydown', aoTeclar)
  }, [etapa, onFechar])

  const aoFechar = () => {
    if (etapa === 'executando') return
    onFechar()
  }

  /** Lê o arquivo, casa os códigos contra o banco (uma busca paginada) e monta a análise. */
  const analisar = async (arquivo: File) => {
    setErro('')
    setRelatorio(null)
    if (!arquivo.name.toLowerCase().endsWith('.csv')) {
      setErro(
        'Use um arquivo CSV (UTF-8, separado por ponto e vírgula ou vírgula). No Excel, salve a planilha como "CSV UTF-8".',
      )
      return
    }
    setArquivoNome(arquivo.name)
    let texto: string
    try {
      texto = (await arquivo.text()).replace(/^\uFEFF/, '')
    } catch {
      setErro('Não foi possível ler o arquivo.')
      return
    }
    const separador = detectarSeparador(texto)
    const linhasBrutas = texto.split(/\r?\n/).filter((l) => l.trim())
    if (!linhasBrutas.length) {
      setErro('O arquivo está vazio.')
      return
    }
    const primeira = parsearLinha(linhasBrutas[0], separador)
    const idxCodigo = primeira.findIndex(ehColunaCodigo)
    const idxCusto = primeira.findIndex(ehColunaCusto)
    const temCabecalho = idxCodigo >= 0 && idxCusto >= 0
    const colCodigo = temCabecalho ? idxCodigo : 0
    const colCusto = temCabecalho ? idxCusto : 1
    const colCaixa = temCabecalho ? primeira.findIndex(ehColunaPorCaixa) : -1
    const colPallet = temCabecalho ? primeira.findIndex(ehColunaPorPallet) : -1

    let produtos
    try {
      // catálogo inteiro em uma varredura paginada (200/página) para montar o
      // mapa código → id: nada de um lookup por linha
      produtos = await listarTudo('produtos', mapearProduto, undefined, '-created')
    } catch (e) {
      setErro(
        `Falha ao consultar os produtos no banco: ${e instanceof Error ? e.message : 'erro desconhecido'}`,
      )
      return
    }
    const mapa = new Map<string, string>()
    for (const p of produtos) mapa.set(chaveImport(p.codigo), p.id)

    const encontradas: LinhaEncontrada[] = []
    const naoEncontrados: string[] = []
    const invalidas: LinhaProblema[] = []
    linhasBrutas.slice(temCabecalho ? 1 : 0).forEach((linha, i) => {
      const numeroLinha = i + (temCabecalho ? 2 : 1)
      const valores = parsearLinha(linha, separador)
      const codigo = (valores[colCodigo] ?? '').trim()
      if (!codigo) {
        invalidas.push({ linha: numeroLinha, motivo: 'Código vazio' })
        return
      }
      const custo = custoDoTexto((valores[colCusto] ?? '').trim())
      if (!Number.isFinite(custo) || custo <= 0) {
        invalidas.push({
          linha: numeroLinha,
          motivo: `Custo inválido ou vazio para o código ${codigo}`,
        })
        return
      }
      const idBanco = mapa.get(chaveImport(codigo))
      if (!idBanco) {
        naoEncontrados.push(codigo)
        return
      }
      encontradas.push({
        linha: numeroLinha,
        codigo,
        custo,
        porCaixa: colCaixa >= 0 ? quantidadeDaTexto(valores[colCaixa] ?? '') : undefined,
        porPallet: colPallet >= 0 ? quantidadeDaTexto(valores[colPallet] ?? '') : undefined,
        idBanco,
      })
    })
    setAnalise({
      lidas: linhasBrutas.length - (temCabecalho ? 1 : 0),
      encontradas,
      naoEncontrados,
      invalidas,
    })
    setEtapa('confirmar')
  }

  /**
   * Grava os custos em fila leve (2 por vez, pausa curta) com retentativa
   * exponencial em 429; devolve o resultado já no formato do relatório.
   */
  const gravar = async (itens: LinhaEncontrada[]) => {
    setProgresso({ feitos: 0, total: itens.length })
    setEtapa('executando')
    return gravarCustos(itens, (feitos, total) => setProgresso({ feitos, total }))
  }

  /** Executa: PATCH de campo único {custo} via fila, com sessão. */
  const executar = async () => {
    if (!analise || executandoRef.current || analise.encontradas.length === 0) return
    executandoRef.current = true
    setErro('')
    try {
      // sessão PocketBase antes do PATCH (PATCH anônimo devolve 404)
      await garantirAuthPb()
      const resultado = await gravar(analise.encontradas)
      if (resultado.atualizados.length > 0) onImportado()
      setRelatorio({
        ...analise,
        atualizados: resultado.atualizados.length,
        errosGravacao: resultado.falhas.map((f) => ({
          linha: f.item.linha,
          motivo: `${f.item.codigo} — ${f.motivo}`,
        })),
        reprocessar: resultado.falhas.filter((f) => f.limite).map((f) => f.item),
        arquivo: arquivoNome,
      })
      setEtapa('resultado')
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'erro desconhecido'
      setErro(msg === MENSAGEM_SESSAO_EXPIRADA ? msg : `Falha na importação: ${msg}`)
      setEtapa('confirmar')
    } finally {
      executandoRef.current = false
    }
  }

  /** Reprocessa só as linhas que ainda receberam 429 após as tentativas. */
  const tentarNovamente = async () => {
    if (!relatorio || executandoRef.current || relatorio.reprocessar.length === 0) return
    executandoRef.current = true
    setErro('')
    try {
      await garantirAuthPb()
      const reenviadas = new Set(relatorio.reprocessar.map((item) => item.linha))
      const resultado = await gravar(relatorio.reprocessar)
      if (resultado.atualizados.length > 0) onImportado()
      setRelatorio({
        ...relatorio,
        atualizados: relatorio.atualizados + resultado.atualizados.length,
        errosGravacao: [
          ...relatorio.errosGravacao.filter((e) => !reenviadas.has(e.linha)),
          ...resultado.falhas.map((f) => ({
            linha: f.item.linha,
            motivo: `${f.item.codigo} — ${f.motivo}`,
          })),
        ],
        reprocessar: resultado.falhas.filter((f) => f.limite).map((f) => f.item),
      })
      setEtapa('resultado')
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'erro desconhecido'
      setErro(msg === MENSAGEM_SESSAO_EXPIRADA ? msg : `Falha ao tentar novamente: ${msg}`)
      setEtapa('resultado')
    } finally {
      executandoRef.current = false
    }
  }

  const tituloId = `${id}-titulo`
  const listaNaoEncontrados = relatorio
    ? Array.from(new Set(relatorio.naoEncontrados)).slice(0, 20)
    : []

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        className="w-full max-w-xl rounded-lg bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={tituloId} className="text-lg font-bold text-brand">
            <FileSpreadsheet className="mr-2 inline h-5 w-5 text-accent" aria-hidden="true" />
            Importar custos
          </h2>
          <button
            onClick={aoFechar}
            aria-label="Fechar"
            disabled={etapa === 'executando'}
            className="rounded p-1 text-slate-500 hover:text-brand disabled:opacity-40"
            type="button"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {(etapa === 'arquivo' || etapa === 'confirmar') && (
          <div className="mt-3">
            <p className="text-sm text-slate-500">
              CSV com colunas de <strong>código</strong> e <strong>custo</strong>. O casamento é
              pelo código do produto e <strong>somente custo e embalagem</strong> são alterados —
              nada é criado. Cabeçalhos aceitos: codigo/código/code e custo/preço de custo/cost;
              opcionalmente qtdPorCaixa e qtdPorPallet (inteiro; vazio = não altera). Sem cabeçalho,
              1ª coluna = código, 2ª = custo.
            </p>
            <p className="mt-2 text-sm">
              <button
                type="button"
                onClick={baixarModelo}
                className="inline-flex items-center gap-1 rounded font-medium text-accent underline underline-offset-2 hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                Baixar planilha modelo
              </button>
              <span className="text-slate-500">
                {' '}
                — baixe, apague os exemplos e cole seus dados.
              </span>
            </p>
            {etapa === 'arquivo' && (
              <form
                noValidate
                className="mt-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  const arquivo = arquivoRef.current?.files?.[0]
                  if (arquivo) void analisar(arquivo)
                }}
              >
                <div className="space-y-1">
                  <Label htmlFor={`${id}-arquivo`}>Arquivo CSV</Label>
                  <Input
                    id={`${id}-arquivo`}
                    name="arquivo"
                    type="file"
                    accept=".csv,text/csv"
                    autoComplete="off"
                    autoFocus
                    ref={arquivoRef}
                  />
                </div>
                {erro && (
                  <p
                    role="alert"
                    className="mt-3 rounded border border-red-200 bg-red-50 p-3 text-xs text-red-700"
                  >
                    {erro}
                  </p>
                )}
                <div className="mt-5 flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={aoFechar}>
                    Cancelar
                  </Button>
                  <Button type="submit">Analisar arquivo</Button>
                </div>
              </form>
            )}
            {etapa === 'confirmar' && analise && (
              <div className="mt-4">
                <p role="status" className="text-sm text-slate-600">
                  <strong>{analise.lidas}</strong> linhas lidas de{' '}
                  <strong className="text-green-700">{analise.encontradas.length}</strong> para
                  atualizar ·{' '}
                  <strong className="text-amber-700">{analise.naoEncontrados.length}</strong> não
                  encontrados · <strong className="text-red-700">{analise.invalidas.length}</strong>{' '}
                  inválidas.
                </p>
                <div className="mt-3 max-h-56 overflow-y-auto rounded border">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-left uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Linha</th>
                        <th className="px-3 py-2">Código</th>
                        <th className="px-3 py-2 text-right">Novo custo</th>
                        <th className="px-3 py-2 text-right">Qtd. caixa</th>
                        <th className="px-3 py-2 text-right">Qtd. palete</th>
                        <th className="px-3 py-2">Situação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analise.encontradas.slice(0, 10).map((item) => (
                        <tr key={`ok-${item.linha}`} className="border-t">
                          <td className="px-3 py-2">{item.linha}</td>
                          <td className="px-3 py-2 font-bold text-brand">{item.codigo}</td>
                          <td className="px-3 py-2 text-right tabular">
                            {item.custo.toFixed(2).replace('.', ',')}
                          </td>
                          <td className="px-3 py-2 text-right tabular">{item.porCaixa ?? '—'}</td>
                          <td className="px-3 py-2 text-right tabular">{item.porPallet ?? '—'}</td>
                          <td className="px-3 py-2 text-green-700">atualizar</td>
                        </tr>
                      ))}
                      {analise.naoEncontrados.slice(0, 5).map((codigo, i) => (
                        <tr key={`nf-${i}`} className="border-t">
                          <td className="px-3 py-2">—</td>
                          <td className="px-3 py-2 text-slate-500">{codigo}</td>
                          <td className="px-3 py-2" />
                          <td className="px-3 py-2" />
                          <td className="px-3 py-2" />
                          <td className="px-3 py-2 text-amber-700">não encontrado</td>
                        </tr>
                      ))}
                      {analise.invalidas.slice(0, 5).map((item) => (
                        <tr key={`inv-${item.linha}`} className="border-t">
                          <td className="px-3 py-2">{item.linha}</td>
                          <td className="px-3 py-2 text-slate-500">—</td>
                          <td className="px-3 py-2" />
                          <td className="px-3 py-2" />
                          <td className="px-3 py-2" />
                          <td className="px-3 py-2 text-red-700">inválida: {item.motivo}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {erro && (
                  <p
                    role="alert"
                    className="mt-3 rounded border border-red-200 bg-red-50 p-3 text-xs text-red-700"
                  >
                    {erro}
                  </p>
                )}
                <div className="mt-5 flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={aoFechar}>
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void executar()}
                    disabled={analise.encontradas.length === 0}
                  >
                    {analise.encontradas.length === 0
                      ? 'Nada para atualizar'
                      : `Atualizar ${analise.encontradas.length} linha(s)`}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {etapa === 'executando' && (
          <div className="mt-6 flex items-center gap-3 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-accent" aria-hidden="true" />
            Gravando custos no banco… {progresso.feitos} de {progresso.total}
            (se o banco limitar as requisições, a linha é repetida automaticamente)
          </div>
        )}

        {etapa === 'resultado' && relatorio && (
          <div className="mt-4">
            <div role="status" className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-green-50 p-4">
                <strong className="text-2xl text-green-700">{relatorio.atualizados}</strong>
                <p className="text-xs text-green-700">custos atualizados</p>
              </div>
              <div className="rounded-lg bg-amber-50 p-4">
                <strong className="text-2xl text-amber-700">
                  {relatorio.naoEncontrados.length}
                </strong>
                <p className="text-xs text-amber-700">códigos não encontrados</p>
              </div>
              <div className="rounded-lg bg-red-50 p-4">
                <strong className="text-2xl text-red-700">
                  {relatorio.invalidas.length + relatorio.errosGravacao.length}
                </strong>
                <p className="text-xs text-red-700">linhas inválidas / erros</p>
              </div>
            </div>
            {listaNaoEncontrados.length > 0 && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
                <p className="text-xs font-bold uppercase text-amber-700">
                  Códigos não encontrados no catálogo
                  {relatorio.naoEncontrados.length > 20
                    ? ` (exibindo 20 de ${relatorio.naoEncontrados.length})`
                    : ''}
                </p>
                <p className="mt-2 text-xs text-amber-700">{listaNaoEncontrados.join(', ')}</p>
              </div>
            )}
            {relatorio.invalidas.length > 0 && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                <p className="text-xs font-bold uppercase text-red-700">Linhas inválidas</p>
                {relatorio.invalidas.slice(0, 20).map((item) => (
                  <p key={`${item.linha}-${item.motivo}`} className="mt-2 text-xs text-red-700">
                    Linha {item.linha}: {item.motivo}
                  </p>
                ))}
              </div>
            )}
            {relatorio.errosGravacao.length > 0 && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                <p className="flex items-center gap-2 text-xs font-bold uppercase text-red-700">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" /> Erros de gravação
                </p>
                {relatorio.errosGravacao.slice(0, 20).map((item) => (
                  <p key={`${item.linha}-${item.motivo}`} className="mt-2 text-xs text-red-700">
                    Linha {item.linha}: {item.motivo}
                  </p>
                ))}
              </div>
            )}
            {relatorio.reprocessar.length > 0 && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
                <p className="text-xs text-amber-800">
                  {relatorio.reprocessar.length} linha(s) continuaram recusadas pelo banco por
                  excesso de requisições. Aguarde alguns segundos e tente novamente só essas linhas.
                </p>
                <div className="mt-3 flex justify-end">
                  <Button type="button" variant="outline" onClick={() => void tentarNovamente()}>
                    Tentar novamente nas linhas que falharam
                  </Button>
                </div>
              </div>
            )}
            {erro && (
              <p
                role="alert"
                className="mt-3 rounded border border-red-200 bg-red-50 p-3 text-xs text-red-700"
              >
                {erro}
              </p>
            )}
            <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
              <CheckCircle2 className="h-4 w-4 text-green-600" aria-hidden="true" />
              A listagem de produtos já foi atualizada com os novos custos.
            </p>
            <div className="mt-5 flex justify-end">
              <Button type="button" onClick={aoFechar} autoFocus>
                Concluir
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
