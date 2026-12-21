import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

export interface FilterSelectOption<T extends string | number> {
  value: T
  label: string
}

interface FilterSelectProps<T extends string | number> {
  id?: string
  ariaLabel: string
  value: T
  options: FilterSelectOption<T>[]
  onChange: (value: T) => void
  className?: string
  align?: 'left' | 'right'
}

export function FilterSelect<T extends string | number>({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  className = '',
  align = 'left',
}: FilterSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!isOpen) return

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [isOpen])

  const selectedOption = options.find((option) => option.value === value)

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((current) => !current)}
        className={`w-full inline-flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border bg-surface text-xs font-medium text-ink transition cursor-pointer ${
          isOpen ? 'border-ink' : 'border-line hover:border-muted'
        }`}
      >
        <span className="truncate">{selectedOption?.label ?? ''}</span>
        <ChevronDown
          size={14}
          strokeWidth={2}
          className={`shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-ink' : 'text-muted'
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute top-full mt-1 z-30 min-w-full w-max max-w-[min(260px,calc(100vw-2rem))] rounded-lg border border-line bg-surface py-1 shadow-lg ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((option) => {
            const isSelected = option.value === value
            return (
              <button
                key={String(option.value)}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(option.value)
                  setIsOpen(false)
                }}
                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-3 transition cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-row-hover font-semibold text-ink'
                    : 'text-muted hover:bg-row-hover hover:text-ink'
                }`}
              >
                <span>{option.label}</span>
                {isSelected && (
                  <Check
                    size={13}
                    strokeWidth={2.2}
                    className="text-ink shrink-0"
                  />
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
