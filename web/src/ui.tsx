import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Check, Copy, X } from 'lucide-react'
export function Brand() {
  return (
    <span className="brand">
      <svg viewBox="0 0 34 38" width="30" height="34" aria-hidden="true">
        <g fill="currentColor">
          <path d="M1 9 17 1l16 8-16 8z" />
          <path d="m1 14 16 8 16-8v6l-16 8-16-8z" />
          <path d="m1 25 16 8 16-8v4l-16 8-16-8z" />
        </g>
      </svg>
      TallyPact
    </span>
  )
}
export function Badge({ status }: { status: string }) {
  return (
    <span className={'badge ' + status.toLowerCase()}>
      <i />
      {status.replaceAll('_', ' ')}
    </span>
  )
}
export function CopyButton({
  value,
  label = 'Copy',
  iconOnly = false,
}: {
  value: string
  label?: string
  iconOnly?: boolean
}) {
  const [notice, set] = useState('')
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => set(''), 1800)
      return () => clearTimeout(t)
    }
  }, [notice])
  return (
    <button
      type="button"
      className={iconOnly ? 'icon-btn' : 'subtle'}
      title={notice || label}
      aria-label={notice || label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          set('Copied')
        } catch {
          set('Copy unavailable')
        }
      }}
    >
      {notice === 'Copied' ? <Check size={13} /> : <Copy size={13} />}{' '}
      {(!iconOnly || notice === 'Copy unavailable') && (notice || label)}
    </button>
  )
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!,
      prev = document.activeElement as HTMLElement
    el.showModal()
    const saved = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = saved
      prev?.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = ref.current!.getBoundingClientRect()
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            close()
        }
      }}
    >
      <header className="modal-head">
        <h2 id="dialog-title">{title}</h2>
        <button className="icon-btn" aria-label="Close dialog" onClick={close}>
          <X size={19} />
        </button>
      </header>
      {children}
    </dialog>
  )
}
export const message = (e: unknown) =>
  e instanceof Error ? e.message : 'The request could not be completed.'
