import {useState,useEffect,type ReactNode} from 'react'
import {liveQuery} from 'dexie'
import {Plus,ArrowRight,RefreshCcw,Download,Upload,SlidersHorizontal,Bookmark,ShieldCheck,Lock,Search,Monitor,Trash2,ExternalLink,Globe,Briefcase,Link2,Database,FileText} from 'lucide-react'
import {db,resetAll,type Store,update,saveRule} from '../../src/store'
import {defaults,SCHEMA,uid,type Settings,type Rule,type Application} from '../../src/model'
import {columns,download,parseRules} from '../../src/logic'
import {HistoryDialog} from './HistoryDialog'
interface Props{state:Store;notify:(s:string)=>void}
const SearchBox=({q,set,placeholder='输入关键词搜索'}:{q:string;set:(v:string)=>void;placeholder?:string})=><label className="ctrl search"><Search size={18}/><input type="search" aria-label="搜索" value={q} onChange={e=>set(e.target.value)} placeholder={placeholder}/></label>
const Blank=({title,children,history=false}:{title:string;children:ReactNode;history?:boolean})=><div className="blank">{history?<Briefcase size={44} color="#388aff"/>:<Link2 size={44} color="#388aff"/>}<h3>{title}</h3><p className="subtle">{children}</p></div>
export function SettingsPage({state,notify}:Props){
 const s=state.settings
 function set(patch:Partial<Settings>){void update(d=>{d.settings={...d.settings,...patch}}).then(()=>notify('设置已保存'))}
 function toggle(key:Exclude<keyof Settings,'mode'>,label:string,tip=''){
  return <div className="option"><div>{label}{tip&&<div className="subtle">{tip}</div>}</div><button type="button" aria-label={label} role="switch" aria-checked={s[key]} className={'toggle '+(s[key]?'on':'')} onClick={()=>set({[key]:!s[key]})}><span/></button></div>
 }
 return <div className="desk"><div className="top spread"><h1>插件设置</h1><button className="btn" onClick={()=>set(defaults)}><RefreshCcw size={17}/>恢复默认</button></div>
 <section className="card"><h2><SlidersHorizontal/>自动填写</h2>
 <label className="option">默认填写模式<select className="ctrl" value={s.mode} onChange={e=>set({mode:e.target.value as Settings['mode']})}><option value="smart">智能对比</option><option value="empty">仅补充空白</option><option value="overwrite">全部覆盖</option></select></label>
 <div className="option">遇到未识别字段<span className="subtle">本页填完后集中确认</span></div>
 {toggle('advance','自动进入下一页','只点击明确的下一步，网站可能在翻页时保存信息。')}
 {toggle('autoAdd','自动新增经历')}</section>
 <section className="card"><h2><Bookmark/>记忆与隐私</h2>
 {toggle('remember','默认勾选「记住」','未勾选的答案仅用于本次网申')}
 <label className="option">新建映射的默认范围<select className="ctrl" value={s.siteOnly?'local':'all'} onChange={e=>set({siteOnly:e.target.value==='local'})}><option value="local">仅当前网站</option><option value="all">所有网站</option></select></label>
 {toggle('record','记录提交成功的申请','仅记录公司、岗位、投递时间和网址')}
 {toggle('duplicates','提醒重复投递')}
 </section><section className="card spread"><strong><ShieldCheck color="#19ac64"/>　最终提交由你完成</strong><Lock size={18}/></section>
 <section className="card"><h2><Database/>本地数据</h2><div className="option"><div>清空全部数据<div className="subtle">移除资料、附件、规则和投递历史。此操作无法撤销。</div></div>
 <button className="btn red" onClick={async()=>{if(!confirm('确认永久清空所有个人信息、方案、附件、映射、设置和投递历史？'))return;await chrome.runtime.sendMessage({action:'reset'});await resetAll();location.reload()}}>清空数据</button></div></section></div>
}
export function RulesPage({state,notify}:Props){
 const {rules,data}=state
 const [q,setQ]=useState(''),[site,filter]=useState(''),[tab,select]=useState(0)
 const [editing,edit]=useState<Rule>()
 const shown=rules.filter(r=>(!site||r.site===site)&&(!tab||(tab===1?r.site!=='*':r.site==='*'))&&[r.group,r.label,r.field,r.site].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 const groupNames=Array.from(new Set([...Object.keys(SCHEMA),...Object.keys(data.profile)]))
 const importRules=async(file?:File)=>{
   if(!file)return
   try{const list=parseRules(JSON.parse(await file.text()))
    await update(s=>{for(const rule of list)if(!s.rules.some(r=>r.site===rule.site&&r.label===rule.label&&r.context===rule.context))s.rules.push(rule)})
    notify('导入完成，已有规则保持不变')
   }catch{notify('无法识别规则文件，请选择本插件导出的规则 JSON')}
 }
 return <div className="desk"><div className="top spread"><h1>字段记忆</h1><div className="wrap"><label className="btn cursor-pointer"><Upload size={16}/>导入规则<input type="file" hidden accept=".json" onChange={e=>{void importRules(e.target.files?.[0]);e.target.value=''}}/></label><button className="btn" onClick={()=>download('字段映射规则.json',rules)}><Download size={16}/>导出规则</button><button className="btn main" onClick={()=>edit({id:uid(),label:'',site:state.settings.siteOnly?'':'*',group:'基本信息',field:'姓名'})}><Plus size={18}/>新增规则</button></div></div>
 <div className="card"><div className="tabs">{['全部规则','网站规则','通用规则'].map((v,i)=><button key={v} className={tab===i?'chosen':''} onClick={()=>{select(i);filter('')}}>{v}</button>)}</div>
 <div className="hint"><Bookmark size={19}/>这里只保存字段对应关系，不保存填写的答案。</div>
 <div className="filter spread"><SearchBox q={q} set={setQ}/><select className="ctrl" aria-label="筛选网站" style={{width:190}} value={site} onChange={e=>filter(e.target.value)}><option value="">全部网站</option>{Array.from(new Set(rules.map(r=>r.site))).map(v=><option key={v} value={v}>{v==='*'?'通用':v}</option>)}</select></div>
 {shown.length?<div style={{overflowX:'auto'}}><table><thead><tr>{['网页字段','','信息库字段','适用范围','操作'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{shown.map(r=><tr key={r.id}><td><strong>{r.label}</strong></td><td><ArrowRight size={18} color="#0866fa"/></td><td><span className="subtle">{r.group}　›　</span>{r.field}</td><td><span className="chip">{r.site==='*'?<Globe size={16}/>:<Monitor size={16}/>}{r.site==='*'?'所有网站':r.site}</span></td><td><div className="wrap"><button className="link" onClick={()=>edit(r)}>编辑</button><button aria-label="删除规则" className="subtle" onClick={()=>{if(confirm('删除该映射规则？'))void update(d=>{d.rules=d.rules.filter(x=>x.id!==r.id)})}}><Trash2 size={16}/></button></div></td></tr>)}</tbody></table><p className="subtle">共 {shown.length} 条规则</p></div>:<Blank title={rules.length?'没有匹配的规则':'还没有字段记忆'}>在侧边栏关联网页字段时，勾选「记住对应关系」即可添加。</Blank>}
 </div>
 {editing&&<div className="dialog"><form className="card" onSubmit={async e=>{
   e.preventDefault()
   try{
     const site=editing.site==='*'?'*':new URL((/^https?:\/\//i.test(editing.site)?'':'https://')+editing.site.trim()).hostname
     if(!site||!editing.label.trim())throw Error()
     await saveRule({...editing,site,label:editing.label.trim()});notify('规则已保存');edit(undefined)
   }catch{notify('请填写有效的网站域名和字段名称')}
 }}><h2>字段对应关系</h2><label>网页字段<input autoFocus className="ctrl" required placeholder="例如 第一主修学科" value={editing.label} onChange={e=>edit({...editing,label:e.target.value})}/></label>
 <label>资料分类<select className="ctrl" value={editing.group} onChange={e=>edit({...editing,group:e.target.value,field:columns(data.profile,e.target.value)[0]??''})}>{groupNames.map(g=><option key={g}>{g}</option>)}</select></label>
 <label>目标字段<select className="ctrl" required value={editing.field} onChange={e=>edit({...editing,field:e.target.value})}>{columns(data.profile,editing.group).map(f=><option key={f}>{f}</option>)}</select></label>
 <label>网站域名（* 表示所有网站）<input className="ctrl" required placeholder="jobs.example.com" value={editing.site} onChange={e=>edit({...editing,site:e.target.value})}/></label>
 <div className="spread"><button className="btn" type="button" onClick={()=>edit(undefined)}>取消</button><button className="btn main">保存规则</button></div></form></div>}</div>
}
function siteName(url:string){
 try{return new URL(url).hostname}catch{return url}
}
export function HistoryPage({notify}:Pick<Props,'notify'>){
 const [rows,setRows]=useState<Application[]>([]),[q,setQ]=useState(''),[since,setSince]=useState(''),[to,setTo]=useState(''),[asc,setAsc]=useState(false)
 const [adding,setAdding]=useState(false)
 function reset(){setQ('');setSince('');setTo('')}
 useEffect(()=>{const sub=liveQuery(()=>db.history.orderBy('time').reverse().toArray()).subscribe(setRows);return ()=>sub.unsubscribe()},[])
 const shown=rows.filter(x=>{const day=new Date(x.time).toLocaleDateString('sv-SE');return (!since||day>=since)&&(!to||day<=to)&&[x.company,x.position,x.url].join(' ').toLowerCase().includes(q.trim().toLowerCase())})
 if(asc)shown.reverse()
 function csv(){
  function quote(x:string){return '"'+(/^[=+\-@\t\r]/.test(x)?"'":'')+x.replaceAll('"','""')+'"'}
  download('投递历史.csv','\ufeff公司名称,投递岗位,投递时间,公司网址\r\n'+shown.map(r=>[r.company,r.position,new Date(r.time).toLocaleString('zh-CN',{hour12:false}),r.url].map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8')
 }
 return <div className="desk history-panel"><div className="top spread"><h1>投递历史</h1><div className="wrap">
   <button className="btn" disabled={!shown.length} onClick={csv}><Download size={18}/>导出 CSV</button>
   <button className="btn main" onClick={()=>setAdding(true)}><Plus size={18}/>手动添加</button>
 </div></div>
 <div className="card"><div className="filter wrap"><SearchBox q={q} set={setQ} placeholder="搜索公司、岗位或网址"/><input className="ctrl" style={{width:158}} aria-label="起始日期" type="date" value={since} onChange={e=>setSince(e.target.value)}/>至<input type="date" className="ctrl" style={{width:158}} aria-label="结束日期" value={to} onChange={e=>setTo(e.target.value)}/><button className="link" onClick={reset}>重置</button></div>
 <div style={{overflowX:'auto'}}><table><thead><tr><th>公司名称</th><th>投递岗位</th><th><button onClick={()=>setAsc(!asc)}>投递时间 {asc?'↑':'↓'}</button></th><th>公司网址</th></tr></thead>
   <tbody>{shown.map(r=><tr key={r.time}>
     <td><strong>{r.company||siteName(r.url)}</strong>{r.company&&<span className="subtle history-site">{siteName(r.url)}</span>}</td>
     <td>{r.position||'—'}</td>
     <td>{new Date(r.time).toLocaleString('zh-CN',{hour12:false})}</td>
     <td><div className="spread"><a className="link" href={r.url} target="_blank" rel="noopener noreferrer" title={r.url}>查看投递<ExternalLink size={15}/></a><button aria-label="删除记录" className="subtle" onClick={()=>{if(confirm('删除这条本地投递记录？'))void db.history.delete(r.time)}}><Trash2 size={16}/></button></div></td>
   </tr>)}</tbody></table></div>
 {!shown.length&&<Blank history title={rows.length?'没有匹配的投递':'还没有投递记录'}>{rows.length?'换个关键词，或重置日期筛选。':'插件会记录已确认提交成功的投递。以前投过的网站，可以点右上角「手动添加」。'}</Blank>}
 <div className="subtle mt-4">共 {shown.length} 条投递 · {new Set(shown.map(x=>siteName(x.url))).size} 个网站</div></div>
 {adding&&<HistoryDialog close={saved=>{setAdding(false);if(saved){reset();notify('已添加投递记录')}}}/>}</div>
}
