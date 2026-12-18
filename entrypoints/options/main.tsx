import {createRoot} from 'react-dom/client'
import {useRef,useState,useEffect,lazy,Suspense} from 'react'
import {BriefcaseBusiness,BookUser,Link2,Settings,FileText,ShieldCheck} from 'lucide-react'
import {Brand,useStore,useToast} from '../../src/ui'
import {db,update} from '../../src/store'
import {uid,type Profile,type Bundle} from '../../src/model'
import {download,parseData} from '../../src/logic'
import {ProfilePage,ResumePage,type ProfileProps} from '../../src/profile'
import {EditConflict,mergeBundle} from '../../src/profile/save'
import {RulesPage,SettingsPage,HistoryPage} from './Pages'
import '../../src/common.css'
import './style.css'
const ImportPage=lazy(()=>import('../../src/importer').then(v=>({default:v.ImportPage})))
const menu=[['resume','简历管理',FileText],['profile','个人信息库',BookUser],['rules','字段记忆',Link2],['history','投递历史',BriefcaseBusiness],['settings','插件设置',Settings]] as const
function route(){return location.hash.slice(1)||'resume'}
function App(){
 const state=useStore(),{notify,toast}=useToast()
 const [page,setPage]=useState(route), [file,setFile]=useState<File>(), [group,initial]=useState<string>()
 const upload=useRef<HTMLInputElement>(null),json=useRef<HTMLInputElement>(null)
 const targetPlan=useRef<string|undefined>(undefined)
 const [saving,setSaving]=useState(false)
 const [version,remount]=useState(0)
 useEffect(()=>{
  const change=()=>{setFile(undefined);setPage(route())}
  window.addEventListener('hashchange',change)
  return ()=>window.removeEventListener('hashchange',change)
 },[])
 if(!state)return <div className="p-5">正在打开本地信息库…</div>
 const data=state.data
 function go(next:string,start?:string){
  if((file||document.querySelector('.profile-page[data-dirty=true]'))&&!confirm('尚有未保存的内容，确定离开？'))return
  setFile(undefined);initial(start);setPage(next);window.history.replaceState(null,'','#'+next);window.scrollTo(0,0)
 }
 function saveError(error:unknown){
  return error instanceof EditConflict ? error.message : '未能保存，请检查本机存储空间'
 }
 async function save(next:Bundle,base=data){
  setSaving(true)
  try{
   await update(v=>{v.data=mergeBundle(base,next,v.data)})
   return true
  }catch(error){notify(saveError(error));return false}
  finally{setSaving(false)}
 }
 // File bytes, the attachment index, plan binding and any imported fields
 // commit together. Failed writes must never leave a dangling file reference.
 const addFile=async(file:File,kind:string,planId?:string,profile:Profile=data.profile)=>{
  if(file.size>30*1024*1024)throw Error('请使用不超过 30 MB 的文件')
  const meta={id:uid(),name:file.name,size:file.size,type:file.type,kind}
  if(planId&&!data.plans.some(p=>p.id===planId))throw new EditConflict()
  const plans=data.plans.map(p=>p.id===planId?{...p,attachmentId:meta.id}:p)
  const next={...data,plans,profile,files:[...data.files,meta]}
  await db.transaction('rw',db.files,db.state,async()=>{
    await db.files.put(file,meta.id)
    await update(s=>{s.data=mergeBundle(data,next,s.data)})
  })
  return meta
 }
 const removeFile=(id:string)=>db.transaction('rw',db.files,db.state,async()=>{
  const plans=data.plans.map(p=>p.attachmentId===id?{...p,attachmentId:undefined}:p)
  const next={...data,plans,files:data.files.filter(f=>f.id!==id)}
  await db.files.delete(id)
  await update(s=>{s.data=mergeBundle(data,next,s.data)})
 })
 const previewFile=async(id:string)=>{
  const f=await db.files.get(id)
  if(!f)return notify('附件不存在，请重新上传')
  const url=URL.createObjectURL(f)
  const name=data.files.find(x=>x.id===id)?.name
  const a=document.createElement('a')
  a.href=url;a.rel='noopener noreferrer'
  if(/^(application\/pdf|image\/(png|jpeg|webp))$/.test(f.type))a.target='_blank'
  else a.download=name||'附件'
  a.click();window.setTimeout(()=>URL.revokeObjectURL(url),120000)
 }
 const props:ProfileProps={data,onChange:save,onJSON:()=>json.current?.click(),initialPlan:targetPlan.current,
 onImport:planId=>{targetPlan.current=planId||data.active;upload.current?.click()},onExport:()=>{
  if(confirm('备份包含个人资料、方案和填写权限，不包含附件原件、投递历史与网站规则。请将 JSON 文件保存在本机安全位置。')){
   download('网申助手-个人资料.json',{...data,files:[],plans:data.plans.map(p=>({...p,attachmentId:undefined}))})
  }
 },goProfile:g=>go('profile',g),initialGroup:group,addFile,previewFile,removeFile,notify}
 async function open(f?:File){
  if(!f)return
  try{
   if(f.size>30*1024*1024)throw Error('请使用不超过 30 MB 的文件')
   if(/\.json$/i.test(f.name)){
    const parsed=parseData(JSON.parse(await f.text()))
    if(!confirm('将导入 '+Object.keys(parsed.profile).length+' 类资料并替换当前个人资料和简历方案。已有附件会保留，需重新绑定。确定继续？'))return
    setSaving(true)
    try {
      await update(d=>{
        if(JSON.stringify(d.data)!==JSON.stringify(data))throw new EditConflict()
        d.data={...parsed,files:d.data.files}
      })
      targetPlan.current=parsed.active
      remount(v=>v+1);setFile(undefined);notify('信息库已更新')
    }catch(e){notify(saveError(e))}
    finally{setSaving(false)}
   }else if(/\.(pdf|docx)$/i.test(f.name))setFile(f)
   else notify('请选择 PDF、DOCX 或 JSON 文件')
  }catch(err){notify(err instanceof SyntaxError?'JSON 文件无法解析，请检查格式':err instanceof Error?err.message:'请检查文件内容')}
 }
 async function onConfirm(merged:Profile){
  if(!file)return
  const plan=data.plans.find(p=>p.id===targetPlan.current)
  if(!plan)return notify('原简历方案已删除，请返回简历管理并重新选择方案。')
  const bind=!plan.attachmentId||confirm('「'+plan.name+'」已有附件。是否改用本次导入的文件？取消会保留原绑定。')
  setSaving(true)
  try{
   await addFile(file,'简历',bind?plan.id:undefined,merged)
   setFile(undefined);setPage('resume');notify('已保存资料和原始附件')
  }catch(error){notify(saveError(error))}
  finally{setSaving(false)}
 }
 return <div className="workspace" aria-busy={saving}><aside className="rail" inert={saving}><Brand/>{menu.map(([id,title,Icon])=><button key={id} className={page===id?'current':''} onClick={()=>go(id)}><Icon size={23}/>{title}</button>)}
 <svg className="flight" viewBox="0 0 190 113"><path d="M5 86 Q 71 112 77 68 C 80 33 26 70 70 82 Q 100 94 149 41" fill="none" strokeWidth={2} stroke="#70afff" strokeDasharray="6 6"/><image href="/icon/plane.svg" x="113" y="10" width="68" height="68"/></svg>
 <small><ShieldCheck size={22} color="#18b366"/>数据保存在本机</small></aside>
 <main className="work" inert={saving} key={version}>
 <input hidden type="file" ref={upload} accept=".pdf,.docx,.json" onChange={e=>{void open(e.target.files?.[0]);e.target.value=''}}/>
 <input hidden type="file" ref={json} accept=".json" onChange={e=>{void open(e.target.files?.[0]);e.target.value=''}}/>
 {file?<Suspense fallback="正在打开校对页面…"><ImportPage key={file.name+file.lastModified} file={file} profile={data.profile} onCancel={()=>setFile(undefined)} onConfirm={onConfirm} onReupload={()=>upload.current?.click()} notify={notify}/></Suspense>:
 page==='profile'?<ProfilePage {...props}/>:page==='settings'?<SettingsPage state={state} notify={notify}/>:page==='history'?<HistoryPage notify={notify}/>:page==='rules'?<RulesPage state={state} notify={notify}/>:<ResumePage {...props}/>}
 </main>{toast}</div>
}
createRoot(document.getElementById('root')!).render(<App/>)
