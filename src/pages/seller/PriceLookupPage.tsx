import { useMemo, useState } from 'react'
import { Download, PackageSearch, Search } from 'lucide-react'
import { downloadTexto, escapaCsv, moeda, normaliza } from '@/lib/format'
import { EmbalagemBadges } from '@/components/EmbalagemBadges'
import { urlImagemProduto } from '@/lib/imagens-produto'
import { ImagemProdutoFila } from '@/components/ImagemProdutoFila'
import { useDadosVendedor } from '@/store/SolarStore'

export default function PriceLookupPage() {
  const { produtos } = useDadosVendedor()
  const [busca, setBusca] = useState('')
  const filtrados = useMemo(() => {
    const termo = normaliza(busca)
    return produtos
      .filter(
        (produto) =>
          !termo ||
          normaliza(`${produto.codigo} ${produto.descricao} ${produto.marca}`).includes(termo),
      )
      .slice(0, 100)
  }, [produtos, busca])
  const exportar = () => {
    const cabecalho =
      'codigo;descricao;marca;unidade;multiploVenda;qtdPorCaixa;qtdPorPallet;tabela1;tabela2;tabela3'
    const linhas = filtrados.map((produto) =>
      [
        produto.codigo,
        produto.descricao,
        produto.marca,
        produto.unidade,
        produto.multiploVenda,
        produto.quantidadePorCaixa ?? '',
        produto.quantidadePorPallet ?? '',
        ...([1, 2, 3] as const).map((tabela) =>
          produto.precos[tabela].toFixed(2).replace('.', ','),
        ),
      ]
        .map(escapaCsv)
        .join(';'),
    )
    downloadTexto(
      `\uFEFF${[cabecalho, ...linhas].join('\n')}`,
      'consulta-precos-solar.csv',
      'text/csv;charset=utf-8',
    )
  }
  return (
    <div className="mx-auto max-w-[1500px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-accent">
            Consulta comercial
          </p>
          <h1 className="mt-1 text-2xl font-bold text-brand sm:text-3xl">Preços por tabela</h1>
          <p className="mt-2 text-sm text-slate-500">
            Compare as três condições para o mesmo produto.
          </p>
        </div>
        <button
          onClick={exportar}
          className="flex items-center gap-2 rounded-lg border bg-white px-4 py-2.5 text-sm font-semibold text-brand hover:bg-slate-50"
        >
          <Download className="h-4 w-4" />
          Exportar preços visíveis
        </button>
      </div>
      <section className="mt-6">
        <div className="surface sticky top-16 z-20 p-4 shadow-md">
          <label htmlFor="busca-precos" className="sr-only">
            Buscar produto
          </label>
          <div className="relative">
            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              id="busca-precos"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Digite o código, descrição ou marca"
              className="h-12 w-full rounded-lg border bg-slate-50 pl-12 pr-4 focus:bg-white"
            />
          </div>
        </div>
        <div className="surface mt-5 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[930px] text-left text-sm">
              <thead className="bg-[#0F2A47] text-white">
                <tr>
                  <th className="px-5 py-4">Produto</th>
                  <th className="px-5 py-4">Marca</th>
                  <th className="px-5 py-4">Unidade / múltiplo</th>
                  <th className="px-5 py-4">Embalagem</th>
                  <th className="px-5 py-4 text-right">Tabela 1</th>
                  <th className="px-5 py-4 text-right">Tabela 2</th>
                  <th className="px-5 py-4 text-right">Tabela 3</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((produto) => (
                  <tr key={produto.codigo} className="border-t hover:bg-slate-50">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <ImagemProdutoFila
                          src={urlImagemProduto(produto, true)}
                          fallbackSrc={produto.imagem || undefined}
                          alt=""
                          className="h-12 w-12 flex-none rounded-lg border"
                        />
                        <div>
                          <p className="font-mono text-xs text-slate-400">{produto.codigo}</p>
                          <p className="max-w-md font-semibold text-slate-800">
                            {produto.descricao}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold">
                        {produto.marca}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-slate-600">
                      {produto.unidade} · {produto.multiploVenda}
                    </td>
                    <td className="px-5 py-4">
                      <EmbalagemBadges
                        className=""
                        quantidadePorCaixa={produto.quantidadePorCaixa}
                        quantidadePorPallet={produto.quantidadePorPallet}
                      />
                    </td>
                    {([1, 2, 3] as const).map((tabela) => (
                      <td key={tabela} className="px-5 py-4 text-right">
                        <span className="inline-flex rounded-lg bg-blue-50 px-3 py-2 font-bold tabular text-brand">
                          {moeda(produto.precos[tabela])}
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!filtrados.length && (
            <div className="py-16 text-center">
              <PackageSearch className="mx-auto h-10 w-10 text-slate-300" />
              <h2 className="mt-3 font-bold text-brand">Nenhum produto localizado</h2>
              <p className="mt-1 text-sm text-slate-500">Tente outro código ou descrição.</p>
            </div>
          )}
        </div>
      </section>
      <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs leading-5 text-blue-800">
        <strong>Dados comerciais protegidos:</strong> esta consulta e sua exportação contêm apenas
        identificação do produto, embalagem (caixa/palete) e os três preços de venda. Informações
        administrativas não fazem parte do objeto carregado nesta área.
      </div>
    </div>
  )
}
