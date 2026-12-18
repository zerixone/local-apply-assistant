import type { Bundle, Attachment } from '../model'

export interface ProfileProps {
  data: Bundle
  onChange: (next: Bundle, base?:Bundle) => void | Promise<boolean>
  onImport: (planId?:string) => void
  initialPlan?: string
  onJSON: () => void
  onExport: () => void
  goProfile: (group?: string) => void
  initialGroup?: string
  addFile: (file: File, kind: string, planId?:string) => Promise<Attachment>
  removeFile: (id: string) => Promise<void>
  previewFile: (id: string) => void
  notify: (message: string) => void
}
