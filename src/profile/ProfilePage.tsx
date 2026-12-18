import { useEffect, useState, useRef, type ReactNode } from 'react'
import {
  Plus, CirclePlus, Bookmark, ShieldCheck, ShieldAlert, ShieldOff, Download, Upload, ArrowUp, ArrowDown,
  ChevronDown, Copy, Trash2, X, FolderPlus, CalendarDays, Paperclip, CircleAlert, UserRound, GripVertical,
} from 'lucide-react'
import { SCHEMA, uid, type Entry, type Policy } from '../model'
import type { ProfileProps } from './types'
import { fresh, hasContent, groupNames, labelOf, validName } from './helpers'
import { Popup, IconButton, fieldList, swap } from './ui'
import { Attachments } from './Attachments'
import { commit } from './save'

const topTabs = ['基本信息', '教育经历', '实习经历', '项目经历', '实习安排']
const taskGroups = ['实习经历', '项目经历', '科研经历', '校园经历']
const single = ['基本信息','实习安排','自定义信息']
const fileTab = '附件资料'
const options: Record<string, string[]> = {
  性别:['男','女'], 是否接受调剂:['是','否'], 学历:['专科','本科','硕士研究生','博士研究生'],
  学位:['学士','硕士','博士'], 培养方式:['全日制','非全日制'],
  每周实习天数: ['1','2','3','4','5','6','7'], 可实习时长:['1','2','3','4','5','6','12'],
  熟练程度:['了解','熟悉','熟练','精通'], 考试名称:['大学英语四级','大学英语六级','雅思','托福'],
  政治面貌:['群众','共青团员','中共党员','中共预备党员','民主党派成员'],
}
const units: Record<string, string> = {期望日薪:'元/天',每周实习天数:'天',可实习时长:'个月'}
const sensitive = /身份证|护照|银行卡|紧急联系人电话/
const reserved = ['任务', '标题', '附件资料', '更多', '自定义模块']
const wide = /描述|职责|成果|内容|回答|主修课程|自我评价|自我介绍|备注/
const privacy = {auto:'自动填写', ask:'填写前确认', never:'禁止填写'}
const fieldKinds = {text:'文本', textarea:'长文本', date:'日期', number:'数字', url:'网址', tel:'电话', email:'邮箱'}

function Panel({children, mark}: {children: ReactNode; mark?: boolean}) {
  return <div className={'p-tip' + (mark ? ' p-warn' : '')}>{mark ? <CircleAlert size={18}/> : <Bookmark size={18}/>}<span>{children}</span></div>
}

function Tasks({row, set, group}: {row:Entry;set:(row: Entry)=>void;group:string}) {
  const tasks = row.tasks || []
  const description: Record<string,string> = {实习经历:'工作内容',项目经历:'项目描述',科研经历:'研究内容',校园经历:'活动描述'}
  return <div className="p-tasks">
    <div className="p-between">
      <b>工作任务</b>
      <button type="button" className="p-link" onClick={() => set({...row, tasks: [...tasks, {title:'',detail:''}]})}><CirclePlus size={16}/>添加任务</button>
    </div>
    {!!tasks.length && description[group] && <p className="p-muted">「{description[group]}」留空时，网申助手会按顺序合并以下任务用于填写。</p>}
    {tasks.map((task, i) => <div className="p-task" key={i}>
      <div className="p-row">
        <input aria-label={'任务标题 ' + (i + 1)} placeholder="任务标题" value={task.title} onChange={e => set({...row,tasks:tasks.map((v,n) => n === i ? {...v,title:e.target.value} : v)})}/>
        <IconButton disabled={!i} title="上移任务" onClick={() => set({...row,tasks:swap(tasks,i,i-1)})}><ArrowUp size={16}/></IconButton>
        <IconButton disabled={i === tasks.length - 1} title="下移任务" onClick={() => set({...row,tasks:swap(tasks,i,i+1)})}><ArrowDown size={16}/></IconButton>
        <IconButton title="删除任务" onClick={() => set({...row,tasks:tasks.filter((_,n) => n !== i)})}><X size={16}/></IconButton>
      </div>
      <textarea aria-label={'任务详情 ' + (i + 1)} rows={3} placeholder="任务详情" value={task.detail}
        onChange={e => set({...row,tasks:tasks.map((v,n) => n === i ? {...v,detail:e.target.value} : v)})}/>
    </div>)}
  </div>
}

type Modal = {kind:'field' | 'module'; name:string; index:number; input?:string} | {kind:'policy'; field:string; mode:Policy; date:string}

