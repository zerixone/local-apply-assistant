import {defineContentScript} from 'wxt/utils/define-content-script'
import {type FieldResult} from '../src/model'
import {type Request,pending} from '../src/bridge'
import * as engine from '../src/engine'
import {describe,visible,targetSelector} from '../src/engine/dom'
import {controlsFor,employmentOnly,separateInternships} from '../src/engine/layout'
import {groupFor,guard,match} from '../src/engine/match'
import {jobInfo,isSubmitTarget,submissionSucceeded} from '../src/jobs'

export default defineContentScript({
 registration:'runtime',
 main(){
   const global=globalThis as any
   if(global.__localApplyInstalled)return
   global.__localApplyInstalled=true
   const doc=Math.random().toString(36).slice(2)
   let context:HTMLElement|undefined
   let watching=false,timeout=0,observer:MutationObserver|undefined
   const uploads=()=>Array.from(document.querySelectorAll<HTMLInputElement>('input[type=file]:not(:disabled)')).filter(el=>
      !el.closest('form:has(input[type=password])')&&(visible(el)||!!el.closest('.ant-upload,.el-upload,.upload,label')))
   const send=(value:unknown)=>chrome.runtime.sendMessage(value).catch(()=>undefined)
   const signal=(event:string,payload={})=>send({event,doc,...payload})
   const info=()=>{
     const all=controlsFor(document)
     const controls=separateInternships(document,all)?all.filter(c=>!employmentOnly(c.context)):all
     const sections=new Map<string,number>()
     for(const control of controls){
       const group=match(control,{profile:{},mode:'smart',rules:[],policy:{},autoAdd:false}).group||groupFor(control.context)||'其他字段'
       sections.set(group,(sections.get(group)||0)+1)
     }
     return {job:jobInfo(),host:location.hostname,origin:location.origin,doc,success:submissionSucceeded(),fields:controls.length,
       sections:Array.from(sections),
       signature:controls.map(c=>c.context+'::'+c.label).join('|').slice(0,6000),
       uploads:uploads().map((el,id)=>({id,label:describe(el).label||'附件 '+(id+1),accept:el.accept}))}
   }
   const finishWatch=()=>{observer?.disconnect();window.clearTimeout(timeout);watching=false}
   function watch(){
     finishWatch()
     watching=true
     const check=()=>{
       if(watching&&submissionSucceeded()){
         finishWatch()
         void send({action:'success',job:jobInfo()})
       }
     }
     let timer=0
     observer=new MutationObserver(()=>{
       if(!timer)timer=window.setTimeout(()=>{timer=0;check()},250)
     })
     observer.observe(document.body||document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','style','class']})
     timeout=window.setTimeout(finishWatch,120000)
     check()
   }
   let tracking=false
   let activeRun=0
   document.addEventListener('click',e=>{
     if(!tracking||!e.isTrusted||!(e.target instanceof Element)||!isSubmitTarget(e.target)||submissionSucceeded())return
     void send({action:'armed',job:jobInfo()})
     watch()
   },true)
   document.addEventListener('contextmenu',e=>{
     const el=e.composedPath()[0]
     if(el instanceof Element)context=el.closest<HTMLElement>(targetSelector)??undefined
   },true)
   let marks:(()=>void)[]=[]
   const clear=()=>{marks.forEach(f=>f());marks=[]}
   function mark(rows:FieldResult[]){
     clear()
     for(const row of rows){
       const el=engine.getElement(row.id)
       if(!el||el.ownerDocument!==document||row.status==='blocked'||row.status==='skipped')continue
       const before=el.style.boxShadow
       const color=pending(row)?(row.status==='missing'||row.status==='failed'?'#ef6666':'#f3ac28'):'#29bf80'
       el.style.boxShadow='0 0 0 2px '+color+'88'
       const set=el.style.boxShadow
       const clicked=()=>{if(pending(row))void signal('focusIssue',{id:row.id})}
       el.addEventListener('click',clicked)
       marks.push(()=>{if(el.style.boxShadow===set)el.style.boxShadow=before;el.removeEventListener('click',clicked)})
     }
   }
   let items:FieldResult[]=[]
   async function run(msg:Request){
     switch(msg.op){
       case 'info':return info()
       case 'begin':tracking=true;await send({action:'begin',job:jobInfo()});return true
       case 'watch':tracking=true;watch();return true
       case 'fill':{
         const runId=++activeRun
         tracking=true
         clear()
         const next=await engine.fill(msg.input,(done,total)=>{void signal('progress',{done,total})})
         if(runId!==activeRun)return []
         items=next
         mark(items)
         return items
       }
       case 'stop':engine.stop();return true
       case 'clear':activeRun++;tracking=false;finishWatch();clear();engine.undoReset();items=[];return true
       case 'pause':case 'resume':engine.pause(msg.op==='pause');return true
       case 'undo':activeRun++;clear();await engine.undo();items=[];return true
       case 'next':return engine.nextPage()
       case 'keep':{
         const entry=items.find(x=>x.id===msg.id)
         if(entry&&entry.status!=='blocked'){entry.status='skipped';mark(items)}
         return !!entry
       }
       case 'locate':engine.focusField(msg.id);return true
       case 'target':{
         if(!context?.isConnected)context=document.activeElement?.closest<HTMLElement>(targetSelector)??undefined
         if(!context)return null
         const field=describe(context)
         const reason=guard(field)
         return {id:'context',label:field.label||'当前字段',group:'',field:'',status:reason?'blocked':'missing',reason}
       }
       case 'apply':{
         if(msg.id==='context')return !!context&&engine.setTarget(context,msg.value)
         const ok=await engine.setField(msg.id,msg.value)
         if(ok)mark(items)
         return ok
       }
       case 'file':{
         const fileInput=uploads()[msg.index]
         if(!fileInput||fileInput.files?.length||!msg.uri.startsWith('data:'))return false
         const blob=await (await fetch(msg.uri)).blob()
         const transfer=new DataTransfer()
         transfer.items.add(new File([blob],msg.name,{type:blob.type}))
         fileInput.files=transfer.files
         fileInput.dispatchEvent(new Event('input',{bubbles:true}))
         fileInput.dispatchEvent(new Event('change',{bubbles:true}))
         return true
       }
     }
   }
   chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
     if(sender.id!==chrome.runtime.id||!msg.op)return
     if(msg.op==='ping'){reply(true);return}
     if(msg.doc&&msg.doc!==doc){reply({error:'网页已更新，请重新识别'});return}
     void run(msg).then(result=>reply({result}),()=>reply({error:'网页不支持此操作，请手动检查'}))
     return true
   })
 }
})
