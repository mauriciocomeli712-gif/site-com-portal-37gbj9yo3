import { mascaraCep, mascaraDocumento, mascaraTelefone } from '@/lib/format'
import type { Cliente, CondicaoPagamento, Vendedor } from '@/types'

/** Rótulos dos campos do cliente, compartilhados entre admin e vendedor. */
export const CAMPOS_CLIENTE = [
  'fantasia',
  'razaoSocial',
  'cnpjCpf',
  'email',
  'whatsapp',
  'endereco',
  'numero',
  'bairro',
  'cidade',
  'uf',
  'cep',
  'regiao',
  'condicaoPagamentoId',
  'nomeComprador',
  'nomeDono',
  'observacoes',
] as const

export type CampoCliente = (typeof CAMPOS_CLIENTE)[number]

const ROTULOS: Record<CampoCliente, string> = {
  fantasia: 'Nome fantasia',
  razaoSocial: 'Razão social',
  cnpjCpf: 'CNPJ/CPF',
  email: 'E-mail',
  whatsapp: 'WhatsApp',
  endereco: 'Endereço',
  numero: 'Número',
  bairro: 'Bairro',
  cidade: 'Cidade',
  uf: 'UF',
  cep: 'CEP',
  regiao: 'Região',
  condicaoPagamentoId: 'Condição de pagamento padrão',
  nomeComprador: 'Nome do comprador',
  nomeDono: 'Nome do dono',
  observacoes: 'Observações',
}

const LARGOS: CampoCliente[] = ['razaoSocial', 'endereco', 'observacoes']

interface FormularioClienteProps {
  cliente: Cliente
  onChange: (cliente: Cliente) => void
  condicoes: CondicaoPagamento[]
  vendedores: Vendedor[]
  /** Quando informado, o vendedor principal vem travado no vendedor logado. */
  travarVendedor?: boolean
}

/**
 * Formulário de cadastro de cliente, reaproveitado pelo painel admin e pela
 * área do vendedor. Não grava nada por si: apenas edita o objeto recebido.
 */
export function FormularioCliente({
  cliente,
  onChange,
  condicoes,
  vendedores,
  travarVendedor = false,
}: FormularioClienteProps) {
  const campoTexto = (campo: CampoCliente, valor: string) => {
    let texto = valor
    if (campo === 'cnpjCpf') texto = mascaraDocumento(valor)
    if (campo === 'whatsapp') texto = mascaraTelefone(valor)
    if (campo === 'cep') texto = mascaraCep(valor)
    if (campo === 'uf') texto = valor.toUpperCase().slice(0, 2)
    if (campo === 'email') texto = valor.trim()
    onChange({ ...cliente, [campo]: texto })
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {CAMPOS_CLIENTE.map((campo) => {
        const rotulo = ROTULOS[campo]
        const largo = LARGOS.includes(campo)
        if (campo === 'condicaoPagamentoId') {
          return (
            <label key={campo} className="text-sm font-semibold">
              {rotulo}
              <select
                value={cliente.condicaoPagamentoId ?? ''}
                onChange={(e) => onChange({ ...cliente, condicaoPagamentoId: e.target.value })}
                className="mt-2 h-11 w-full rounded-lg border bg-white px-3 font-normal"
              >
                <option value="">Selecione...</option>
                {condicoes.map((condicao) => (
                  <option key={condicao.id} value={condicao.id}>
                    {condicao.nome}
                  </option>
                ))}
              </select>
            </label>
          )
        }
        if (campo === 'observacoes') {
          return (
            <label key={campo} className={`text-sm font-semibold ${largo ? 'sm:col-span-2' : ''}`}>
              {rotulo}
              <textarea
                value={cliente.observacoes ?? ''}
                onChange={(e) => onChange({ ...cliente, observacoes: e.target.value })}
                rows={3}
                className="mt-2 w-full rounded-lg border p-3 font-normal"
              />
            </label>
          )
        }
        void travarVendedor
        return (
          <label key={campo} className={`text-sm font-semibold ${largo ? 'sm:col-span-2' : ''}`}>
            {rotulo}
            <input
              value={String(cliente[campo as keyof Cliente] ?? '')}
              onChange={(e) => campoTexto(campo, e.target.value)}
              className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
            />
          </label>
        )
      })}
    </div>
  )
}