export function ProfilePage(props: ProfileProps) {
  const {onExport, onJSON, notify} = props
  const [snapshot, setSnapshot] = useState<ProfileProps['data']>()
  const data = snapshot ?? props.data
  const groups = [...groupNames(data.profile), fileTab]
  const [tab,setTab] = useState(groups.includes(props.initialGroup || '') ? props.initialGroup! : '基本信息')
  const [draft,updateDraft] = useState<Entry[] | null>(null)
  function setDraft(value: Entry[] | null) {
    setSnapshot(value ? data : undefined)
    updateDraft(value)
  }
  const [initial,setInitial] = useState(fresh)
  const [rules,setRules] = useState<Record<string,{mode:Policy; date:string}>>({})
  const [newTypes,setNewTypes] = useState<Record<string,string>>({})
  const fieldTypes = {...data.fieldTypes,...newTypes}
  const [dialog,setDialog] = useState<Modal | null>(null)
  const [more,setMore] = useState(false)
  const [collapsed,setCollapsed] = useState<string[]>([])
  const [revision,setRevision] = useState(0)
  const moreRef = useRef<HTMLDivElement>(null)
  const addTarget = useRef<HTMLDivElement>(null)
  const drag = useRef<number | null>(null)
  const dirty = !!draft || !!Object.keys(rules).length
  const rows = draft ?? (data.profile[tab]?.length ? data.profile[tab] : [initial])
  const multi = !single.includes(tab)
  const custom = !Object.hasOwn(SCHEMA,tab) && tab !== fileTab
  const base = SCHEMA[tab] || []
  const today = new Date().toLocaleDateString('sv-SE')
  const expired = Object.keys(data.expiry).filter(k => !!data.expiry[k] && data.expiry[k] < today)
  const expiredHere = expired.filter(key => key.startsWith(tab + '.'))
  const rule = (field: string) => {
    const k = tab + '.' + field
    return rules[k] || { mode:data.policy[k] || (sensitive.test(field) ? 'ask' : 'auto'), date: data.expiry[k] || '' }
  }
  useEffect(() => {
    const outside = (event: MouseEvent) => { if (!moreRef.current?.contains(event.target as Node)) setMore(false) }
    document.addEventListener('mousedown', outside)
    return () => document.removeEventListener('mousedown', outside)
  }, [])
  useEffect(() => {
    if (!dirty) return
    const leave = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true }
    window.addEventListener('beforeunload', leave)
    return () => window.removeEventListener('beforeunload', leave)
  }, [dirty])

  function reset() {
    setDraft(null)
    setRules({})
    setNewTypes({})
    setInitial(fresh())
    setRevision(n => n + 1)
    setCollapsed([])
    setMore(false)
  }
  function canLeave() {return !dirty || window.confirm('修改尚未保存，仍要离开当前分类吗？')}
  function changeTab(next: string) {
    setMore(false)
    if (next !== tab && canLeave()) {
      reset()
      setTab(next)
      window.scrollTo(0,0)
    }
  }
  function setRow(index:number, row:Entry) { setDraft(rows.map((item,n) => n === index ? row : item)) }
  function add() {
    const pendingIndex = rows.findIndex(row => !hasContent(row))
    if (pendingIndex !== -1) {
      const id = rows[pendingIndex].id
      setCollapsed(collapsed.filter(key => key !== id))
      requestAnimationFrame(() => document.querySelectorAll<HTMLElement>('.p-entry')[pendingIndex]?.querySelector('input')?.focus())
      return
    }
    const blank = fresh()
    setDraft([...rows, blank])
    requestAnimationFrame(() => {
      addTarget.current?.scrollIntoView({block:'center'})
      addTarget.current?.querySelector('input')?.focus()
    })
  }
  function remove(row: Entry) {
    if (hasContent(row) && !window.confirm('从信息库删除「' + labelOf(row,tab) + '」？保存后会同步更新关联简历。')) return
    setDraft(rows.length === 1 ? [fresh()] : rows.filter(v => v.id !== row.id))
  }
  function save() {
    const next = rows.filter(row => hasContent(row) && (Object.keys(row.fields).some(k => !base.includes(k)) ||
      Object.values(row.fields).some(v => v.trim()) || row.tasks?.some(t => t.title || t.detail) || row.tags?.length)).map(entry => ({
      ...entry, tags:entry.tags?.filter(Boolean), tasks:entry.tasks?.filter(t => t.title || t.detail),
    }))
    const policy = {...data.policy}
    const expiry = {...data.expiry}
    for (const [key, choice] of Object.entries(rules)) {
      policy[key] = choice.mode
      if (choice.date) expiry[key] = choice.date
      else delete expiry[key]
    }
    for (const entry of next) for (const field of Object.keys(entry.fields)) {
      const key = tab + '.' + field
      if (sensitive.test(field) && !policy[key]) policy[key] = 'ask'
      if (entry.fields[field]?.trim() && expiry[key] && expiry[key] < today) {
        notify('「' + field + '」已过期，请点击盾牌更新或清除有效期')
        return
      }
    }
    const existing = new Set(next.map(row => row.id))
    for (const key of Object.keys({...policy,...expiry,...fieldTypes})) {
      const name = key.slice(tab.length+1)
      if (key.startsWith(tab+'.') && !base.includes(name) && !next.some(row => Object.hasOwn(row.fields,name))) {
        delete fieldTypes[key]
        delete policy[key]
        delete expiry[key]
      }
    }
    const plans = data.plans.map(plan => !plan.order[tab] ? plan : {
      ...plan, order:{...plan.order,[tab]:plan.order[tab].filter(id => existing.has(id))},
    })
    const saved = {...data,profile:{...data.profile,[tab]:next},policy,expiry,plans,fieldTypes}
    void commit(props,saved,()=>{
      reset()
      notify('已保存' + tab)
    },data)
  }

  function submitDialog() {
    if (!dialog) return
    if (dialog.kind === 'policy') {
      setSnapshot(data)
      setRules({...rules,[tab+'.'+dialog.field]:{mode:dialog.mode,date:dialog.date}})
    } else {
      const name = dialog.name.trim()
      if (!validName(name) || reserved.includes(name)) return window.alert('请换一个名称，名称中请勿包含英文句点')
      if (dialog.kind === 'module') {
        if (groups.includes(name)||Object.hasOwn(props.data.profile,name)) return window.alert('已有同名模块')
        if (!canLeave()) return
        void commit(props,{...props.data, profile:{...props.data.profile,[name]:[]}},()=>{
          reset()
          setTab(name)
          setDialog(null)
        })
        return
      } else {
        const row = rows[dialog.index]
        if (Object.hasOwn(row.fields,name) || base.includes(name)) return window.alert('该条目已有同名字段')
        setNewTypes({...newTypes,[tab+'.'+name]:dialog.input || 'text'})
        setRow(dialog.index,{...row,fields:{...row.fields,[name]:''}})
        setCollapsed(collapsed.filter(id => id !== row.id))
      }
    }
    setDialog(null)
  }

  function removeModule() {
    if (!custom || !window.confirm('删除整个「' + tab + '」模块和其中的全部信息？此操作立即生效。')) return
    const profile = {...data.profile}
    delete profile[tab]
    const plans = data.plans.map(plan => {
      const order = {...plan.order}
      delete order[tab]
      return {...plan,order}
    })
    const policy = {...data.policy}, expiry = {...data.expiry}
    for (const key of Object.keys({...policy,...expiry,...fieldTypes})) {
      if (key.startsWith(tab+'.')) {delete policy[key];delete expiry[key];delete fieldTypes[key]}
    }
    const saved = {...data,profile,plans,policy,expiry,fieldTypes}
    void commit(props,saved,()=>{
      reset()
      setTab('基本信息')
    },data)
  }

  function renderField(row:Entry, index:number, field:string) {
    const isExtra = !base.includes(field)
    const value = row.fields[field] || ''
    const {mode, date} = rule(field)
    const outdated = date && date < today
    const id = row.id + '-' + field
    const kind = fieldTypes[tab+'.'+field]
    const multiline = isExtra && kind ? kind === 'textarea' : wide.test(field)
    const inputType = kind && Object.hasOwn(fieldKinds,kind) ? kind :
      field.endsWith('日期') && (!value || /^\d{4}-\d{2}-\d{2}$/.test(value)) ? 'date' : 'text'
    const inputProps = {
      id, value, placeholder: field === '问题' ? '例如：请介绍你的优势' : field === '关键词' ? '多个关键词用逗号分隔'
        : field.includes('时间') ? '年或年月，如 2026-07' : field.includes('日期') ? 'YYYY-MM-DD' : field === '意向城市' ? '如 北京、上海' : '',
      onChange:(event: {target:{value:string}}) => setRow(index,{...row,fields:{...row.fields,[field]:event.target.value}}),
    }
    return <div key={field} className={'p-field' + (multiline ? ' p-span' : '')}>
      <div className="p-between">
        <label htmlFor={id}>{field}</label>
        <div className="p-row">
          <button type="button" className={'p-guard' + (outdated ? ' p-expired' : mode === 'auto' && !date ? ' p-auto' : '')}
            title={privacy[mode] + ' · 修改填写权限与有效期'} aria-label={field + '填写权限与有效期'}
            onClick={() => setDialog({kind:'policy', field, mode, date})}>
            {mode === 'never' ? <ShieldOff size={15}/> : mode === 'ask' ? <ShieldAlert size={15}/> : <ShieldCheck size={15}/>}
            {outdated ? '已过期' : mode !== 'auto' ? privacy[mode] : date ? date+' 到期' : null}
          </button>
          {isExtra && <IconButton title="移除自定义字段" onClick={()=>{
            if (value && !window.confirm('移除「' + field + '」和其中的内容？')) return
            const fields = {...row.fields}
            delete fields[field]
            setRow(index,{...row,fields})
          }}><X size={16}/></IconButton>}
        </div>
      </div>
      {multiline ? <textarea rows={3} {...inputProps}/> : <div className="p-unit">
        <input type={inputType} {...inputProps} list={options[field] ? id+'-options' : undefined}/>
        {units[field] && !/[天月]/.test(value) && <span>{units[field]}</span>}
        {options[field] && <datalist id={id+'-options'}>{options[field].map(v => <option value={v} key={v}/>)}</datalist>}
      </div>}
    </div>
  }

  return <section className="profile-page" data-dirty={dirty}>
    <header className="p-head p-between">
      <h1>个人信息库</h1>
      <div className="p-row">
        <button type="button" className="p-button" onClick={() => dirty ? notify('请先保存或取消修改，再导入信息') : onJSON()}><Upload size={17}/>导入 JSON</button>
        <button type="button" className="p-button" onClick={() => dirty ? notify('请先保存修改，再导出信息') : onExport()}><Download size={17}/>导出 JSON</button>
      </div>
    </header>
    <div className="p-card p-library">
      <nav className="p-tabs" aria-label="信息分类">
        {topTabs.map(name => <button type="button" key={name} aria-current={tab === name} onClick={() => changeTab(name)}>{name}</button>)}
        <div ref={moreRef} className="p-more">
          <button type="button" onClick={() => setMore(!more)} aria-expanded={more} aria-current={!topTabs.includes(tab)}>
            <span>{topTabs.includes(tab) ? '更多' : tab}</span><ChevronDown size={15}/>
          </button>
          {more && <div className="p-menu">
            {groups.filter(g => !topTabs.includes(g)).map(g => <button key={g} type="button" aria-current={tab === g} onClick={() => changeTab(g)}>{g}</button>)}
            <button className="p-link" type="button" onClick={() => {setMore(false);setDialog({kind:'module',name:'',index:0})}}><FolderPlus size={16}/>新增模块</button>
          </div>}
        </div>
      </nav>
      <div className="p-between p-title">
        <h2>{tab === '实习安排' ? <CalendarDays/> : tab === fileTab ? <Paperclip/> : <UserRound/>}{tab}</h2>
        {tab !== fileTab && <div className="p-row">
          {custom && <IconButton title="删除模块" onClick={removeModule}><Trash2 size={16}/></IconButton>}
          {!multi && <button type="button" className="p-link" onClick={() => setDialog({kind:'field',index:0,name:''})}><CirclePlus size={17}/>自定义字段</button>}
          {multi && <button type="button" className="p-link" onClick={add}><CirclePlus size={17}/>新增{tab}</button>}
        </div>}
      </div>
      {tab === fileTab ? <Attachments props={props}/> : <>
        {expired.length > 0 && <Panel mark>{expiredHere.length ? '本页有过期信息，请点击字段旁的盾牌更新有效期。' : '待更新的过期信息：'+expired.map(key => key.replace('.', ' · ')).join('、')}</Panel>}
        {rows.map((row, index) => <div ref={index === rows.length-1 ? addTarget : null} key={row.id+'-'+revision} className={multi ? 'p-entry' : ''}
          onDragOver={e => {if (drag.current !== null) e.preventDefault()}}
          onDrop={e => {if (drag.current !== null) { e.preventDefault();setDraft(swap(rows,drag.current,index));drag.current=null }}}>
          {multi && <div className={'p-between p-tools' + (tab === '竞赛与获奖' ? ' p-award' : '')}>
            <div className="p-row">
              <span draggable className="p-grip" onDragStart={e => {drag.current=index; e.dataTransfer.setData('text/plain','')}} onDragEnd={() => {drag.current=null}}><GripVertical size={18}/></span>
              <button className="p-expand" type="button" onClick={() => setCollapsed(collapsed.includes(row.id) ? collapsed.filter(id => id !== row.id) : [...collapsed, row.id])}>
                <ChevronDown size={15} style={{transform:collapsed.includes(row.id) ? 'rotate(-90deg)' : ''}}/>
                {index+1}. {labelOf(row,tab)}
              </button>
            </div>
            <div className="p-row">
              <IconButton title="添加自定义字段" onClick={() => setDialog({kind:'field',index,name:''})}><Plus size={17}/></IconButton>
              <IconButton title="上移" disabled={!index} onClick={() => setDraft(swap(rows,index,index-1))}><ArrowUp size={16}/></IconButton>
              <IconButton title="下移" disabled={index+1 === rows.length} onClick={() => setDraft(swap(rows,index,index+1))}><ArrowDown size={16}/></IconButton>
              <IconButton title="复制条目" onClick={() => setDraft([...rows.slice(0,index+1),{...row,id:uid()},...rows.slice(index+1)])}><Copy size={16}/></IconButton>
              <IconButton title="删除条目" onClick={() => remove(row)}><Trash2 size={16}/></IconButton>
            </div>
          </div>}
          {!collapsed.includes(row.id) && <>
            <div className="p-grid">
              {[...new Set([...base,...Object.keys(row.fields)])].map(field => renderField(row,index,field))}
              {!base.length && !Object.keys(row.fields).length && <button className="p-link p-border-add p-span" type="button" onClick={() => setDialog({kind:'field',index,name:''})}><Plus size={17}/>添加第一个字段</button>}
              {(taskGroups.includes(tab) || tab === '竞赛与获奖' || row.tags?.length) && <label className="p-field p-span">分类标签
                <input defaultValue={row.tags?.join('、')} placeholder="如 项目经历、竞赛与获奖" onChange={e => setRow(index,{...row,tags:fieldList(e.target.value)})}/>
              </label>}
            </div>
            {(taskGroups.includes(tab) || row.tasks?.length) ? <Tasks row={row} group={tab} set={r => setRow(index,r)}/> : null}
          </>}
        </div>)}
        <Panel>网申时勾选「记住」的答案会保存在这里。点击字段旁的盾牌可设置填写权限和有效期。</Panel>
        <div className="p-actions">
          <button type="button" className="p-button" onClick={() => {reset();notify('已取消本次修改')}}>取消</button>
          <button type="button" className="p-button p-accent" onClick={save}>保存修改</button>
        </div>
      </>}
    </div>

    {dialog && <Popup title={dialog.kind === 'policy' ? dialog.field + ' · 自动填写' : dialog.kind === 'module' ? '新增模块' : '添加自定义字段'} close={() => setDialog(null)}>
      <form onSubmit={e => {e.preventDefault();submitDialog()}}>
        {dialog.kind === 'policy' ? <>
          <label className="p-field">填写权限<select value={dialog.mode} onChange={e => setDialog({...dialog,mode:e.target.value as Policy})}>{Object.entries(privacy).map(([value,text]) => <option key={value} value={value}>{text}</option>)}</select></label>
          <label className="p-field">有效期至（可留空）<input type="date" value={dialog.date} onChange={e => setDialog({...dialog,date:e.target.value})}/></label>
          <p className="p-muted">对「{tab}」下的所有同名字段生效。保存修改后应用。</p>
        </> : <label className="p-field">{dialog.kind === 'module' ? '模块名称' : '字段名称'}
          <input required autoFocus maxLength={50} value={dialog.name} placeholder={dialog.kind === 'module' ? '例如 开源贡献' : '例如 个人博客'} onChange={e => setDialog({...dialog,name:e.target.value})}/>
        </label>}
        {dialog.kind === 'field' && <>
          <label className="p-field">字段类型<select value={dialog.input || 'text'} onChange={e => setDialog({...dialog,input:e.target.value})}>
            {Object.entries(fieldKinds).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
          </select></label>
          <p className="p-muted">保存后可在「字段记忆」中设置网页对应名称及适用范围。</p>
        </>}
        <div className="p-actions">
          <button type="button" className="p-button" onClick={() => setDialog(null)}>取消</button>
          <button type="submit" className="p-button p-accent">确认</button>
        </div>
      </form>
    </Popup>}
  </section>
}
