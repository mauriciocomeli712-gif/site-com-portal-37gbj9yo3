import { useEffect, useId, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Loader2, X } from 'lucide-react'
import { garantirAuthPb, MENSAGEM_SESSAO_EXPIRADA } from '@/lib/pocketbase/auth'
import {
  gravarCondicoes,
  rotuloModoPlanilha,
  type CondicaoGravavel,
} from '@/lib/condicoes-gravacao'
import { chaveFiltro, normaliza } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { CondicaoPagamento } from '@/types'

/**
 * Importação em massa de CONDIÇÕES DE PAGAMENTO (CSV UTF-8, separador ; ou ,,
 * cabeçalho flexível) — mesmo fluxo do importador de custos: prévia antes de
 * gravar, gravação em fila com retentativa ante "Too Many Requests", progresso
 * "X de Y" e relatório final. O casamento é pelo NOME da condição (chave
 * normalizada, tolerante a espaços/caixa/acento): nome existente → atualiza
 * prazo/acréscimo/modo/situação; nome novo → cria. Nunca duplica.
 *
 * O app não lê .xlsx: a planilha do Excel deve ser salva como "CSV UTF-8".
 */

type Etapa = 'arquivo' | 'confirmar' | 'executando' | 'resultado'

interface LinhaCondicao extends CondicaoGravavel {
  /** 'criar' quando o nome não existe no banco; 'atualizar' quando existe. */
  acao: 'criar' | 'atualizar'
}

interface Analise {
  lidas: number
  linhas: LinhaCondicao[]
  invalidas: LinhaProblema[]
  repetidas: LinhaProblema[]
}

interface LinhaProblema {
  linha: number
  motivo: string
}

interface RelatorioCondicoes {
  criadas: number
  atualizadas: number
  invalidas: LinhaProblema[]
  errosGravacao: LinhaProblema[]
  /** Linhas que ainda receberam 429 após as tentativas: candidatas a "Tentar novamente". */
  reprocessar: LinhaCondicao[]
}

interface Progresso {
  feitos: number
  total: number
}

interface ModalImportarCondicoesProps {
  condicoes: CondicaoPagamento[]
  onImportado: () => void
  onFechar: () => void
}

/**
 * Planilha modelo: cabeçalhos minúsculos (o leitor casa variações) + exemplos
 * com acréscimo no formato brasileiro. BOM UTF-8 + ponto-e-vírgula — abre direto
 * no Excel BR; para devolver, "Salvar como → CSV UTF-8".
 */
const MODELO_CSV = [
  'nome;prazo;acrescimo;modo;situacao',
  'Cartão 2x;30;1,5;fixo;ativo',
  'Boleto 30/60/90;90;2,09;mensal;ativo',
  'À vista;0;;fixo;ativo',
].join('\n')

