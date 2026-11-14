interface SolarLogoProps {
  className?: string
  src?: string
  claro?: boolean
}

export function SolarLogo({ className = 'h-14 w-auto', src, claro = false }: SolarLogoProps) {
  if (src) {
    return (
      <img src={src} alt="Solar Atacado da Construção" className={`${className} object-contain`} />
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
