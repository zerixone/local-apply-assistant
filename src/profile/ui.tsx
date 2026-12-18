import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Popup({title, children, close}: {title: string; children: ReactNode; close: () => void}) {
  const ref = useRef<HTMLDialogElement>(null)
  const label = useId()
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className="p-dialog" aria-labelledby={label}
    onCancel={event => { event.preventDefault(); close() }}>
    <header className="p-between">
      <h2 id={label}>{title}</h2>
      <button type="button" title="关闭" className="p-icon" onClick={close}><X size={19}/></button>
    </header>
    {children}
  </dialog>
}

export function IconButton({title, onClick, disabled, children}: {
  title: string; onClick: () => void; disabled?: boolean; children: ReactNode
}) {
  return <button type="button" className="p-icon" title={title} aria-label={title}
    disabled={disabled} onClick={onClick}>{children}</button>
}

export function swap<T>(list: T[], from: number, to: number) {
  const copy = [...list]
  const [item] = copy.splice(from, 1)
  copy.splice(to, 0, item)
  return copy
}

export function fieldList(value: string) {
  return [...new Set(value.split(/[,，、;；\n]+/).map(tag => tag.trim()).filter(Boolean))]
}