const baixarModelo = () => {
  const blob = new Blob([`\uFEFF${MODELO_CSV}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'modelo-condicoes-pagamento.csv'
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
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

const detectarSeparador = (texto: string): string => {
  const primeira = texto.split(/\r?\n/).find((l) => l.trim()) ?? ''
  const pv = (primeira.match(/;/g) ?? []).length
  const vg = (primeira.match(/,/g) ?? []).length
  return vg > pv ? ',' : ';'
}

/** Cabeçalhos aceitos por coluna (comparação sem acento/caixa, por contenção). */
const colunaNome = (cabecalho: string): boolean => {
  const n = normaliza(cabecalho)
  return n === 'condicao' || n === 'descricao' || n.includes('nome') || n.includes('condicao')
}
const colunaPrazo = (cabecalho: string): boolean => {
  const n = normaliza(cabecalho)
  return n.includes('prazo') || n.includes('dias')
}
const colunaAcrescimo = (cabecalho: string): boolean => {
  const n = normaliza(cabecalho)
  return n.includes('acrescimo') || n.includes('percentual')
}
const colunaModo = (cabecalho: string): boolean => normaliza(cabecalho).includes('modo')
const colunaSituacao = (cabecalho: string): boolean => {
  const n = normaliza(cabecalho)
  return n.includes('situacao') || n.includes('status') || n === 'ativo'
}

/**
 * Acréscimo da planilha → número (vírgula decimal aceita): "2,09" → 2.09,
 * "1.234,56" → 1234.56. Vazio → 0. Inválido ou negativo → null.
 */
const acrescimoDoTexto = (valor: string): number | null => {
  const limpo = valor.trim().replace(/\s/g, '')
  if (!limpo) return 0
  if (!/^[\d.,]+$/.test(limpo)) return null
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo
  const v = Number(normalizado)
  return Number.isFinite(v) && v >= 0 ? v : null
}

/** Modo da planilha: "mensal"/"Mensal"/"MENSAL" → mensal; vazio/qualquer outro → fixo. */
const modoDoTexto = (valor: string): 'fixo' | 'mensal' =>
  normaliza(valor) === 'mensal' ? 'mensal' : 'fixo'

/** Situação: "inativa"/"inativo"/"não"/"nao"/"false" → inativa; vazio/resto → ativa. */
const ativoDoTexto = (valor: string): boolean => {
  const n = normaliza(valor)
  return !(n === 'inativo' || n === 'inativa' || n === 'nao' || n === 'false')
}

/** Prazo em dias: inteiro >= 0; vazio/inválido → null. */
const prazoDoTexto = (valor: string): number | null => {
  const limpo = valor.trim()
  if (!limpo) return null
  const v = Number(limpo.replace(',', '.'))
  return Number.isInteger(v) && v >= 0 ? v : null
}

export default function ModalImportarCondicoes({
  condicoes,
  onImportado,
  onFechar,
}: ModalImportarCondicoesProps) {
  const id = useId()
  const [etapa, setEtapa] = useState<Etapa>('arquivo')
  const [analise, setAnalise] = useState<Analise | null>(null)
  const [relatorio, setRelatorio] = useState<RelatorioCondicoes | null>(null)
  const [erro, setErro] = useState('')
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

  /** Lê o arquivo, valida as linhas e casa cada nome contra o banco. */
  const analisar = async (arquivo: File) => {
    setErro('')
    setRelatorio(null)
    if (!arquivo.name.toLowerCase().endsWith('.csv')) {
      setErro(
        'O app lê apenas CSV. No Excel, use "Salvar como" e escolha o tipo "CSV UTF-8" — a planilha .xlsx não é lida aqui.',
      )
      return
    }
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
    const idxNome = primeira.findIndex(colunaNome)
    const idxPrazo = primeira.findIndex(colunaPrazo)
    const idxAcrescimo = primeira.findIndex(colunaAcrescimo)
    const idxModo = primeira.findIndex(colunaModo)
    const idxSituacao = primeira.findIndex(colunaSituacao)
    const temCabecalho = idxNome >= 0 && idxPrazo >= 0
    if (!temCabecalho) {
      setErro(
        'Cabeçalho não reconhecido: informe as colunas "nome" e "prazo" na primeira linha (use a planilha modelo como base).',
      )
      return
    }

    // mapa nome normalizado → id do registro: casamento por NOME, nunca duplica
    const mapa = new Map<string, string>()
    for (const c of condicoes) mapa.set(chaveFiltro(c.nome), c.id)

    const linhas: LinhaCondicao[] = []
    const invalidas: LinhaProblema[] = []
    const vistas = new Map<string, number>() // chave nome → linha já vista no arquivo
    linhasBrutas.slice(1).forEach((linha, i) => {
      const numeroLinha = i + 2
      const valores = parsearLinha(linha, separador)
      const nome = (valores[idxNome] ?? '').trim().replace(/\s+/g, ' ')
      if (!nome) {
        invalidas.push({ linha: numeroLinha, motivo: 'Nome vazio' })
        return
      }
      const chave = chaveFiltro(nome)
      const prazoTexto = (valores[idxPrazo] ?? '').trim()
      const prazoDias = prazoDoTexto(prazoTexto)
      if (prazoDias == null) {
        invalidas.push({
          linha: numeroLinha,
          motivo: `Prazo inválido ou vazio para "${nome}" (use dias, ex.: 30)`,
        })
        return
      }
      const acrescimoPercentual = acrescimoDoTexto(valores[idxAcrescimo] ?? '')
      if (acrescimoPercentual == null) {
        invalidas.push({
          linha: numeroLinha,
          motivo: `Acréscimo inválido para "${nome}" (use números com vírgula, ex.: 2,09)`,
        })
        return
      }
      if (vistas.has(chave)) {
        invalidas.push({
          linha: numeroLinha,
          motivo: `"${nome}" repetida na planilha (já na linha ${vistas.get(chave)}) — apenas a primeira é importada`,
        })
        return
      }
      vistas.set(chave, numeroLinha)
      const idBanco = mapa.get(chave)
      linhas.push({
        linha: numeroLinha,
        nome,
        prazoDias,
        acrescimoPercentual,
        acrescimoModo: modoDoTexto(valores[idxModo] ?? ''),
        ativo: idxSituacao >= 0 ? ativoDoTexto(valores[idxSituacao] ?? '') : true,
        acao: idBanco ? 'atualizar' : 'criar',
        idBanco,
      })
    })

    if (linhas.length === 0 && invalidas.length === 0) {
      setErro('Nenhuma linha de dados encontrada (só há cabeçalho?).')
      return
    }
    setAnalise({ lidas: linhasBrutas.length - 1, linhas, invalidas, repetidas: [] })
    setEtapa('confirmar')
  }

  /** Grava em fila (2 por vez, pausa curta) com retentativa exponencial em 429. */
  const gravar = async (itens: LinhaCondicao[]) => {
    setProgresso({ feitos: 0, total: itens.length })
    setEtapa('executando')
    return gravarCondicoes(itens, (feitos, total) => setProgresso({ feitos, total }))
  }

  /** Executa: create/update por nome via fila, com sessão de serviço. */
  const executar = async () => {
    if (!analise || executandoRef.current || analise.linhas.length === 0) return
    executandoRef.current = true
    setErro('')
    try {
      // sessão PocketBase antes da primeira escrita (anônima devolve 404) —
      // a fila também revalida/renova antes de cada gravação (ver condicoes-gravacao)
      await garantirAuthPb()
      const resultado = await gravar(analise.linhas)
      if (resultado.criadas.length + resultado.atualizadas.length > 0) onImportado()
      setRelatorio({
        criadas: resultado.criadas.length,
        atualizadas: resultado.atualizadas.length,
        invalidas: analise.invalidas,
        errosGravacao: resultado.falhas.map((f) => ({
          linha: f.item.linha,
          motivo: `${f.item.nome} — ${f.motivo}`,
        })),
        reprocessar: resultado.falhas.filter((f) => f.limite).map((f) => f.item),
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
      if (resultado.criadas.length + resultado.atualizadas.length > 0) onImportado()
      setRelatorio({
        criadas: relatorio.criadas + resultado.criadas.length,
        atualizadas: relatorio.atualizadas + resultado.atualizadas.length,
        invalidas: relatorio.invalidas,
        errosGravacao: [
          ...relatorio.errosGravacao.filter((e) => !reenviadas.has(e.linha)),
          ...resultado.falhas.map((f) => ({
            linha: f.item.linha,
            motivo: `${f.item.nome} — ${f.motivo}`,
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
  const paraCriar = analise?.linhas.filter((l) => l.acao === 'criar') ?? []
  const paraAtualizar = analise?.linhas.filter((l) => l.acao === 'atualizar') ?? []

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
            Importar condições de pagamento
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
              Planilha em <strong>CSV UTF-8</strong> (separado por ponto e vírgula ou vírgula). O
              app não lê .xlsx: no Excel, use "Salvar como" → tipo <strong>"CSV UTF-8"</strong>. O
              casamento é pelo <strong>nome</strong> da condição: nome existente é atualizado, nome
              novo é criado — nada é duplicado. Cabeçalhos aceitos: <strong>nome</strong>
              /condicao/descricao · <strong>prazo</strong>/dias · <strong>acrescimo</strong>
              /percentual (vírgula decimal, ex.: 2,09) · <strong>modo</strong> (fixo ou mensal;
              vazio = fixo) · <strong>situacao</strong> (ativo/inativo; vazio = ativo).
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
                — baixe, apague os exemplos e cole suas condições.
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
                  <strong>{analise.lidas}</strong> linhas lidas ·{' '}
                  <strong className="text-green-700">{paraCriar.length}</strong> novas ·{' '}
                  <strong className="text-blue-700">{paraAtualizar.length}</strong> para atualizar ·{' '}
                  <strong className="text-red-700">{analise.invalidas.length}</strong> inválidas.
                </p>
                <div className="mt-3 max-h-56 overflow-y-auto rounded border">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-left uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Linha</th>
                        <th className="px-3 py-2">Nome</th>
                        <th className="px-3 py-2 text-right">Prazo</th>
                        <th className="px-3 py-2 text-right">Acréscimo</th>
                        <th className="px-3 py-2">Situação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analise.linhas.slice(0, 10).map((item) => (
                        <tr key={`ok-${item.linha}`} className="border-t">
                          <td className="px-3 py-2">{item.linha}</td>
                          <td className="px-3 py-2 font-bold text-brand">{item.nome}</td>
                          <td className="px-3 py-2 text-right tabular">{item.prazoDias}</td>
                          <td className="px-3 py-2 text-right tabular">
                            {item.acrescimoPercentual
                              ? `${item.acrescimoPercentual.toFixed(2).replace('.', ',')}% ${item.acrescimoModo === 'mensal' ? 'ao mês' : 'fixo'}`
                              : '—'}
                          </td>
                          <td
                            className={`px-3 py-2 ${item.acao === 'criar' ? 'text-green-700' : 'text-blue-700'}`}
                          >
                            {item.acao === 'criar' ? 'criar' : 'atualizar'}
                          </td>
                        </tr>
                      ))}
                      {analise.invalidas.slice(0, 5).map((item) => (
                        <tr key={`inv-${item.linha}`} className="border-t">
                          <td className="px-3 py-2">{item.linha}</td>
                          <td className="px-3 py-2 text-slate-500">—</td>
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
                    disabled={analise.linhas.length === 0}
                  >
                    {analise.linhas.length === 0
                      ? 'Nada para importar'
                      : `Importar ${analise.linhas.length} condição(ões)`}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {etapa === 'executando' && (
          <div className="mt-6 flex items-center gap-3 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-accent" aria-hidden="true" />
            Gravando condições no banco… {progresso.feitos} de {progresso.total}
            (se o banco limitar as requisições, a linha é repetida automaticamente)
          </div>
        )}

        {etapa === 'resultado' && relatorio && (
          <div className="mt-4">
            <div role="status" className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-green-50 p-4">
                <strong className="text-2xl text-green-700">{relatorio.criadas}</strong>
                <p className="text-xs text-green-700">condições criadas</p>
              </div>
              <div className="rounded-lg bg-blue-50 p-4">
                <strong className="text-2xl text-blue-700">{relatorio.atualizadas}</strong>
                <p className="text-xs text-blue-700">condições atualizadas</p>
              </div>
              <div className="rounded-lg bg-red-50 p-4">
                <strong className="text-2xl text-red-700">
                  {relatorio.invalidas.length + relatorio.errosGravacao.length}
                </strong>
                <p className="text-xs text-red-700">linhas inválidas / erros</p>
              </div>
            </div>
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
              A listagem de condições já foi atualizada.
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
