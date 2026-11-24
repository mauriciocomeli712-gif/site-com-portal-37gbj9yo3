import { useRef, useState } from 'react'
import { ImageUp, Loader2, X } from 'lucide-react'
import { mensagemErro, useSolar } from '@/store/SolarStore'

interface Props {
  grupoId: string
  grupoNome: string
  imagemUrl?: string
  /** 'escuro': sobre header azul (Grupo Pai); 'claro': sobre linha branca (Grupo Filho). */
  tema?: 'escuro' | 'claro'
}

const LIMITE_BYTES = 2_000_000
const MIME_IMAGEM = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp']

/**
 * Quadro de imagem de um grupo (campo file `imagem`): o quadrado abre o seletor
 * de arquivo e o "✕" remove. Validação de tipo/tamanho no cliente, erros amigáveis.
 */
export function GrupoImagemUploader({ grupoId, grupoNome, imagemUrl, tema = 'escuro' }: Props) {
  const { salvarImagemGrupo } = useSolar()
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const aplicar = async (arquivo: File | null) => {
    setErro('')
    setEnviando(true)
    try {
      await salvarImagemGrupo(grupoId, arquivo)
    } catch (e) {
      setErro(mensagemErro(e))
    } finally {
      setEnviando(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const escolher = (arquivo: File | undefined) => {
    if (!arquivo) return
    if (!MIME_IMAGEM.includes(arquivo.type)) {
      setErro('Escolha uma imagem PNG, JPG, WEBP ou SVG.')
      if (inputRef.current) inputRef.current.value = ''
      return
    }
    if (arquivo.size > LIMITE_BYTES) {
      setErro('A imagem deve ter no máximo 2 MB.')
      if (inputRef.current) inputRef.current.value = ''
      return
    }
    void aplicar(arquivo)
  }

  return (
    <div className="flex items-center gap-2">
      <div className="relative shrink-0">
        <label
          className={`grid h-12 w-12 cursor-pointer place-items-center overflow-hidden rounded-md border transition ${
            tema === 'escuro'
              ? 'border-white/40 bg-white/10 hover:bg-white/20 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-white'
              : 'border-slate-300 bg-slate-50 hover:bg-slate-100 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--brand-accent)]'
          } ${enviando ? 'pointer-events-none opacity-60' : ''}`}
          title={imagemUrl ? 'Trocar imagem do grupo' : 'Adicionar imagem ao grupo'}
        >
          {enviando ? (
            <Loader2
              className={`h-5 w-5 animate-spin ${tema === 'escuro' ? 'text-white' : 'text-brand'}`}
              aria-hidden="true"
            />
          ) : imagemUrl ? (
            <img
              src={imagemUrl}
              alt={`Imagem do grupo ${grupoNome}`}
              width={48}
              height={48}
              className="h-12 w-12 object-cover"
              loading="lazy"
            />
          ) : (
            <ImageUp
              className={`h-5 w-5 ${tema === 'escuro' ? 'text-white/80' : 'text-slate-400'}`}
              aria-hidden="true"
            />
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/svg+xml,image/webp"
            aria-label={`Imagem do grupo ${grupoNome}`}
            className="sr-only"
            disabled={enviando}
            onChange={(e) => escolher(e.target.files?.[0])}
          />
        </label>
        {imagemUrl && !enviando && (
          <button
            type="button"
            onClick={() => void aplicar(null)}
            aria-label={`Remover imagem do grupo ${grupoNome}`}
            title="Remover imagem"
            className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-red-600 text-white shadow hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
      {erro && (
        <p
          role="alert"
          className={`max-w-[150px] text-[10px] leading-tight ${tema === 'escuro' ? 'text-red-200' : 'text-red-600'}`}
        >
          {erro}
        </p>
      )}
    </div>
  )
}
