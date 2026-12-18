import {useEffect,useRef,useState} from 'react'
import {ArrowRight,BookUser,CheckCircle2,Clock3,FileText,History,MapPin,Pause,Play,RefreshCw,SlidersHorizontal,Square,Undo2,Upload} from 'lucide-react'
import {type Store,db,remember,saveRule} from '../../src/store'
import {SCHEMA,uid,type FieldResult,type Mode,type EngineInput} from '../../src/model'
import {activeData} from '../../src/logic'
import {request,ensureScript,pending,type SiteInfo} from '../../src/bridge'
import {type Choice,initial,Issue,Reminder,Uploads} from './Review'

const wait=(ms:number)=>new Promise<void>(resolve=>window.setTimeout(resolve,ms))
const success=(r:FieldResult)=>['same','filled','skipped'].includes(r.status)
const manager=(view:string)=>void chrome.tabs.create({url:chrome.runtime.getURL('options.html#'+view)})
type Props={state:Store;notify:(s:string)=>void}
type Phase='ready'|'working'|'paused'|'review'|'done'|'moving'
type Range='flow'|'page'|'group'

export function Assistant(props:Props){
 const [tab,setTab]=useState<number>()
 useEffect(()=>{
   let win=-1
   const handle=(info:chrome.tabs.OnActivatedInfo)=>{if(info.windowId===win)setTab(info.tabId)}
   chrome.tabs.onActivated.addListener(handle)
   void chrome.tabs.query({active:true,currentWindow:true}).then(([t])=>{if(t){setTab(t.id);win=t.windowId}})
   return ()=>chrome.tabs.onActivated.removeListener(handle)
 },[])
 return tab?<Tab key={tab} {...props} tab={tab}/>:<div className="side">请打开目标招聘网页。</div>
}
function Tab({tab,state,notify}:Props&{tab:number}){
 const {settings,data}=state
 const [selected,select]=useState(data.active),[mode,setMode]=useState<Mode>(settings.mode)
 const [range,setRange]=useState<Range>(settings.advance?'flow':'page'),[scope,setScope]=useState('教育经历')
 const [site,setSite]=useState<SiteInfo>(),[phase,setPhase]=useState<Phase>('ready')
 const [rows,results]=useState<FieldResult[]>([]),[status,say]=useState('')
 const [choices,edit]=useState<Record<string,Choice>>({})
 const [progress,report]=useState({done:0,total:0})
 const [duplicate,warn]=useState(''),[index,page]=useState(1)
 const [resume,resumeAt]=useState(0)
 const progressKey='progress:'+tab
 const generation=useRef(0),alive=useRef(true),busy=useRef(false)
 const current=useRef<SiteInfo>(undefined),paused=useRef(false)
 const {profile,policy,plan}=activeData(data,selected)
 const configured=Object.values(data.profile).some(rows=>rows.some(r=>Object.values(r.fields).some(Boolean)))
 const working=phase==='working'||phase==='paused'||phase==='moving'
 const issues=rows.filter(pending),blocked=rows.filter(r=>r.status==='blocked')
 const canUndo=rows.some(r=>r.status==='filled')
 const totals=rows.reduce((m,x)=>{
  const group=x.group||'其他字段'
  const subtotal=m.get(group)||[0,0]
  subtotal[1]++;if(success(x))subtotal[0]++
  m.set(group,subtotal);return m
 },new Map<string,number[]>())
 const doneCount=working?progress.done:rows.filter(success).length
 const total=working?progress.total:rows.length
 const live=(g:number)=>g===generation.current&&alive.current
 function reset(info?:SiteInfo){
   current.current=info;setSite(info);results([]);edit({});setPhase('ready');report({done:0,total:0});say('');page(1);resumeAt(0)
 }
 const setStatus=(s:string)=>{say(s);busy.current=false;setPhase('done')}
 async function probe(){
   await ensureScript(tab)
   return request<SiteInfo>(tab,{op:'info'})
 }
 async function readPage(context=false){
   if(!alive.current||busy.current)return
   try{
     const info=await probe()
     if(!alive.current||busy.current)return
     const fresh=info.doc!==current.current?.doc
     if(fresh||info.signature!==current.current?.signature)reset(info)
     current.current=info;setSite(info)
     if(info.success)say('网页显示投递成功，可在投递历史中查看已识别的记录。')
     const key='target:'+tab
     const session=await chrome.storage.session.get([key,progressKey])
     const pendingTime=Number(session[key]||0)
     const prior=session[progressKey] as {at:number;origin:string;position:string;plan:string;index:number;range:Range;scope:string}|undefined
     if(fresh&&prior&&prior.origin===info.origin&&!info.success&&Date.now()-prior.at<1800000&&
       (!prior.position||prior.position===info.job.position)&&data.plans.some(p=>p.id===prior.plan)){
        select(prior.plan);resumeAt(prior.index);setRange(prior.range);setScope(prior.scope)
        say('上次在第 '+prior.index+' 页填写。继续时会重新检查当前页，未记住的答案不会从插件恢复。')
     }
     if(context||Date.now()-pendingTime<8000){
       void chrome.storage.session.remove(key)
       const target=await request<FieldResult|null>(tab,{op:'target'},info.doc)
       if(!target)return notify('请在网页输入框内点击鼠标右键')
       results([target]);edit({});setPhase('review');say('单个字段填写')
     }
   }catch{
     if(!busy.current){reset();say('请打开招聘网页，再点击浏览器工具栏中的纸飞机图标，允许本次填写。')}
   }
 }
 useEffect(()=>{
   alive.current=true
   let timer=0
   const listener=(m:any,sender:chrome.runtime.MessageSender)=>{
     if(sender.id!==chrome.runtime.id||(sender.tab?.id??m.tab)!==tab)return
     if(m.event==='opened'||m.event==='choose')void readPage(m.event==='choose')
     if(m.event==='recorded'){say('投递成功，已记录在本机。');notify('已添加投递历史')}
     if(m.doc!==current.current?.doc)return
     if(m.event==='progress')report({done:m.done,total:m.total})
     if(m.event==='focusIssue')document.querySelector('[data-issue="'+m.id+'"]')?.scrollIntoView({block:'center',behavior:'smooth'})
   }
   const navigation=(id:number,change:{status?:string;url?:string})=>{
     if(tab!==id||busy.current)return
     if(change.status==='loading'){generation.current++;reset()}
     if(change.status==='complete'||change.url){window.clearTimeout(timer);timer=window.setTimeout(()=>void readPage(),380)}
   }
   chrome.runtime.onMessage.addListener(listener)
   chrome.tabs.onUpdated.addListener(navigation)
   void readPage()
   return ()=>{
     alive.current=false;generation.current++
     clearTimeout(timer);chrome.runtime.onMessage.removeListener(listener);chrome.tabs.onUpdated.removeListener(navigation)
     if(busy.current)void request(tab,{op:'stop'}).catch(()=>{})
   }
 },[tab])
 useEffect(()=>{
   warn('')
   if(!site||!site.job.company||!site.job.position||!settings.duplicates)return
   let active=true
   void db.history.where('[company+position]').equals([site.job.company,site.job.position]).last().then(v=>{
     if(v&&active)warn('这个岗位已有投递记录 · '+new Date(v.time).toLocaleDateString())
   })
   return ()=>{active=false}
 },[site?.job.company,site?.job.position,settings.duplicates])
 useEffect(()=>{select(data.active)},[data.active])
 useEffect(()=>{setMode(settings.mode);setRange(settings.advance?'flow':'page')},[settings.mode,settings.advance])
 const stop=async(undo=false)=>{
   generation.current++;busy.current=false;paused.current=false
   try{
     await request(tab,{op:undo?'undo':'stop'},site?.doc)
     await chrome.storage.session.remove(progressKey)
     if(undo){reset(site);say('已尝试恢复本页内容，网站已保存的数据请手动核对。')}
     else setStatus('任务已停止，可以检查当前网页。')
   }catch{setStatus('页面已变化，请重新识别')}
 }
 async function pause(){
   const on=!paused.current
   try{await request(tab,{op:on?'pause':'resume'},site?.doc)
     paused.current=on;setPhase(on?'paused':'working')
   }catch{void stop()}
 }
 function showResults(list:FieldResult[]){
   results(list);edit({});report({done:list.length,total:list.length})
 }
 async function handleRun(continueOnly=false){
   if(busy.current||!site)return
   if(!continueOnly&&duplicate&&!confirm(duplicate+'，仍要继续填写吗？'))return
   if(!continueOnly&&mode==='overwrite'&&!confirm('将覆盖本页及后续自动填写页面中匹配到的原值，确认继续？'))return
   const g=++generation.current
   const initialPage=continueOnly?index:resume||1
   resumeAt(0)
   paused.current=false;busy.current=true;say('');setPhase('working')
   try{
     let info=await probe()
     if(!live(g))return
     if(info.doc!==site.doc||info.origin!==site.origin){reset(info);return setStatus('网页已变化，核实后请重新开始。')}
     if(info.success)return setStatus('当前页面已显示投递成功')
     if(!continueOnly)await request(tab,{op:'begin'},info.doc)
     for(let i=initialPage;i<=20&&live(g);i++){
       current.current=info;setSite(info);page(i)
       if(!continueOnly){
         if(info.success)return setStatus('当前页面已显示投递成功')
         setPhase('working');showResults([])
         await chrome.storage.session.set({[progressKey]:{origin:info.origin,position:info.job.position,plan:plan.id,range,scope,index:i,at:Date.now()}})
         if(!live(g))return
         const input:EngineInput={profile,policy,rules:state.rules.filter(r=>r.site==='*'||r.site===info.host),mode,scope:range==='group'?scope:undefined,autoAdd:settings.autoAdd}
         const list=await request<FieldResult[]>(tab,{op:'fill',input},info.doc)
         if(!live(g))return
         while(paused.current&&live(g))await wait(120)
         if(!live(g))return
         showResults(list)
         if(list.some(r=>pending(r)||r.status==='blocked')){
           busy.current=false;setPhase('review');say('本页已检查，请集中核对下方项目。');return
         }
         if(!list.length)return setStatus('没有找到可填写的字段。请检查页面或手动继续。')
       }
       if(range!=='flow')return setStatus('已完成本次填写，请在网页检查。')
       if(i===20)return setStatus('连续填写已到 20 页，请核对后继续。')
       setPhase('moving')
       let reason=''
       try{reason=await request<string>(tab,{op:'next'},info.doc)}
       catch{/* Full page navigation can disconnect the message port. Re-scan only if a new page appears. */}
       if(!live(g))return
       if(reason)return setStatus(reason)
       let next:SiteInfo|undefined
       for(let j=0;j<20&&live(g);j++){
         await wait(400)
         try{
           const candidate=await probe()
           if(candidate.origin!==info.origin)return setStatus('已进入其他网站，请重新授权。')
           if(candidate.doc!==info.doc||candidate.signature!==info.signature){
             next=candidate
             if(next.fields||next.success)break
           }
         }catch{/* loading */}
       }
       if(!live(g))return
       if(!next)return setStatus('页面没有切换，请检查校验提示或手动继续。')
       await wait(250)
       if(!live(g))return
       info=await probe()
       if(info.origin!==site.origin)return setStatus('网站已切换，任务已停止。')
       continueOnly=false
     }
   }catch{if(live(g))setStatus('网页已更新或访问权限不足，请重新点击插件图标。')}
   finally{if(live(g))busy.current=false}
 }
 function skip(id:string){
   if(id!=='context')void request(tab,{op:'keep',id},site?.doc).catch(()=>{})
   results(prev=>prev.map(x=>x.id===id?{...x,status:'skipped'}:x))
 }
 async function confirmChanges(){
   if(!site||busy.current)return
   const applied:FieldResult[]=[]
   busy.current=true
   try{
     for(const item of issues){
       const d=choices[item.id]??initial(item,settings.remember)
       if(!d.value.trim())continue
       if(d.group&&d.field&&policy[d.group+'.'+d.field]==='never'){notify('该字段已设为禁止填写');return}
       if(d.entry&&d.entry!=='intro'&&d.group&&profile[d.group]?.length>1&&!profile[d.group]?.some(r=>r.id===d.entry)){notify('请指定一条经历');return}
       if(d.group&&profile[d.group]?.length>1&&!d.entry){notify('请选择要关联的经历');return}
       const ok=await request(tab,{op:'apply',id:item.id,value:d.value},site.doc)
       if(!ok){notify('「'+item.label+'」未能写入，请在网页手动处理');continue}
       if(d.group&&d.field){
         if(d.save){
           try{await remember(d.group,d.field,d.entry,d.value,plan.id,item.label)}
           catch{notify('已填入网页，未能记住「'+item.label+'」，请在信息库核对完整资料。')}
         }
         if(d.map&&item.label)await saveRule({id:uid(),site:settings.siteOnly?site.host:'*',label:item.label,group:d.group,field:d.field})
       }
       applied.push(item)
     }
   }catch{notify('页面或资料已变化，请重新检查')}
   finally{
     busy.current=false
     results(prev=>prev.map(row=>applied.includes(row)?{...row,status:'filled'}:row))
   }
   if(applied.length!==issues.length){say('请填写剩余答案，或选择「跳过」。');return}
   if(issues[0]?.id==='context'||range!=='flow'){setStatus('已填写，请核对网页。');return}
   void handleRun(true)
 }
 const configure=<div className="dual"><label className="selection"><FileText size={17}/><select aria-label="简历方案" value={plan.id} disabled={working||issues.length>0} onChange={e=>select(e.target.value)}>{data.plans.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 <label className="selection"><SlidersHorizontal size={17}/><select aria-label="填写模式" value={mode} disabled={working} onChange={e=>setMode(e.target.value as Mode)}><option value="smart">智能对比</option><option value="empty">仅补充空白</option><option value="overwrite">全部覆盖</option></select></label></div>
 return <main className="side">
  <div className="job"><h1>{site?.job.position||'网申自动填写'}</h1><p>{[site?.job.company,site?.host].filter(Boolean).join(' · ')||'打开招聘官网后，点击插件图标'}</p>
   <svg className="trail" aria-hidden="true" viewBox="0 0 125 70"><path d="M1 51 C45 80 56 20 26 36 C6 50 59 72 95 34" fill="none" strokeWidth={2.2} stroke="#6db0ff" strokeDasharray="5 5"/><image href="/icon/plane.svg" x="72" y="2" width="52" height="52"/></svg></div>
  {!configured?<section className="card empty"><Upload size={40} strokeWidth={1.5}/><h2 style={{justifyContent:'center'}}>先添加一份简历</h2><p className="subtle">上传 PDF、Word、JSON，或手动录入。<br/>简历保存在当前浏览器中。</p><button className="btn main primary" onClick={()=>manager('resume')}>打开简历管理 <ArrowRight size={17}/></button></section>:<>
  {configure}
  <div className={range==='group'?'dual':''}>
    <select className="ctrl" aria-label="填写范围" value={range} disabled={working} onChange={e=>setRange(e.target.value as Range)}>
     <option value="flow">全流程 · 自动进入下一页</option><option value="page">仅填写当前页面</option><option value="group">指定模块</option>
    </select>
    {range==='group'&&<select className="ctrl" aria-label="资料模块" value={scope} disabled={working} onChange={e=>setScope(e.target.value)}>{[...new Set([...Object.keys(SCHEMA),...Object.keys(profile)])].map(g=><option key={g}>{g}</option>)}</select>}
  </div>
  {duplicate&&<div className="notice warn">{duplicate}</div>}
  {site&&!working&&!rows.length&&!site.success&&<section className="card preflight">
    <div className="spread"><h2>本页识别 <span className="counter">{site.fields} 项</span></h2>
      <button className="link" onClick={()=>void readPage()} aria-label="重新扫描"><RefreshCw size={16}/>重新扫描</button></div>
    {site.sections.map(([name,n])=><div className="summary spread" key={name}><span><FileText size={16} color="#5388e2"/>{name}</span><em>{n} 项</em></div>)}
    {!site.fields&&<p className="subtle">未发现常规表单。进入填写页面后可重新扫描。</p>}
  </section>}
  {!working&&!rows.length&&<div className="mt-4"><button className="btn main primary" disabled={!site||site.success} onClick={()=>void handleRun()}><Play size={17}/>一键填写</button>
  <p className="tiny starttip">{range==='flow'?'网页可能在翻页时保存资料。':''}最终提交由你完成。</p></div>}
  {(working||rows.length>0)&&<section className="card">
    <div className="spread"><h2>{phase==='moving'?'正在进入下一页':phase==='paused'?'已暂停':range==='flow'?'第 '+index+' 页进度':'本页进度'}</h2><span className="subtle"><strong style={{color:'#0866fa',fontSize:18}}>{doneCount}</strong> / {total}</span></div>
    <div className="bar"><i style={{width:(total?100*doneCount/total:0)+'%'}}/></div>
    {Array.from(totals).map(([title,[n,m]])=><div key={title} className="summary spread"><span>{m===n?<CheckCircle2 size={19} color="#12aa65"/>:<Clock3 size={19} color="#e99a11"/>}{title}</span><em>{n} / {m}</em></div>)}
    {working&&<div className="actions">{phase!=='moving'&&<button className="btn" onClick={()=>void pause()}>{phase==='paused'?<Play size={15}/>:<Pause size={15}/>}{phase==='paused'?'继续':'暂停'}</button>}<button className="btn red" onClick={()=>void stop()}><Square size={14}/>停止任务</button></div>}
    {!working&&<details className="mt-3"><summary className="subtle">查看字段明细</summary>{rows.map(r=><button key={r.id} className="spread w-full mt-2" onClick={()=>void request(tab,{op:'locate',id:r.id},site?.doc).catch(()=>{})}><span className="tiny"><MapPin size={13}/> {r.label}</span><span className="tiny">{({same:'内容一致',filled:'已填写',skipped:'已跳过',blocked:'需手动',review:'待确认',missing:'缺失',failed:'未写入',conflict:'有差异'})[r.status]}</span></button>)}</details>}
  </section>}
  {status&&<div className="notice">{status}</div>}
  {!!site&&site.uploads.length>0&&!working&&<Uploads tab={tab} site={site} data={data} selected={plan.attachmentId} notify={notify}/>}
  {!working&&blocked.length>0&&<section className="card"><h2>请在网页处理</h2>{blocked.map(r=><button key={r.id} className="link tiny" style={{textAlign:'left',display:'block'}} onClick={()=>void request(tab,{op:'locate',id:r.id},site?.doc).catch(()=>{})}>{r.label} · {r.reason}</button>)}</section>}
  {!working&&!!issues.length&&<section className="card"><h2>待确认 <span className="counter">{issues.length}</span></h2>
    {issues.map(r=><Issue key={r.id} item={r} profile={profile} policy={policy} siteOnly={settings.siteOnly} value={choices[r.id]??initial(r,settings.remember)}
      onChange={v=>edit(old=>({...old,[r.id]:v}))} skip={()=>skip(r.id)} focus={()=>void request(tab,{op:'locate',id:r.id},site?.doc).catch(()=>{})}/>)}
    <Reminder/></section>}
  {rows.length>0&&!working&&<>
    <div className="actions"><button className="btn" disabled={!canUndo} onClick={()=>void stop(true)}><Undo2 size={17}/>撤销</button>
    {phase==='review'&&(issues.length>0||range==='flow')?<button className="btn main" onClick={()=>void confirmChanges()}>{range==='flow'&&issues[0]?.id!=='context'?'确认并继续':'确认填写'}<ArrowRight size={16}/></button>:
    <button className="btn main" onClick={()=>void handleRun()}><RefreshCw size={16}/>重新填写</button>}</div>
    {phase==='review'&&<button className="link tiny mt-2" onClick={()=>{reset(site);void readPage()}}>返回选择简历</button>}
  </>}
  </>}
  <div className="footer"><button onClick={()=>manager('resume')}><FileText size={15}/>简历管理</button><button onClick={()=>manager('profile')}><BookUser size={15}/>信息库</button><button onClick={()=>manager('history')}><History size={15}/>投递历史</button></div>
  {configured&&<p className="tiny text-center mt-4">单个字段可在输入框中右键选择「网申助手」。</p>}
 </main>
}
