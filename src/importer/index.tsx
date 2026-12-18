import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, CheckCircle2, ChevronDown, CircleAlert, LoaderCircle, Plus, Scissors, ShieldCheck, Trash2, Upload } from 'lucide-react'
import {SCHEMA, type Profile} from '../model'
import {type DocumentSource, loadSource} from './source'
import {type Draft, emptyDraft, parseLines, singleGroups} from './parse'
import {conflictKey, joinDraft, reconcile, reclassify} from './merge'
import {Preview} from './Preview'
import './style.css'

type Props = {
  file:File
  profile:Profile
  onCancel:()=>void
  onReupload:()=>void
  onConfirm:(merged:Profile)=>void
  notify:(s:string)=>void
}

const groups=Object.keys(SCHEMA).filter(g=>SCHEMA[g].length)
const movable=['项目经历','实习经历','校园经历','科研经历','竞赛与获奖']
const taskGroup=(g:string)=>['项目经历','实习经历'].includes(g)
const firstRef=(d?:Draft)=>d?.refs[d.check[0]]||Object.values(d?.refs??{})[0]||[]

export function ImportPage({file,profile,onCancel,onReupload,onConfirm,notify}:Props) {
  const [source,setSource]=useState<DocumentSource>()
  const [error,setError]=useState('')
  const [items,setItems]=useState<Draft[]>([])
  const [open,setOpen]=useState('')
  const [more,setMore]=useState<string[]>([])
  const [extra,setExtra]=useState('')
  const [focus,setFocus]=useState<number[]>([])
  const [picked,setPicked]=useState<number>()
  const [accepted,setAccepted]=useState(new Set<string>())
  const [busy,setBusy]=useState(false)
  const undo=useRef<Draft[]|undefined>(undefined)
  const editor=useRef<HTMLDivElement>(null)
  const splitAt=useRef<{id:string;key:string;pos:number}|null>(null)
  const {merged,conflicts,matched}=useMemo(()=>reconcile(profile,items,accepted),[profile,items,accepted])
  const pending=items.reduce((n,d)=>n+d.check.length,0)
  const valid=items.some(d=>Object.values(d.fields).some(v=>v.trim())||d.tasks?.length)
  const active=groups.filter(g=>items.some(d=>d.group===g))
  const available=groups.filter(g=>!singleGroups.includes(g)||!active.includes(g))
  const expand=(g:string,d?:Draft)=>{
    setOpen(g)
    setFocus(firstRef(d))
    setPicked(undefined)
  }
  const scrollTo=(id:string)=>{
    requestAnimationFrame(()=>{
      editor.current?.querySelector<HTMLElement>('[data-import-id="'+id+'"]')?.scrollIntoView({block:'nearest'})
    })
  }

  useEffect(()=>{
    const stop=new AbortController()
    undo.current=undefined
    setSource(undefined);setItems([]);setError('');setMore([]);setAccepted(new Set())
    loadSource(file,stop.signal).then(doc=>{
      if(stop.signal.aborted)return
      const parsed=parseLines(doc.lines)
      const current=parsed.find(d=>d.check.length)??parsed[0]
      setItems(parsed);setSource(doc)
      expand(current?.group||'',current)
    }).catch(err=>{
      if(!stop.signal.aborted)setError(err?.message?.includes('请') ? err.message : '本地读取失败，请检查文件是否损坏、加密或格式不符。')
    })
    return ()=>stop.abort()
  },[file])

  const patch=(d:Draft,p:Partial<Draft>)=>{
    // A structural undo cannot be replayed over later input without losing it.
    undo.current=undefined
    setItems(all=>all.map(item=>item.id===d.id?{...d,...p}:item))
  }
  const change=(d:Draft,k:string,value:string,refs?:number[])=>{
    patch(d,{fields:{...d.fields,[k]:value},check:d.check.filter(f=>f!==k), ...(refs?{refs:{...d.refs,[k]:refs}}:{})})
  }
  const add=(group:string)=>{
    if(!group)return
    undo.current=undefined
    const d=emptyDraft(group)
    setItems([...items,d]);setMore([...more,d.id]);setExtra('')
    expand(group,d);scrollTo(d.id)
  }
  const pick=(i:number)=>{
    setFocus([i]);setPicked(i)
    for(const d of items) {
      const k=Object.keys(d.refs).find(k=>d.refs[k]?.includes(i))
      if(k) { setOpen(d.group);scrollTo(d.id);break }
    }
  }
  const replace=(list:Draft[])=>{undo.current=items;setItems(list)}
  const split=(d:Draft,i?:number)=>{
    const next=structuredClone(items)
    const at=items.indexOf(d)
    const current=next[at]
    const b=emptyDraft(d.group)
    if(i!==undefined) {
      b.tasks=current.tasks?.splice(i)
      b.tasks?.forEach((_,j)=>{b.refs['task'+j]=d.refs['task'+(i+j)]||[]})
    }else {
      const selection=splitAt.current
      if(selection?.id!==d.id||!d.fields[selection.key]||selection.pos>=d.fields[selection.key].length) {
        notify('请先把光标放到想拆分的文字前。也可以在任务旁点剪刀。')
        return
      }
      const {key,pos}=selection
      b.fields[key]=d.fields[key].slice(pos).trim()
      current.fields[key]=d.fields[key].slice(0,pos).trim()
      b.refs[key]=d.refs[key]||[]
    }
    next.splice(at+1,0,b)
    setMore([...more,b.id]);replace(next);scrollTo(b.id)
  }
  const setDecision=(key:string,accept:boolean)=>{
    undo.current=undefined
    const next=new Set(accepted)
    if(accept)next.add(key)
    else next.delete(key)
    setAccepted(next)
  }
  const conflict=(d:Draft,k:string)=>{
    const key=conflictKey(d,k)
    const old=conflicts.get(key)
    if(!old)return null
    return <div className="imp-conflict"><p title={old}>原有内容：{old}</p>
      <label><input type="checkbox" checked={accepted.has(key)} onChange={e=>setDecision(key,e.currentTarget.checked)}/>用新内容替换</label></div>
  }
  const field=(d:Draft,k:string)=>{
    const value=d.fields[k]??''
    const warning=d.check.includes(k)
    const conflictNote=conflict(d,k)
    const long=value.length>30||value.includes('\n')||/描述|内容|职责|回答|课程/.test(k)
    const common={
      value, 'aria-label':k, placeholder:'未填写',
      onFocus:()=>{if(d.refs[k])setFocus(d.refs[k])},
      onSelect:(e:React.SyntheticEvent<HTMLInputElement|HTMLTextAreaElement>)=>{splitAt.current={id:d.id,key:k,pos:e.currentTarget.selectionStart??0}},
      onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>change(d,k,e.target.value)
    }
    return <div key={k} className={'imp-field'+(warning?' warn':'')+(long||value.length>14||conflictNote?' wide':'')}>
      <div><span>{k}</span>{warning&&<button type="button" title="确认此项" onClick={()=>change(d,k,value)}>待确认 <Check size={13}/></button>}
        {picked!==undefined&&<button type="button" onClick={()=>{change(d,k,source!.lines[picked].text,[picked]);setPicked(undefined)}}>填入原文</button>}
      </div>
      {long?<textarea {...common} rows={3}/>:<input {...common}/>}
      {conflictNote}
    </div>
  }
  const renderDraft=(d:Draft,i:number,list:Draft[])=>{
    const group=d.group
    const showAll=more.includes(d.id)||!Object.keys(d.fields).length
    const keys=[...new Set([...SCHEMA[group],...Object.keys(d.fields)])].filter(k=>showAll||k in d.fields)
    return <div className="imp-draft" key={d.id} data-import-id={d.id}>
      <div className="imp-row">
        {movable.includes(group)&&<select aria-label="调整所属分类" value={group} onChange={e=>{
          const category=e.currentTarget.value
          const moved=reclassify(d,category)
          replace(items.map(it=>it.id===d.id?moved:it))
          expand(category,moved);scrollTo(d.id)
        }}>{movable.map(g=><option key={g}>{g}</option>)}</select>}
        {list.length>1&&<span>第 {i+1} 段</span>}
        {matched.has(d.id)&&<span className="imp-soft">合并到原记录</span>}
        <span style={{flex:'1'}}/>
        {!singleGroups.includes(group)&&<>
          {i>0&&<button type="button" onClick={()=>{
            const prev=list[i-1]
            replace(items.filter(it=>it.id!==d.id).map(it=>it.id===prev.id?joinDraft(it,d):it));scrollTo(prev.id)
          }}>并入上一段</button>}
          <button type="button" title="按输入光标位置拆为两段" onClick={()=>split(d)}><Scissors size={13}/>拆分</button>
        </>}
        <button type="button" aria-label="不导入此段" title="不导入此段" onClick={()=>replace(items.filter(it=>it.id!==d.id))}><Trash2 size={15}/></button>
      </div>
      <div className="imp-fields">{keys.map(k=>field(d,k))}</div>
      {d.tasks?.map((t,j)=>{
        const update=(key:string,value:string)=>patch(d,{tasks:d.tasks!.map((task,index)=>index===j?{...task,[key]:value}:task)})
        const locate=()=>setFocus(d.refs['task'+j]??[])
        return <div key={j} className="imp-task">
          <div className="imp-row"><span>任务 {j+1}</span>
          <button type="button" onClick={()=>split(d,j)} title="从此任务开始拆分为新经历"><Scissors size={14}/>从此拆分</button></div>
          <input aria-label="任务标题" value={t.title} onFocus={locate} onChange={e=>update('title',e.target.value)}/>
          <textarea aria-label="任务描述" value={t.detail} onFocus={locate} rows={3} onChange={e=>update('detail',e.target.value)}/>
        </div>
      })}
      {conflict(d,'tasks')}
      {Object.keys(d.fields).length>0&&SCHEMA[group].some(k=>!(k in d.fields))&&
        <button type="button" className="imp-more" onClick={()=>setMore(showAll?more.filter(id=>id!==d.id):[...more,d.id])}>{showAll?'收起空白字段':'补充其他字段'}</button>}
    </div>
  }
  const confirm=async()=>{
    if(!valid||busy)return
    try {setBusy(true);await onConfirm(merged)}
    finally {setBusy(false)}
  }

  return <div className="imp">
    <header className="imp-head">
      <button type="button" aria-label="返回简历管理" onClick={onCancel}><ArrowLeft size={23}/></button>
      <h1>简历解析校对</h1>
      {source&&<span className="imp-done"><ShieldCheck size={17}/>本地解析完成</span>}
      <button type="button" className="imp-btn" onClick={onReupload}><Upload size={16}/>重新上传</button>
    </header>
    {!source?<section className="imp-card imp-state">{error?<><CircleAlert size={30}/>{error}</>:<><LoaderCircle size={28}/>正在本地解析简历…</>}</section>:
      <div className="imp-grid">
        <Preview source={source} name={file.name} refs={focus} onPick={pick}/>
        <section className="imp-card imp-result">
          <div className="imp-result-head">
            <h2>解析结果</h2>
            {pending>0&&<span className="imp-badge">{pending} 项待确认</span>}
            {undo.current&&<button type="button" onClick={()=>{setItems(undo.current!);undo.current=undefined}}>撤销调整</button>}
          </div>
          {conflicts.size>0&&<p className="imp-note">{conflicts.size} 处与信息库不同，默认保留原值。需要替换的字段请勾选。</p>}
          {picked!==undefined&&<div className="imp-pick"><span>已选：{source.lines[picked].text}</span><button type="button" onClick={()=>setPicked(undefined)}>取消选择</button></div>}
          <div ref={editor} className="imp-groups">
            {!items.length&&<p className="imp-note">{!source.lines.length?'文件中没有可提取的文字。扫描件暂不支持自动识别。':'暂未匹配到简历字段。'}可以在下方新增分类后手动录入。</p>}
            {active.map(g=>{
              const list=items.filter(d=>d.group===g)
              const alert=list.some(d=>d.check.length||[...Object.keys(d.fields),'tasks'].some(k=>conflicts.has(conflictKey(d,k))))
              return <div className="imp-group" key={g}>
                <button type="button" aria-expanded={open===g} className="imp-summary" onClick={()=>expand(open===g?'':g,list[0])}>
                  {alert?<CircleAlert color="#d78200" size={19}/>:<CheckCircle2 color="white" fill="#12b863" size={21}/>}
                  <b>{g}</b>
                  {!singleGroups.includes(g)&&<small>{list.length} 段</small>}
                  <ChevronDown size={17} style={{transform:open===g?'rotate(180deg)':''}}/>
                </button>
                {open===g&&list.map(renderDraft)}
              </div>
            })}
            <div className="imp-add"><select value={extra} onChange={e=>setExtra(e.currentTarget.value)} aria-label="选择新增分类">
              <option value="">选择补充的分类</option>{available.map(g=><option key={g}>{g}</option>)}</select>
              <button type="button" onClick={()=>add(extra)} disabled={!extra}><Plus size={16}/>添加</button></div>
          </div>
          <footer><button type="button" className="imp-btn" onClick={onCancel}>取消</button>
            <button type="button" className="imp-btn primary" onClick={confirm} disabled={!valid||busy}>确认并导入</button>
          </footer>
        </section>
      </div>}
  </div>
}
