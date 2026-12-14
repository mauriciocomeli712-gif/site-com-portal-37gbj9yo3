import { useRef, useState } from 'react'
import { Download, Eye, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react'
import { AdminPage } from '@/components/AdminPage'
import { ErroTela } from '@/components/ErroTela'
import { ListaCarregando, ListaErro } from '@/components/EstadoDados'
import { FormularioCliente } from '@/components/FormularioCliente'
import { dataBR, downloadTexto, escapaCsv, moeda, normaliza } from '@/lib/format'
import { checarClienteDuplicado } from '@/lib/duplicidade'
import { mensagemErro, useSolar } from '@/store/SolarStore'
import { useColecoes } from '@/store/use-colecoes'
import type { Cliente } from '@/types'

const vazio: Cliente = {
  id: '',
  codigo: '',
  fantasia: '',
  razaoSocial: '',
  cnpjCpf: '',
  endereco: '',
  numero: '',
  bairro: '',
  cidade: '',
  uf: '',
  cep: '',
  regiao: '',
  vendedorPrincipal: '',
  whatsapp: '',
  nomeComprador: '',
  nomeDono: '',
  email: '',
  condicaoPagamentoId: '',
  observacoes: '',
  cadastradoPor: 'admin',
}
const CAB =
  'codigo;fantasia;razaoSocial;cnpjCpf;endereco;numero;bairro;cidade;uf;cep;regiao;vendedorPrincipal;whatsapp;nomeComprador;nomeDono'
export default function AdminClientsPage() {
  const { banco, atualizarBanco } = useSolar()
  // mensagemLista: string de erro da LISTA (useColecoes) — não sombrear o
  // mensagemErro(e) do SolarStore, que é função usada nos catch do formulário
  const { status, mensagemErro: mensagemLista, tentarNovamente } = useColecoes(['clientes'])
  const [busca, setBusca] = useState('')
  const [regiao, setRegiao] = useState('')
  const [uf, setUf] = useState('')
  const [vendedor, setVendedor] = useState('')
  const [edicao, setEdicao] = useState<Cliente | null>(null)
  const [historico, setHistorico] = useState<Cliente | null>(null)
  const [relatorio, setRelatorio] = useState('')
  const [erroForm, setErroForm] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  const clientes = banco.clientes.filter(
    (c) =>
      (!busca || normaliza(`${c.codigo} ${c.fantasia} ${c.cnpjCpf}`).includes(normaliza(busca))) &&
      (!regiao || c.regiao === regiao) &&
      (!uf || c.uf === uf) &&
      (!vendedor || c.vendedorPrincipal === vendedor),
  )
  const proximoCodigo = () => {
    const existentes = new Set(banco.clientes.map((c) => c.codigo))
    let numero = 1
    while (existentes.has(`C${String(numero).padStart(3, '0')}`)) numero += 1
    return `C${String(numero).padStart(3, '0')}`
  }
  const salvarFormulario = async (cliente: Cliente) => {
    setErroForm('')
    if (!cliente.fantasia.trim()) return setErroForm('Informe o nome fantasia do cliente.')
    if (!cliente.vendedorPrincipal) return setErroForm('Selecione o vendedor principal do cliente.')
    // anti-duplicidade: consulta direto no banco por CNPJ/CPF (só dígitos),
    // bloqueando quando OUTRO cliente já usa o mesmo documento
    const documentoCliente = cliente.cnpjCpf.trim()
    if (documentoCliente) {
      setErroForm('Verificando duplicidade do CNPJ/CPF…')
      const docDuplicado = await checarClienteDuplicado(documentoCliente, cliente.id)
      if (docDuplicado) {
        setErroForm(`Já existe um cliente com o CNPJ/CPF ${documentoCliente}.`)
        return
      }
    }
    setErroForm('')
    const codigo = cliente.codigo || proximoCodigo()
    try {
      await atualizarBanco((r) => {
        const i = r.clientes.findIndex((c) => c.codigo === codigo)
        const registro = { ...cliente, codigo }
        if (i >= 0) r.clientes[i] = registro
        else r.clientes.unshift(registro)
      })
    } catch (e) {
      setErroForm(mensagemErro(e))
      return
    }
    setEdicao(null)
  }
  const excluir = async (c: Cliente) => {
    if (banco.documentos.some((d) => d.clienteId === c.codigo))
      return alert('Cliente possui documentos e não pode ser excluído.')
    if (!window.confirm(`Excluir ${c.fantasia}?`)) return
    try {
      await atualizarBanco((r) => {
        r.clientes = r.clientes.filter((x) => x.codigo !== c.codigo)
      })
      alert(`${c.fantasia} excluído.`)
    } catch (e) {
      alert(mensagemErro(e))
    }
  }
  const exportar = () =>
    downloadTexto(
      `\uFEFF${[
        CAB,
        ...banco.clientes.map((c) =>
          CAB.split(';')
            .map((k) => escapaCsv(c[k as keyof Cliente]))
            .join(';'),
        ),
      ].join('\n')}`,
      'clientes-solar.csv',
      'text/csv;charset=utf-8',
    )
  const importar = async (arquivo: File) => {
    const texto = (await arquivo.text()).replace(/^\uFEFF/, '')
    const linhas = texto.split(/\r?\n/).filter(Boolean)
    if (linhas.shift()?.trim() !== CAB) {
      setRelatorio(`Cabeçalho inválido. Use: ${CAB}`)
      return
    }
    let criados = 0,
      atualizados = 0,
      erros = 0
    const novos: Cliente[] = []
    linhas.forEach((linha) => {
      const valores = linha.split(';')
      const obj = Object.fromEntries(
        CAB.split(';').map((k, i) => [k, valores[i]?.trim() ?? '']),
      ) as unknown as Cliente
      if (!obj.codigo || !obj.fantasia || !obj.vendedorPrincipal) {
        erros++
        return
      }
      if (banco.clientes.some((c) => c.codigo === obj.codigo)) atualizados += 1
      else criados += 1
      novos.push(obj)
    })
    atualizarBanco((r) =>
      novos.forEach((c) => {
        const i = r.clientes.findIndex((x) => x.codigo === c.codigo)
        if (i >= 0) r.clientes[i] = c
        else r.clientes.push(c)
      }),
    )
    setRelatorio(`${criados} criado(s), ${atualizados} atualizado(s), ${erros} erro(s).`)
    if (ref.current) ref.current.value = ''
  }
  return (
    <AdminPage
      titulo="Clientes"
      subtitulo="Carteiras, filtros regionais, importação por código e histórico de compras."
      acao={
        <div className="flex gap-2">
          <button
            onClick={exportar}
            className="rounded-lg border bg-white p-2.5 text-brand"
            title="Exportar"
          >
            <Download className="h-4 w-4" />
          </button>
          <label
            className="cursor-pointer rounded-lg border bg-white p-2.5 text-brand"
            title="Importar"
          >
            <Upload className="h-4 w-4" />
            <input
              ref={ref}
              type="file"
              accept=".csv"
              className="sr-only"
              onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])}
            />
          </label>
          <button
            onClick={() => setEdicao({ ...vazio })}
            className="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold"
          >
            <Plus className="h-4 w-4" />
            Novo cliente
          </button>
        </div>
      }
    >
      {relatorio && (
        <div className="mb-4 rounded-lg border bg-white px-4 py-3 text-sm">
          Importação: {relatorio}
        </div>
      )}
      <section className="surface p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Código, fantasia ou documento"
              className="h-11 w-full rounded-lg border pl-10 pr-3 text-sm"
            />
          </div>
          <select
            value={regiao}
            onChange={(e) => setRegiao(e.target.value)}
            className="h-11 rounded-lg border bg-white px-3 text-sm"
          >
            <option value="">Todas as regiões</option>
            {Array.from(new Set(banco.clientes.map((c) => c.regiao))).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select
            value={uf}
            onChange={(e) => setUf(e.target.value)}
            className="h-11 rounded-lg border bg-white px-3 text-sm"
          >
            <option value="">Todas as UFs</option>
            {Array.from(new Set(banco.clientes.map((c) => c.uf))).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select
            value={vendedor}
            onChange={(e) => setVendedor(e.target.value)}
            className="h-11 rounded-lg border bg-white px-3 text-sm"
          >
            <option value="">Todos os vendedores</option>
            {banco.vendedores.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nome}
              </option>
            ))}
          </select>
        </div>
      </section>
      {status !== 'pronto' && (
        <div className="mt-5">
          {status === 'carregando' ? (
            <ListaCarregando linhas={8} />
          ) : (
            <ListaErro mensagem={mensagemLista} tentarNovamente={tentarNovamente} />
          )}
        </div>
      )}
      {status === 'pronto' && (
        <ErroTela onTentarNovamente={tentarNovamente}>
          <section className="surface mt-5 overflow-x-auto">
            <table className="w-full min-w-[1140px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Documento</th>
                  <th className="px-4 py-3">Localidade</th>
                  <th className="px-4 py-3">Região</th>
                  <th className="px-4 py-3">Vendedor</th>
                  <th className="px-4 py-3">Contato</th>
                  <th className="px-4 py-3">Origem</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {clientes.map((c) => (
                  <tr key={c.codigo} className="border-t">
                    <td className="px-4 py-3">
                      <strong className="text-brand">
                        {c.codigo} · {c.fantasia}
                      </strong>
                      <p className="text-xs text-slate-400">{c.razaoSocial}</p>
                    </td>
                    <td className="px-4 py-3">{c.cnpjCpf}</td>
                    <td className="px-4 py-3">
                      {c.cidade}/{c.uf}
                    </td>
                    <td className="px-4 py-3">{c.regiao}</td>
                    <td className="px-4 py-3">
                      {banco.vendedores.find((v) => v.id === c.vendedorPrincipal)?.nome}
                    </td>
                    <td className="px-4 py-3">{c.whatsapp}</td>
                    <td className="px-4 py-3 text-xs">
                      {c.cadastradoPor === 'vendedor' ? (
                        <span className="rounded-full bg-blue-50 px-2 py-1 font-semibold text-blue-700">
                          Cadastrado por vendedor
                          {c.cadastradoPorNome ? ` · ${c.cadastradoPorNome}` : ''}
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-500">
                          Base Solar
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => setHistorico(c)}
                          className="rounded border p-2"
                          title="Histórico"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => setEdicao(c)} className="rounded border p-2">
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => excluir(c)}
                          className="rounded border p-2 text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </ErroTela>
      )}
      {edicao && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="w-full max-w-3xl rounded-lg bg-white p-6">
            <h2 className="text-xl font-bold text-brand">Cadastro do cliente</h2>
            {erroForm && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {erroForm}
              </div>
            )}
            <div className="mt-5 max-h-[65vh] overflow-y-auto pr-2">
              <FormularioCliente
                cliente={edicao}
                onChange={setEdicao}
                condicoes={banco.condicoes.filter((c) => c.ativo)}
                vendedores={banco.vendedores}
              />
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setEdicao(null)} className="rounded-lg border px-4 py-2">
                Cancelar
              </button>
              <button
                onClick={() => void salvarFormulario(edicao)}
                className="btn-accent rounded-lg px-5 py-2 font-bold"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
      {historico && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-2xl rounded-lg bg-white p-6">
            <h2 className="text-xl font-bold text-brand">Histórico · {historico.fantasia}</h2>
            <div className="mt-4 max-h-96 divide-y overflow-y-auto">
              {banco.documentos
                .filter((d) => d.clienteId === historico.codigo)
                .filter((d) => {
                  // registro malformado: pula com aviso no console em vez de crashar o modal
                  if (!d?.id) {
                    console.warn('[Clientes] documento malformado ignorado no histórico:', d)
                    return false
                  }
                  return true
                })
                .map((d) => (
                  <div key={d.id} className="flex justify-between py-3 text-sm">
                    <span>
                      <strong>{d.numero ?? '—'}</strong> · {d.status ?? '—'}
                      <br />
                      <small>{dataBR(d.dataCriacao ?? 0)}</small>
                    </span>
                    <strong>{moeda(Number(d.total) || 0)}</strong>
                  </div>
                ))}
              {!banco.documentos.some((d) => d.clienteId === historico.codigo) && (
                <p className="py-8 text-center text-sm text-slate-400">Sem compras registradas.</p>
              )}
            </div>
            <button
              onClick={() => setHistorico(null)}
              className="mt-5 w-full rounded-lg border py-2 font-bold"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </AdminPage>
  )
}
