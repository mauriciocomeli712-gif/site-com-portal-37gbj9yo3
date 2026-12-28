import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, ChevronRight, MessageSquareText, Send } from 'lucide-react'
import { mascaraDocumento, mascaraTelefone, somenteDigitos } from '@/lib/format'
import { useSolar } from '@/store/SolarStore'

type CamposErro = Partial<
  Record<'nome' | 'empresa' | 'cnpjCpf' | 'contato' | 'telefone' | 'email', string>
>

/** Dígitos verificadores (módulo 11) de CPF (11 dígitos) e CNPJ (14 dígitos). */
export function cpfCnpjValido(valor: string): boolean {
  const digitos = somenteDigitos(valor)
  if (digitos.length !== 11 && digitos.length !== 14) return false
  const calcular = (base: string, pesos: number[]): number => {
    const soma = base.split('').reduce((total, digito, i) => total + Number(digito) * pesos[i], 0)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  if (digitos.length === 11) {
    const base = digitos.slice(0, 9)
    const dv1 = calcular(base, [10, 9, 8, 7, 6, 5, 4, 3, 2])
    const dv2 = calcular(base + dv1, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2])
    return digitos === base + dv1 + dv2
  }
  const base = digitos.slice(0, 12)
  const dv1 = calcular(base, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  const dv2 = calcular(base + dv1, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  return digitos === base + dv1 + dv2
}

export default function LeadPage() {
  const { criarLead, banco } = useSolar()
  const [parametros] = useSearchParams()
  const codigoProduto = parametros.get('produto') ?? ''
  const produto = banco.produtos.find((item) => item.codigo === codigoProduto)
  const [sucesso, setSucesso] = useState(false)
  const [nomeEnviado, setNomeEnviado] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [errosCampo, setErrosCampo] = useState<CamposErro>({})
  const montarFormulario = () => ({
    nome: '',
    empresa: '',
    cnpjCpf: '',
    telefone: '',
    email: '',
    mensagem: produto ? `Tenho interesse no produto ${produto.codigo} — ${produto.descricao}.` : '',
    produtoCodigo: codigoProduto,
  })
  const [formulario, setFormulario] = useState(montarFormulario)
  // honeypot anti-spam: campo fora da tela, invisível para humanos — bots de
  // formulário preenchem tudo. Se vier preenchido, descarta silenciosamente.
  const [honeypot, setHoneypot] = useState('')
  const alterar = (campo: keyof typeof formulario, valor: string) =>
    setFormulario((atual) => ({ ...atual, [campo]: valor }))
  const enviar = async (evento: React.FormEvent) => {
    evento.preventDefault()
    if (enviando) return
    setErro('')
    if (honeypot.trim() !== '') {
      // mensagem IGUAL ao sucesso real; nenhum registro é criado em leads
      setNomeEnviado(formulario.nome.trim())
      setFormulario(montarFormulario())
      setSucesso(true)
      return
    }
    const nome = formulario.nome.trim()
    const email = formulario.email.trim()
    const telefoneDigitos = somenteDigitos(formulario.telefone)
    const novosErros: CamposErro = {}
    if (!nome) novosErros.nome = 'Informe seu nome para continuar.'
    const empresa = formulario.empresa.trim()
    if (!empresa) novosErros.empresa = 'Informe o nome da empresa.'
    if (!cpfCnpjValido(formulario.cnpjCpf)) novosErros.cnpjCpf = 'CPF ou CNPJ inválido'
    if (!telefoneDigitos && !email) {
      novosErros.contato = 'Informe um telefone/WhatsApp ou um e-mail para contato.'
    } else {
      if (telefoneDigitos && telefoneDigitos.length < 10)
        novosErros.telefone = 'Informe um telefone ou WhatsApp válido, com DDD.'
      if (email && !/^\S+@\S+\.\S+$/.test(email)) novosErros.email = 'Informe um e-mail válido.'
    }
    setErrosCampo(novosErros)
    if (Object.keys(novosErros).length > 0) return
    setEnviando(true)
    try {
      await criarLead({
        nome,
        empresa: formulario.empresa.trim(),
        cnpjCpf: formulario.cnpjCpf,
        telefone: formulario.telefone,
        email,
        mensagem: formulario.mensagem,
        produtoCodigo: formulario.produtoCodigo,
      })
      // só chega aqui com a gravação confirmada pelo backend
      setNomeEnviado(nome)
      setFormulario(montarFormulario())
      setErrosCampo({})
      setSucesso(true)
    } catch {
      setErro(
        'Não foi possível enviar sua solicitação agora. Tente novamente ou fale com a gente pelo WhatsApp.',
      )
    } finally {
      setEnviando(false)
    }
  }
  if (sucesso)
    return (
      <div className="mx-auto max-w-2xl px-4 py-20">
        <div className="surface p-8 text-center sm:p-12">
          <CheckCircle2 className="mx-auto h-14 w-14 text-green-600" />
          <h1 className="mt-5 text-2xl font-bold text-brand">Solicitação recebida</h1>
          <p className="mt-3 text-slate-600">
            Obrigado, {nomeEnviado}. Seu contato foi registrado e já está visível para nossa equipe
            comercial.
          </p>
          <Link to="/" className="btn-accent mt-7 inline-flex rounded-lg px-5 py-3 font-bold">
            Voltar para a página inicial
          </Link>
        </div>
      </div>
    )
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 lg:px-8">
      <nav className="mb-7 flex items-center gap-2 text-xs text-slate-500">
        <Link to="/">Início</Link>
        <ChevronRight className="h-3 w-3" />
        <span>Solicitar orçamento</span>
      </nav>
      <div className="grid overflow-hidden rounded-lg border bg-white shadow-sm lg:grid-cols-[.8fr_1.2fr]">
        <div className="brand-primary p-8 text-white sm:p-10">
          <MessageSquareText className="h-10 w-10 text-orange-400" />
          <h1 className="mt-6 text-3xl font-bold">Vamos conversar sobre sua necessidade?</h1>
          <p className="mt-4 leading-7 text-slate-300">
            Envie seus dados e um vendedor especializado entrará em contato. Esta solicitação não
            envolve valores ou compromisso comercial.
          </p>
          <div className="mt-8 space-y-4 border-t border-white/15 pt-7 text-sm text-slate-300">
            <p>
              <strong className="text-white">Atendimento:</strong>
              <br />
              Segunda a sexta, das 8h às 18h
            </p>
            <p>
              <strong className="text-white">Telefone:</strong>
              <br />
              {banco.configuracoes.telefones}
            </p>
            <p>
              <strong className="text-white">E-mail:</strong>
              <br />
              {banco.configuracoes.emailGestor}
            </p>
          </div>
        </div>
        <form onSubmit={enviar} className="space-y-5 p-6 sm:p-10" noValidate>
          {/* honeypot: fora da tela (posicionamento absoluto), não display:none */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden"
          >
            <label htmlFor="website">Website</label>
            <input
              id="website"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </div>
          <div>
            <h2 className="text-xl font-bold text-brand">Seus dados</h2>
            <p className="mt-1 text-sm text-slate-500">
              Todos os campos indicados são necessários para o atendimento.
            </p>
          </div>
          {erro && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {erro}
            </div>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">
              Nome completo *
              <input
                value={formulario.nome}
                onChange={(e) => alterar('nome', e.target.value)}
                required
                aria-invalid={errosCampo.nome ? true : undefined}
                aria-describedby={errosCampo.nome ? 'erro-nome' : undefined}
                className={`mt-2 h-11 w-full rounded-lg border px-3 font-normal ${errosCampo.nome ? 'border-red-500' : ''}`}
              />
              {errosCampo.nome && (
                <span id="erro-nome" className="mt-1 block text-xs font-normal text-red-600">
                  {errosCampo.nome}
                </span>
              )}
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Empresa *
              <input
                value={formulario.empresa}
                onChange={(e) => alterar('empresa', e.target.value)}
                required
                aria-invalid={errosCampo.empresa ? true : undefined}
                aria-describedby={errosCampo.empresa ? 'erro-empresa' : undefined}
                className={`mt-2 h-11 w-full rounded-lg border px-3 font-normal ${errosCampo.empresa ? 'border-red-500' : ''}`}
              />
              {errosCampo.empresa && (
                <span id="erro-empresa" className="mt-1 block text-xs font-normal text-red-600">
                  {errosCampo.empresa}
                </span>
              )}
            </label>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">
              CNPJ ou CPF *
              <input
                value={formulario.cnpjCpf}
                onChange={(e) => alterar('cnpjCpf', mascaraDocumento(e.target.value))}
                inputMode="numeric"
                placeholder="00.000.000/0000-00"
                aria-invalid={errosCampo.cnpjCpf ? true : undefined}
                aria-describedby={errosCampo.cnpjCpf ? 'erro-cnpjCpf' : undefined}
                className={`mt-2 h-11 w-full rounded-lg border px-3 font-normal ${errosCampo.cnpjCpf ? 'border-red-500' : ''}`}
              />
              {errosCampo.cnpjCpf && (
                <span id="erro-cnpjCpf" className="mt-1 block text-xs font-normal text-red-600">
                  {errosCampo.cnpjCpf}
                </span>
              )}
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Telefone / WhatsApp *
              <input
                value={formulario.telefone}
                onChange={(e) => alterar('telefone', mascaraTelefone(e.target.value))}
                inputMode="tel"
                placeholder="(00) 00000-0000"
                aria-invalid={errosCampo.contato || errosCampo.telefone ? true : undefined}
                aria-describedby={
                  errosCampo.contato
                    ? 'erro-contato'
                    : errosCampo.telefone
                      ? 'erro-telefone'
                      : undefined
                }
                className={`mt-2 h-11 w-full rounded-lg border px-3 font-normal ${errosCampo.contato || errosCampo.telefone ? 'border-red-500' : ''}`}
              />
              {errosCampo.contato && (
                <span id="erro-contato" className="mt-1 block text-xs font-normal text-red-600">
                  {errosCampo.contato}
                </span>
              )}
              {errosCampo.telefone && (
                <span id="erro-telefone" className="mt-1 block text-xs font-normal text-red-600">
                  {errosCampo.telefone}
                </span>
              )}
            </label>
          </div>
          <label className="block text-sm font-semibold text-slate-700">
            E-mail *
            <input
              value={formulario.email}
              onChange={(e) => alterar('email', e.target.value)}
              type="email"
              placeholder="voce@empresa.com.br"
              aria-invalid={errosCampo.email ? true : undefined}
              aria-describedby={errosCampo.email ? 'erro-email' : undefined}
              className={`mt-2 h-11 w-full rounded-lg border px-3 font-normal ${errosCampo.email ? 'border-red-500' : ''}`}
            />
            {errosCampo.email && (
              <span id="erro-email" className="mt-1 block text-xs font-normal text-red-600">
                {errosCampo.email}
              </span>
            )}
          </label>
          {produto && (
            <div className="rounded-lg border bg-slate-50 p-4 text-sm">
              <span className="font-semibold text-brand">Produto relacionado:</span>{' '}
              {produto.codigo} — {produto.descricao}
            </div>
          )}
          <label className="block text-sm font-semibold text-slate-700">
            Conte um pouco sobre sua necessidade
            <textarea
              value={formulario.mensagem}
              onChange={(e) => alterar('mensagem', e.target.value)}
              rows={5}
              className="mt-2 w-full rounded-lg border p-3 font-normal"
            />
          </label>
          <button
            type="submit"
            disabled={enviando}
            aria-busy={enviando}
            className="btn-accent flex w-full items-center justify-center gap-2 rounded-lg py-3.5 font-bold disabled:cursor-not-allowed disabled:opacity-70"
          >
            <Send className="h-4 w-4" />
            {enviando ? 'Enviando solicitação…' : 'Enviar solicitação'}
          </button>
          <p className="text-center text-xs text-slate-400">
            Ao enviar, você autoriza o contato da equipe Solar sobre esta solicitação.
          </p>
        </form>
      </div>
    </div>
  )
}
