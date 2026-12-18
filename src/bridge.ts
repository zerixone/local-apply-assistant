import type {EngineInput,FieldResult} from './model'
export type JobInfo={company:string;position:string;url:string;rank:number}
export type SiteInfo={job:JobInfo;host:string;origin:string;doc:string;fields:number;sections:[string,number][];signature:string;success:boolean;uploads:{id:number;label:string;accept:string}[]}
export type Request=
 |{op:'info'|'pause'|'resume'|'stop'|'undo'|'next'|'target'|'watch'|'clear'|'begin'}
 |{op:'fill';input:EngineInput}
 |{op:'locate'|'keep';id:string}
 |{op:'apply';id:string;value:string}
 |{op:'file';index:number;name:string;uri:string}
export const pending=(result:FieldResult)=>['missing','conflict','failed','review'].includes(result.status)
export async function ensureScript(tabId:number){
 try{if(await chrome.tabs.sendMessage(tabId,{op:'ping'}))return}catch{/* not injected */}
 await chrome.scripting.executeScript({target:{tabId},files:['content-scripts/fill.js']})
}
export async function request<T=any>(id:number,req:Request,doc?:string):Promise<T>{
 const res=await chrome.tabs.sendMessage(id,{...req,doc})
 if(res?.error)throw Error(res.error)
 return res?.result
}
export const sessionKey=(id:number)=>'apply:'+id
