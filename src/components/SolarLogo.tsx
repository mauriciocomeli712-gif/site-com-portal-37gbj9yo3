import { cn } from '@/lib/utils'

interface SolarLogoProps {
  className?: string
  src?: string
  claro?: boolean
}

/**
 * Logo do portal. Com logo enviada (src), a imagem entra num contêiner de
 * ALTURA controlada e largura automática — a proporção real do arquivo é
 * preservada (o chamador passa só a altura, ex. "h-12"; nunca larguras fixas,
 * que espremem logos de proporção diferente). Com claro=true, a imagem enviada
 * recebe um cartão branco arredondado (mesmo tratamento do PDF): logos escuras
 * continuam legíveis sobre fundo azul/escuro. O fallback SVG é inalterado.
 *
 * A imagem é limitada pela CAIXA DE CONTEÚDO do contêiner (max-h/max-w), nunca
 * por h-full + overflow-hidden: com padding no cartão, h-full resolve contra a
 * altura TOTAL do chip e a imagem transborda o conteúdo, sendo decapitada pelo
 * overflow (topo do telhado/laterais cortados — bug da v0.0.42). Sem clip,
 * object-contain + max-h/max-w mantêm a logo sempre inteira e proporcional.
 */
export function SolarLogo({ className = 'h-14 w-auto', src, claro = false }: SolarLogoProps) {
  if (src) {
    return (
      <span
        className={cn(
          'inline-flex max-w-full items-center justify-center',
          claro && 'rounded-lg bg-white p-2 shadow-sm',
          className,
        )}
      >
        <img
          src={src}
          alt="Solar Atacado da Construção"
          className="h-auto w-auto min-w-0 max-h-full max-w-full object-contain"
        />
      </span>
    )
  }

  return (
    <svg
      viewBox="0 0 720 280"
      role="img"
      aria-label="Solar Atacado da Construção"
      className={className}
    >
      <path d="M278 102V67L475 0l198 80v55L475 55 278 137Z" fill="#EA580C" />
      <text
        x="40"
        y="220"
        fill={claro ? '#FFFFFF' : '#3A3A3A'}
        fontFamily="Inter, Arial, sans-serif"
        fontSize="158"
        fontWeight="900"
        letterSpacing="-8"
      >
        SOLAR
      </text>
      <text
        x="160"
        y="270"
        fill={claro ? '#E2E8F0' : '#3A3A3A'}
        fontFamily="Inter, Arial, sans-serif"
        fontSize="31"
        fontWeight="700"
        letterSpacing="1"
      >
        ATACADO DA CONSTRUÇÃO
      </text>
    </svg>
  )
}
