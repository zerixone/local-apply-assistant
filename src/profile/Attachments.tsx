import { useRef, useState } from 'react'
import { Eye, Trash2, Upload, FileText, FileImage, File } from 'lucide-react'
import type { Attachment } from '../model'
import type { ProfileProps } from './types'
import { IconButton } from './ui'

const kinds = ['简历', '成绩单', '证件照', '证书', '作品集', '其他']

export function FileIcon({file}: {file: Attachment}) {
  if (file.type.startsWith('image/')) return <FileImage color="#16a667" />
  if (file.type === 'application/pdf') return <FileText color="#e34a4a" />
  return <File color="#2769fa" />
}

export function Attachments({props, choose, chosen, plan, onBound}: {
  props: ProfileProps
  plan?:string
  onBound?:()=>void
  choose?: (value: Attachment, files: Attachment[]) => void
  chosen?: string
}) {
  const { data, addFile, removeFile, previewFile, notify } = props
  const [kind, setKind] = useState('简历')
  const [busy, setBusy] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const files = data.files.filter(file => !choose || file.kind === '简历')
  async function upload(file: File) {
    if (!file.size) return notify('请选择非空文件')
    setBusy(true)
    try {
      await addFile(file, kind, plan)
      onBound?.()
      notify(choose ? '已为此方案绑定附件' : '附件已保存在本机')
    } catch (error) {
      notify(error instanceof Error ? error.message : '附件保存失败，请检查文件和本机存储空间')
    } finally { setBusy(false) }
  }

  async function discard(file: Attachment) {
    const plans = data.plans.filter(plan => plan.attachmentId === file.id)
    const names = plans.map(plan => plan.name).join('、')
    if (!window.confirm('删除本机附件「' + file.name + '」？' + (plans.length ? '将解除与「' + names + '」的绑定。' : ''))) return
    setBusy(true)
    try {
      await removeFile(file.id)
      notify('附件已删除')
    } catch { notify('附件删除失败，请稍后重试') }
    finally { setBusy(false) }
  }

  return <div className="p-files">
    <div className="p-row">
      {!choose && <select value={kind} aria-label="附件类型" onChange={e => setKind(e.target.value)}>
        {kinds.map(label => <option key={label}>{label}</option>)}
      </select>}
      <input hidden ref={picker} type="file" accept={kind === '简历' ? '.pdf,.doc,.docx' : '.pdf,.doc,.docx,.png,.jpg,.jpeg,.webp'}
        onChange={e => {
          const file = e.target.files?.[0]
          if (file) void upload(file)
          e.target.value = ''
        }}/>
      <button className="p-button p-accent" type="button" disabled={busy} onClick={() => picker.current?.click()}>
        <Upload size={17} />{busy ? '保存中…' : choose ? '上传并使用' : '添加附件'}
      </button>
    </div>
    <p className="p-muted">{choose ? '从本机附件中选择简历，或上传 PDF、Word 文件。' : '附件仅保存在本机。修改信息库不会改写已上传的文件。'}</p>
    {!files.length && <div className="p-file-empty">暂无{choose ? '简历' : ''}附件</div>}
    {files.map(file => <div className="p-file p-between" key={file.id}>
      <FileIcon file={file}/>
      <div className="p-file-name"><b title={file.name}>{file.name}</b>
        <small>{file.kind} · {file.size < 1048576 ? Math.ceil(file.size / 1024) + ' KB' : (file.size / 1048576).toFixed(1) + ' MB'}</small>
      </div>
      <IconButton title="预览附件" onClick={() => previewFile(file.id)}><Eye size={17}/></IconButton>
      {choose
        ? <button type="button" disabled={file.id === chosen || busy} className="p-link" onClick={() => choose(file, data.files)}>{file.id === chosen ? '已选用' : '选用'}</button>
        : <IconButton title="删除附件" disabled={busy} onClick={() => void discard(file)}><Trash2 size={17}/></IconButton>}
    </div>)}
  </div>
}
