import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, ChevronRight, MessageSquareText, Send } from 'lucide-react'
import { mascaraDocumento, mascaraTelefone, somenteDigitos } from '@/lib/format'
import { useSolar } from '@/store/SolarStore'

export default function LeadPage() {
  const { criarLead, banco } = useSolar()
  const [parametros] = useSearchParams()
  const codigoProduto = parametros.get('produto') ?? ''
  const produto = banco.produtos.find((item) => item.codigo === codigoProduto)
  const [sucesso, setSucesso] = useState(false)
  const [erro, setErro] = useState('')
  const [formulario, setFormulario] = useState({
    nome: '',
    empresa: '',
    cnpjCpf: '',
    telefone: '',
    email: '',
    mensagem: produto ? `Tenho interesse no produto ${produto.codigo} — ${produto.descricao}.` : '',
    produtoCodigo: codigoProduto,
  })
  const alterar = (campo: keyof typeof formulario, valor: string) =>
    setFormulario((atual) => ({ ...atual, [campo]: valor }))
  const enviar = (evento: React.FormEvent) => {
    evento.preventDefault()
    setErro('')
    const documento = somenteDigitos(formulario.cnpjCpf)
    if (formulario.nome.trim().length < 3 || formulario.empresa.trim().length < 2)
      return setErro('Preencha seu nome e a empresa para continuar.')
    if (![11, 14].includes(documento.length))
      return setErro('Informe um CPF ou CNPJ válido, com 11 ou 14 dígitos.')
    if (somenteDigitos(formulario.telefone).length < 10)
      return setErro('Informe um telefone ou WhatsApp válido.')
    if (!/^\S+@\S+\.\S+$/.test(formulario.email)) return setErro('Informe um e-mail válido.')
    criarLead(formulario)
    setSucesso(true)
  }
  if (sucesso)
    return (
      <div className="mx-auto max-w-2xl px-4 py-20">
        <div className="surface p-8 text-center sm:p-12">
          <CheckCircle2 className="mx-auto h-14 w-14 text-green-600" />
          <h1 className="mt-5 text-2xl font-bold text-brand">Solicitação recebida</h1>
          <p className="mt-3 text-slate-600">
            Obrigado, {formulario.nome}. Seu contato foi registrado e já está visível para nossa
            equipe comercial.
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
                className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Empresa *
              <input
                value={formulario.empresa}
                onChange={(e) => alterar('empresa', e.target.value)}
                required
                className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
              />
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
                className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Telefone / WhatsApp *
              <input
                value={formulario.telefone}
                onChange={(e) => alterar('telefone', mascaraTelefone(e.target.value))}
                inputMode="tel"
                placeholder="(00) 00000-0000"
                className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
              />
            </label>
          </div>
          <label className="block text-sm font-semibold text-slate-700">
            E-mail *
            <input
              value={formulario.email}
              onChange={(e) => alterar('email', e.target.value)}
              type="email"
              placeholder="voce@empresa.com.br"
              className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
            />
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
          <button className="btn-accent flex w-full items-center justify-center gap-2 rounded-lg py-3.5 font-bold">
            <Send className="h-4 w-4" />
            Enviar solicitação
          </button>
          <p className="text-center text-xs text-slate-400">
            Ao enviar, você autoriza o contato da equipe Solar sobre esta solicitação.
          </p>
        </form>
      </div>
    </div>
  )
}
