import {defineBackground} from 'wxt/utils/define-background'
import {insertHistory,read} from '../src/store'
import {ensureScript,request,sessionKey,type JobInfo} from '../src/bridge'

type Track={job:JobInfo;started:number;origin:string;armed?:number}
const get=async (id:number):Promise<Track|undefined>=>{
 const k=sessionKey(id)
 return (await chrome.storage.session.get(k))[k] as Track|undefined
}
const put=async(id:number,x:Track)=>chrome.storage.session.set({[sessionKey(id)]:x})
const drop=(id:number)=>chrome.storage.session.remove([sessionKey(id),'target:'+id,'progress:'+id])
function merge(a:JobInfo|undefined,b:JobInfo):JobInfo{
 if(!a)return b
 const best=b.rank>a.rank?b:a
 return {company:a.company||b.company,position:a.position||b.position,url:best.url,rank:best.rank}
}
const locks=new Map<number,Promise<any>>()
function queue<T>(id:number,callback:()=>Promise<T>){
 const next=(locks.get(id)??Promise.resolve()).catch(()=>{}).then(callback)
 locks.set(id,next)
 void next.finally(()=>{if(locks.get(id)===next)locks.delete(id)}).catch(()=>{})
 return next
}
async function track(id:number,origin:string,action:string,job:JobInfo){
 const previous=await get(id)
 const live=previous&&previous.origin===origin&&Date.now()-previous.started<2*3600_000?previous:undefined
 if(action==='begin'){
   if(!(await read()).settings.record)return drop(id)
   return put(id,{job,origin,started:Date.now()})
 }
 if(!live)return false
 if(action==='armed'){
   return put(id,{...live,job:merge(live.job,job),armed:Date.now()})
 }
 if(action!=='success'||!live.armed||Date.now()-live.armed>120000)return false
 const {company,position,url}=merge(live.job,job)
 await drop(id)
 if(!company||!position||!url||new URL(url).origin!==origin||!(await read()).settings.record)return false
 const recorded=await insertHistory({company,position,time:new Date().toISOString(),url})
 if(recorded)void chrome.runtime.sendMessage({event:'recorded',tab:id}).catch(()=>{})
 return recorded
}
export default defineBackground(()=>{
 chrome.runtime.onInstalled.addListener(()=>{
   chrome.contextMenus.removeAll(()=>{
     chrome.contextMenus.create({id:'choose',title:'网申助手 · 从个人信息库填写',contexts:['editable'],documentUrlPatterns:['https://*/*','http://*/*']})
   })
 })
 function open(tab:chrome.tabs.Tab,select=false){
   if(!tab.id)return
   const id=tab.id
   void chrome.sidePanel.open({windowId:tab.windowId}).catch(()=>{})
   void ensureScript(id).then(async()=>{
     if(select){
       await chrome.storage.session.set({['target:'+id]:Date.now()})
     }
     void chrome.runtime.sendMessage({event:select?'choose':'opened',tab:id}).catch(()=>{})
   }).catch(()=>{})
 }
 chrome.action.onClicked.addListener(tab=>open(tab))
 chrome.contextMenus.onClicked.addListener((info,tab)=>{if(tab&&info.menuItemId==='choose')open(tab,true)})
 chrome.tabs.onRemoved.addListener(id=>{void drop(id)})
 chrome.tabs.onUpdated.addListener((id,change)=>{
   if(change.status!=='complete')return
   void queue(id,async()=>{
     const task=await get(id)
     if(!task)return
     if(Date.now()-task.started>7200000)return drop(id)
     try{
       const tab=await chrome.tabs.get(id)
       if(!tab.url||new URL(tab.url).origin!==task.origin)return drop(id)
       await ensureScript(id)
       await request(id,{op:'watch'})
     }catch{/* new origin or revoked permission */}
   })
 })
 chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
   if(sender.id!==chrome.runtime.id)return
   if(msg.action==='reset'&&sender.url?.startsWith(chrome.runtime.getURL('options.html'))){
     void chrome.storage.session.clear().then(async()=>{
       const tabs=await chrome.tabs.query({})
       await Promise.allSettled(tabs.map(tab=>tab.id?request(tab.id,{op:'clear'}):undefined))
       respond(true)
     })
     return true
   }
   const id=sender.tab?.id
   if(!id||sender.frameId!==0||!sender.url||!/^https?:/.test(sender.url)||!['begin','armed','success'].includes(msg.action))return
   const origin=new URL(sender.url).origin
   void queue(id,()=>track(id,origin,msg.action,msg.job)).then(respond,()=>respond(false))
   return true
 })
})
