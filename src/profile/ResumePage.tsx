import { useState, useRef } from 'react'
import {
  ArrowDown, ArrowRight, ArrowUp, ArrowUpRight, Check, CirclePlus, Database, Ellipsis, FileJson,
  FileText, GripVertical, ListChecks, Paperclip, PenLine, Plus, Trash2, Upload, UserRoundPen,
} from 'lucide-react'
import { uid, type Attachment, type Plan, type Entry } from '../model'
import type { ProfileProps } from './types'
import { dates, entriesOf, groupNames, labelOf } from './helpers'
import { IconButton, Popup, swap } from './ui'
import { Attachments, FileIcon } from './Attachments'
import { commit } from './save'

const colors = ['#1269ff','#8141ff','#1ca05d','#de8127','#5070d0']
const resumeGroups = ['教育经历', '实习经历', '项目经历', '科研经历', '校园经历', '竞赛与获奖', '语言能力', '专业技能', '资格证书']
const detailKeys = ['专业','学历','岗位','部门','项目角色','研究方向','职务','奖项等级','成绩','熟练程度']
const textKeys = ['工作内容','工作成果','项目描述','个人职责','项目成果','技术栈','研究内容','活动描述','奖项描述','技能描述','主修课程','回答','颁发单位']
const hasData = (entry:Entry) => Object.values(entry.fields).some(value => value.trim()) || !!entry.tasks?.length

function EntryBody({entry,group}:{entry:Entry;group:string}) {
  const f = entry.fields
  const title = labelOf(entry,group)
  const subtitle = detailKeys.filter(key => group !== '竞赛与获奖' || key !== '奖项等级' || !title.includes(f[key]?.trim() || ''))
    .map(key => f[key]).filter(value => value && value !== title).join(' · ')
  const date = dates(entry)
  return <div className="p-detail">
    <div className="p-between">
      <strong>{title}</strong>
      {date && <time>{date.replace(/-/g,'.')}</time>}
    </div>
    {subtitle && <p className="p-subtitle">{subtitle}</p>}
    {textKeys.map(key => f[key] && f[key] !== title && <p key={key}>{f[key]}</p>)}
    {entry.tasks?.map((task,i) => <div key={i} className="p-task-preview"><b>{task.title}</b>{task.detail && <p>{task.detail}</p>}</div>)}
    {entry.tags?.length ? <div className="p-tags">{entry.tags.map((tag,n) => <span key={n}>{tag}</span>)}</div> : null}
  </div>
}

