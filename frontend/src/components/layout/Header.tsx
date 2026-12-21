import { CircleHelp } from 'lucide-react'
import { useEffect, useState } from 'react'

interface HeaderProps {
  onOpenGuide: () => void
}

function Header({ onOpenGuide }: HeaderProps) {
  const [isScrolled, setIsScrolled] = useState(
    () => typeof window !== 'undefined' && window.scrollY > 4,
  )

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 4)
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <header
      className={`sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur-md transition-shadow duration-200 ${
        isScrolled ? 'shadow-[0_1px_10px_rgba(17,17,17,0.06)]' : ''
      }`}
    >
      <div className="max-w-[1180px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <img
            src="/favicon.svg"
            alt=""
            aria-hidden="true"
            className="w-7 h-7 sm:w-8 sm:h-8 shrink-0"
          />
          <h1 className="text-base sm:text-lg font-bold tracking-tight text-ink leading-tight truncate">
            Seguimiento estudiantil
          </h1>
        </div>

        <button
          id="open-guide-btn"
          type="button"
          onClick={onOpenGuide}
          className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 py-1.5 sm:px-3.5 sm:py-1.5 rounded-lg border border-line bg-surface text-xs font-medium text-muted hover:text-ink hover:border-ink transition cursor-pointer whitespace-nowrap shrink-0"
        >
          <CircleHelp size={15} strokeWidth={2} className="shrink-0" />
          <span>Guía del panel</span>
        </button>
      </div>
    </header>
  )
}

export default Header
