import { useState } from 'react'
import { Building2, Pencil, Plus, Search } from 'lucide-react'
import { FormularioCliente } from '@/components/FormularioCliente'
import { normaliza } from '@/lib/format'
import { checarClienteDuplicado } from '@/lib/duplicidade'
import { mensagemErro, useDadosVendedor, useSolar } from '@/store/SolarStore'
import { useColecoes } from '@/store/use-colecoes'
import type { Cliente } from '@/types'

const clienteVazio = (vendedorId: string): Cliente => ({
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
  vendedorPrincipal: vendedorId,
  whatsapp: '',
  nomeComprador: '',
  nomeDono: '',
  email: '',
  condicaoPagamentoId: '',
  observacoes: '',
  cadastradoPor: 'vendedor',
})

export default function SellerClientsPage() {
  const dados = useDadosVendedor()
  const { banco, atualizarBanco } = useSolar()
  // carteira do vendedor vem da coleção de clientes (sob demanda)
  useColecoes(['clientes'])
  const [busca, setBusca] = useState('')
  const [edicao, setEdicao] = useState<Cliente | null>(null)
  const [erro, setErro] = useState('')

  if (!dados.vendedor) return null

  const termo = normaliza(busca)
  const clientes = dados.clientes.filter(
    (c) =>
      !termo ||
      normaliza(`${c.codigo} ${c.fantasia} ${c.razaoSocial} ${c.cnpjCpf}`).includes(termo),
  )

  const proximoCodigo = () => {
    const existentes = new Set(banco.clientes.map((c) => c.codigo))
    let numero = 1
    while (existentes.has(`C${String(numero).padStart(3, '0')}`)) numero += 1
    return `C${String(numero).padStart(3, '0')}`
  }

  const salvar = async () => {
    setErro('')
    if (!edicao) return
    if (!edicao.fantasia.trim()) return setErro('Informe o nome fantasia do cliente.')
    if (!edicao.cnpjCpf.trim()) return setErro('Informe o CNPJ/CPF do cliente.')
    if (!edicao.vendedorPrincipal) return setErro('Selecione o vendedor principal do cliente.')
    // anti-duplicidade: consulta direto no banco por CNPJ/CPF (só dígitos),
    // bloqueando quando OUTRO cliente já usa o mesmo documento
    setErro('Verificando duplicidade do CNPJ/CPF…')
    const docDuplicado = await checarClienteDuplicado(edicao.cnpjCpf, edicao.id)
    if (docDuplicado) {
      setErro(`Já existe um cliente com o CNPJ/CPF ${edicao.cnpjCpf.trim()}.`)
      return
    }
    setErro('')
    try {
      await atualizarBanco((rascunho) => {
        const indice = rascunho.clientes.findIndex((c) => c.codigo === edicao.codigo)
        if (indice >= 0) rascunho.clientes[indice] = { ...edicao, cadastradoPor: 'vendedor' }
        else
          rascunho.clientes.unshift({
            ...edicao,
            codigo: edicao.codigo || proximoCodigo(),
            cadastradoPor: 'vendedor',
            cadastradoPorNome: dados.vendedor!.nome,
            cadastradoEm: new Date().toISOString(),
          })
      })
    } catch (e) {
      setErro(mensagemErro(e))
      return
    }
    setEdicao(null)
  }

  return (
    <div className="mx-auto max-w-[1200px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-accent">Área comercial</p>
          <h1 className="mt-1 text-2xl font-bold text-brand sm:text-3xl">Meus clientes</h1>
          <p className="mt-2 text-sm text-slate-500">
            Consulte, cadastre e mantenha atualizados os clientes da sua carteira.
          </p>
        </div>
        <button
          onClick={() => {
            setErro('')
            setEdicao(clienteVazio(dados.vendedor!.id))
          }}
          className="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold"
        >
          <Plus className="h-4 w-4" />
          Novo cliente
        </button>
      </div>

      {erro && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {erro}
        </div>
      )}

      <section className="surface mt-5 p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por código, nome, razão social ou CNPJ/CPF"
            className="h-11 w-full rounded-lg border pl-10 pr-3 text-sm"
          />
        </div>
      </section>

      <section className="surface mt-5 overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3">Documento</th>
              <th className="px-4 py-3">Localidade</th>
              <th className="px-4 py-3">Contato</th>
              <th className="px-4 py-3">Origem</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {clientes.map((c) => (
              <tr key={c.codigo} className="border-t hover:bg-slate-50">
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
                <td className="px-4 py-3">{c.whatsapp}</td>
                <td className="px-4 py-3 text-xs">
                  {c.cadastradoPor === 'vendedor' ? (
                    <span className="rounded-full bg-blue-50 px-2 py-1 font-semibold text-blue-700">
                      Cadastrado por mim
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-500">
                      Base Solar
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => {
                      setErro('')
                      setEdicao({ ...c })
                    }}
                    className="rounded border p-2"
                    title="Editar cliente"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!clientes.length && (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <Building2 className="h-8 w-8 text-slate-300" />
            <div>
              <p className="font-bold text-brand">
                {busca ? 'Nenhum cliente encontrado' : 'Nenhum cliente na sua carteira'}
              </p>
              <p className="text-sm text-slate-500">
                {busca
                  ? 'Ajuste a busca e tente novamente.'
                  : 'Cadastre o primeiro cliente para começar a emitir orçamentos.'}
              </p>
            </div>
            {!busca && (
              <button
                onClick={() => {
                  setErro('')
                  setEdicao(clienteVazio(dados.vendedor!.id))
                }}
                className="btn-accent rounded-lg px-4 py-2 text-sm font-bold"
              >
                Novo cliente
              </button>
            )}
          </div>
        )}
      </section>

      {edicao && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="w-full max-w-3xl rounded-lg bg-white p-6">
            <h2 className="text-xl font-bold text-brand">
              {edicao.codigo && banco.clientes.some((c) => c.codigo === edicao.codigo)
                ? 'Editar cliente'
                : 'Novo cliente'}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              O cliente fica disponível imediatamente na emissão de orçamentos.
            </p>
            <div className="mt-5 max-h-[65vh] overflow-y-auto pr-2">
              <FormularioCliente
                cliente={edicao}
                onChange={setEdicao}
                condicoes={dados.condicoes}
                vendedores={dados.vendedor ? [dados.vendedor] : []}
              />
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setEdicao(null)} className="rounded-lg border px-4 py-2">
                Cancelar
              </button>
              <button
                onClick={() => void salvar()}
                className="btn-accent rounded-lg px-5 py-2 font-bold"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
