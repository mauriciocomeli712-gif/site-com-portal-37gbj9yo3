import type {
  ComissaoDocumento,
  Documento,
  PoliticaComissao,
  SolarDatabase,
  Vendedor,
} from '@/types'
import { tabelaDoItem } from '@/lib/tabelaItem'

/** Subconjunto do banco exigido para calcular comissão (SolarData e SolarDatabase satisfazem). */
type BancoComissao = Pick<SolarDatabase, 'vendedores' | 'politicas' | 'gruposFilhos'>

export const calcularPreco = (custo: number, margemPercentual: number) => {
  const margem = margemPercentual / 100
  if (margem >= 1) return 0
  return Math.round((custo / (1 - margem)) * 100) / 100
}

export const calcularComissao = (
  banco: BancoComissao,
  documento: Documento,
  vendedorInformado?: Vendedor,
  politicaInformada?: PoliticaComissao,
): ComissaoDocumento => {
  const vendedor =
    vendedorInformado ?? banco.vendedores.find((item) => item.id === documento.vendedorId)
  const politica =
    politicaInformada ?? banco.politicas.find((item) => item.id === vendedor?.politicaComissaoId)
  const agora = new Date().toISOString()

  if (!vendedor || !politica) {
    return {
      politicaId: '',
      politicaNome: 'Política não localizada',
      modalidade: 'fixa_venda',
      vigenciaInicio: agora,
      linhas: [],
      total: 0,
      calculadaEm: agora,
      bloqueio: 'Vendedor ou política de comissão não localizado.',
    }
  }

  if (documento.tipo === 'bonificacao' && !vendedor.comissionaBonificacao) {
    return {
      politicaId: politica.id,
      politicaNome: politica.nome,
      modalidade: politica.tipo,
      vigenciaInicio: politica.vigenciaInicio,
      linhas: documento.itens.map((item) => ({
        codigo: item.codigo,
        produto: item.descricao,
        grupoFilho: item.grupoFilho,
        tabela: tabelaDoItem(item, documento.tabelaPreco),
        base: 0,
        percentual: 0,
        valor: 0,
      })),
      total: 0,
      calculadaEm: agora,
    }
  }

  const somaItens = documento.itens.reduce((soma, item) => soma + item.total, 0)
  const fatorGeral = somaItens > 0 ? documento.total / somaItens : 0
  let bloqueio: string | undefined

  const linhas = documento.itens.map((item) => {
    const base = Math.max(0, item.total * fatorGeral)
    const tabela = tabelaDoItem(item, documento.tabelaPreco)
    let percentual = 0

    if (politica.tipo === 'fixa_venda') percentual = politica.percentualFixo ?? 0
    if (politica.tipo === 'sobre_tabela') {
      // política por tabela: usa a tabela DAQUELE item
      percentual =
        tabela === 1
          ? (politica.percTabela1 ?? 0)
          : tabela === 2
            ? (politica.percTabela2 ?? 0)
            : (politica.percTabela3 ?? 0)
    }
    if (politica.tipo === 'sobre_grupo_filho') {
      if (!item.grupoFilho) {
        bloqueio = `O item ${item.codigo} — ${item.descricao} não possui Grupo Filho. Preencha o grupo antes de fechar o documento.`
      } else {
        const grupo = banco.gruposFilhos.find(
          (grupoItem) => grupoItem.nome === item.grupoFilho && grupoItem.ativo,
        )
        if (!grupo || grupo.percentualComissao === null) {
          bloqueio = `O Grupo Filho “${item.grupoFilho}” está sem comissão definida. O fechamento foi bloqueado.`
        } else {
          percentual = grupo.percentualComissao
        }
      }
    }

    return {
      codigo: item.codigo,
      produto: item.descricao,
      grupoFilho: item.grupoFilho,
      tabela,
      base,
      percentual,
      valor: Math.round(base * (percentual / 100) * 100) / 100,
    }
  })

  return {
    politicaId: politica.id,
    politicaNome: politica.nome,
    modalidade: politica.tipo,
    vigenciaInicio: politica.vigenciaInicio,
    linhas,
    total: Math.round(linhas.reduce((soma, item) => soma + item.valor, 0) * 100) / 100,
    calculadaEm: agora,
    bloqueio,
  }
}

export const comissaoDoDocumento = (banco: BancoComissao, documento: Documento) =>
  documento.comissaoSnapshot ?? calcularComissao(banco, documento)