export function ResumePage(props: ProfileProps) {
  const {onImport, onJSON, goProfile, notify} = props
  const [snapshot,setSnapshot] = useState<ProfileProps['data']>()
  const data = snapshot ?? props.data
  const {profile, plans, files} = data
  const [selected,setSelected] = useState(props.initialPlan ?? data.active)
  const [editor,updateEditor] = useState<Plan | null>(null)
  function setEditor(plan:Plan|null) {
    setSnapshot(plan ? data : undefined)
    updateEditor(plan)
  }
  const [defaultPlan,setDefaultPlan] = useState(false)
  const [openFiles,setOpenFiles] = useState(false)
  const dragging = useRef<{group:string;index:number} | null>(null)
  const current = plans.find(p => p.id === selected) || plans.find(p => p.id === data.active) || plans[0]
  const file = files.find(f => f.id === current.attachmentId)
  const creating = !!editor && !plans.some(p => p.id === editor.id)
  const basic = profile.基本信息?.[0]?.fields
  const job = entriesOf(profile,current,'求职意向')[0]?.fields.意向岗位
  const visible = resumeGroups.map(group => ({group,rows:entriesOf(profile,current,group).filter(hasData)})).filter(v => v.rows.length > 0)
  const groups = groupNames(profile).filter(g => g !== '基本信息' && profile[g]?.some(hasData))
  const blank = !visible.length && !basic?.姓名 && !job && !current.intro

  function start(plan?: Plan) {
    const next = plan || { ...current, id: uid(), name:'', attachmentId:undefined }
    setEditor(next)
    setDefaultPlan(next.id === data.active)
  }
  function savePlan() {
    if (!editor) return
    const edited = {...editor, name:editor.name.trim(),intro:editor.intro?.trim()}
    if (!edited.name) return window.alert('请填写方案名称')
    if (plans.some(p => p.id !== edited.id && p.name === edited.name)) return window.alert('已有同名方案，请换一个名称')
    void commit(props,{...data,
      plans: creating ? [...plans,edited] : plans.map(p => p.id === edited.id ? edited : p),
      active: defaultPlan ? edited.id : data.active,
    },()=>{
      setSelected(edited.id)
      setEditor(null)
      notify(creating ? '方案已创建' : '方案已更新')
    },data)
  }
  function removePlan() {
    if (!editor || plans.length === 1 ||
        !window.confirm('删除「'+editor.name+'」？不会删除信息库资料或附件。')) return
    const remaining = plans.filter(p => p.id !== editor.id)
    const active = data.active === editor.id ? remaining[0].id : data.active
    void commit(props,{...data,plans:remaining,active},()=>{
      if (editor.id === selected) setSelected(active)
      setEditor(null)
      notify('方案已删除')
    },data)
  }
  function bindFile(attachment: Attachment | undefined, nextFiles:Attachment[]) {
    void commit(props,{...data, files:nextFiles, plans:plans.map(plan => plan.id === current.id ? {...plan,attachmentId:attachment?.id} : plan)},()=>setOpenFiles(false))
  }
  function resort(group:string, rows:Entry[], from:number, to:number) {
    if (from === to) return
    const order = {...current.order,[group]:swap(rows,from,to).map(item => item.id)}
    void commit(props,{...data,plans:plans.map(plan => plan.id === current.id ? {...current,order} : plan)},()=>notify('当前简历顺序已更新'))
  }
  function pick(group:string, id:string, checked:boolean) {
    if (!editor) return
    const ids = entriesOf(profile,editor,group).map(item => item.id)
    const selection = checked ? [...ids,id] : ids.filter(item => item !== id)
    const order = {...editor.order,[group]:selection}
    if (selection.every((item,i) => profile[group][i]?.id === item) && profile[group].length === selection.length) delete order[group]
    setEditor({...editor,order})
  }

  return <section className="profile-page" data-dirty={!!editor}>
    <header className="p-head p-between">
      <h1>简历管理</h1>
      <div className="p-row">
        <button type="button" className="p-button" onClick={()=>onImport(current.id)}><Upload size={17}/>导入简历</button>
        <button type="button" className="p-button p-accent" onClick={() => start()}><Plus size={18}/>新建方案</button>
      </div>
    </header>
    <div className="p-resume">
      <article className={'p-card p-paper' + (blank ? ' p-welcome' : '')}>
        {blank ? <div className="p-intro">
          <div className="p-graphic" aria-hidden="true">
            <div className="p-note">
              <div className="p-avatar"/><div className="p-lines"/>
            </div>
            <div className="p-seal"><Check size={21} strokeWidth={3}/></div>
          </div>
          <h2>{groups.length ? '选择要展示的经历' : '添加第一份简历'}</h2>
          <p>从 PDF 或 Word 提取个人资料，确认后保存在本机。<br/>也可以手动录入，或从 JSON 备份恢复。</p>
          {groups.length > 0 && <button type="button" className="p-link" onClick={() => start(current)}><ListChecks size={16}/>编辑当前方案</button>}
          <button type="button" className="p-button p-accent" onClick={()=>onImport(current.id)}><Upload size={18}/>导入 PDF 或 Word</button>
          <div className="p-row">
            <button type="button" className="p-link" onClick={() => goProfile('基本信息')}><UserRoundPen size={16}/>手动录入</button>
            <span className="p-divider"/>
            <button type="button" className="p-link" onClick={onJSON}><FileJson size={16}/>导入 JSON</button>
          </div>
        </div> : <>
          <div className="p-resume-title p-between">
            <div><h2>{basic?.姓名 || current.name}</h2>{job && <p><b>求职意向</b>　{job}</p>}</div>
            <button type="button" className="p-button" onClick={() => goProfile('基本信息')}><PenLine size={16}/>编辑资料</button>
          </div>
          {visible.map(({group, rows}) => <section key={group} className="p-block">
            <div className="p-between">
              <h3>{group === '教育经历' ? '教育背景' : group}</h3>
              <button type="button" className="p-link" onClick={() => goProfile(group)}><PenLine size={14}/>编辑</button>
            </div>
            {rows.map((entry,index) => <div key={entry.id} className="p-experience"
              onDragOver={e => {if (dragging.current?.group === group) e.preventDefault()}}
              onDrop={e => {if (dragging.current?.group === group) {
                e.preventDefault();resort(group,rows,dragging.current.index,index);dragging.current=null
              }}}>
              {rows.length > 1 && <div className="p-sort">
                <span draggable title="拖动排序" className="p-grip"
                  onDragStart={e => {dragging.current={group,index}; e.dataTransfer.setData('text/plain','')}}
                  onDragEnd={() => {dragging.current=null}}><GripVertical size={18}/></span>
                <div>
                  <IconButton title="上移" disabled={!index} onClick={() => resort(group,rows,index,index-1)}><ArrowUp size={14}/></IconButton>
                  <IconButton title="下移" disabled={index === rows.length-1} onClick={() => resort(group,rows,index,index+1)}><ArrowDown size={14}/></IconButton>
                </div>
              </div>}
              <EntryBody entry={entry} group={group}/>
            </div>)}
          </section>)}
          {current.intro && <section className="p-block"><h3>自我评价</h3><p>{current.intro}</p></section>}
          <div className="p-row p-paper-footer">
            <button className="p-link" type="button" onClick={() => start(current)}><ListChecks size={16}/>选择经历</button>
            <button className="p-link" type="button" onClick={() => goProfile('项目经历')}><CirclePlus size={16}/>管理经历</button>
          </div>
        </>}
      </article>
      <aside className="p-right">
        <div className="p-card p-side-panel">
          <h2>简历方案</h2>
          <div className="p-versions">
            {plans.map((plan,idx) => <div key={plan.id} className={'p-version' + (plan.id === current.id ? ' p-active' : '')}>
              <button type="button" className="p-select-plan" onClick={() => setSelected(plan.id)} aria-pressed={plan.id === current.id}>
                <FileText size={21} color={colors[idx%colors.length]}/>
                <b title={plan.name}>{plan.name}</b>
                {plan.id === data.active && <span>默认</span>}
                {plan.id === current.id && <Check color="#1468ff" size={19} strokeWidth={2.7}/>}
              </button>
              <IconButton title={'管理方案 '+plan.name} onClick={() => start(plan)}><Ellipsis size={20}/></IconButton>
            </div>)}
          </div>
        </div>
        <div className="p-card p-side-panel">
          <div className="p-between"><h2>投递附件</h2>
            <IconButton title="管理全部附件" onClick={() => goProfile('附件资料')}><ArrowUpRight size={17}/></IconButton>
          </div>
          {file ? <div className="p-file p-between">
            <FileIcon file={file}/>
            <div className="p-file-name"><b title={file.name}>{file.name}</b></div>
            <button type="button" className="p-link" onClick={() => props.previewFile(file.id)}>预览</button>
            <span className="p-divider"/>
            <button type="button" className="p-link" onClick={() => setOpenFiles(true)}>更换</button>
          </div> :
          <button type="button" className="p-link p-border-add" onClick={() => setOpenFiles(true)}><Paperclip size={16}/>绑定简历附件</button>}
        </div>
        <button type="button" className="p-link p-go" onClick={() => goProfile()}><Database size={19}/>前往个人信息库<ArrowRight size={19}/></button>
      </aside>
    </div>

    {editor && <Popup title={creating ? '新建方案' : '管理简历方案'} close={() => setEditor(null)}>
      <form onSubmit={e => {e.preventDefault(); savePlan()}}>
        <label className="p-field">方案名称<input value={editor.name} onChange={e => setEditor({...editor,name:e.target.value})} maxLength={60} placeholder="例如 硬件岗简历" autoFocus required/></label>
        <label className="p-field">自我评价<textarea rows={3} value={editor.intro || ''} onChange={e => setEditor({...editor,intro:e.target.value})} placeholder="此方案专用，可留空"/></label>
        <label className="p-field">投递附件<select value={editor.attachmentId || ''} onChange={e => setEditor({...editor,attachmentId:e.target.value || undefined})}>
          <option value="">暂不绑定</option>
          {files.filter(f => f.kind === '简历').map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select></label>
        <label className="p-check"><input type="checkbox" disabled={data.active === editor.id} checked={defaultPlan} onChange={e => setDefaultPlan(e.target.checked)}/>设为默认方案</label>
        {groups.length > 0 && <>
          <h3>参与填写的资料</h3>
          <p className="p-muted">勾选后按所选顺序填写。基本信息始终共享。</p>
          {groups.map(group => <div key={group} className="p-choices">
            <div className="p-between"><b>{group}</b><button type="button" className="p-link" onClick={() => {
              const order = {...editor.order}
              delete order[group]
              setEditor({...editor, order})
            }}>跟随信息库</button></div>
            {profile[group].filter(hasData).map(row => {
              const position = entriesOf(profile,editor,group).findIndex(item => item.id === row.id)
              return <label key={row.id} className="p-check"><input type="checkbox" checked={position > -1} onChange={e => pick(group,row.id,e.target.checked)}/>
                {position >= 0 && <span>{position+1}.</span>} {labelOf(row,group)} <small>{dates(row)}</small>
              </label>
            })}
          </div>)}
        </>}
        <div className="p-actions">
          {!creating && plans.length > 1 && <button type="button" className="p-link p-danger" onClick={removePlan}><Trash2 size={16}/>删除方案</button>}
          <button type="button" className="p-button" onClick={() => setEditor(null)}>取消</button>
          <button type="submit" className="p-button p-accent">{creating ? '创建方案' : '保存修改'}</button>
        </div>
      </form>
    </Popup>}
    {openFiles && <Popup title="选择投递附件" close={() => setOpenFiles(false)}>
      <Attachments props={props} choose={bindFile} chosen={file?.id} plan={current.id} onBound={()=>setOpenFiles(false)}/>
      {file && <button className="p-link p-danger" type="button" onClick={() => bindFile(undefined,files)}>解除绑定</button>}
    </Popup>}
  </section>
}
