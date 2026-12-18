import Dexie,{type Table} from 'dexie'
import {defaults,emptyBundle, type Application,type Bundle,type Rule,type Settings,uid} from './model'
export const db = new Dexie('apply-local-v1') as Dexie & {
  state: Table<{key:string,value:unknown},string>
  files:Table<Blob,string>
  history:Table<Application,string>
}
db.version(1).stores({state:'key',files:'',history:'time,[company+position]'})
export interface Store {data:Bundle;rules:Rule[];settings:Settings}
const makeInitial=():Store=>({data:emptyBundle(),rules:[],settings:defaults})
export async function read():Promise<Store>{
  return db.transaction('rw',db.state,async()=>{
    let row=await db.state.get('main')
    if(!row){row={key:'main',value:makeInitial()};await db.state.put(row)}
    return row.value as Store
  })
}
export async function update(patch:(s:Store)=>void){
  return db.transaction('rw',db.state,async()=>{
    const state=((await db.state.get('main'))?.value as Store)||makeInitial()
    patch(state)
    await db.state.put({key:'main',value:state})
    return state
  })
}
export async function remember(group:string,field:string,entryId:string|undefined,value:string,planId?:string,label=''){
  return update(({data})=>{
    const plan=data.plans.find(p=>p.id===planId)
    if(entryId==='intro'&&group==='常用回答'&&field==='回答'&&plan){plan.intro=value;return}
    const rows=data.profile[group]??=[]
    let row=rows.find(r=>r.id===entryId)
    if(!row&&!entryId&&rows.length===1)row=rows[0]
    // Separate year and month menus edit the same stored date, possibly in two
    // consecutive transactions. Never replace a whole date with just a month.
    if(/(?:时间|日期)$/.test(field)&&/(?:年份|月份)$/.test(label)){
      const prior=row?.fields[field]?.trim()||''
      const parts=prior.match(/^(\d{4})(?:[年./-](\d{1,2})(?:[月./-](\d{1,2}))?)?[年月日]?$/)
      const number=value.trim().replace(/[年月]$/,'')
      if(label.endsWith('月份')){
        if(!parts||!/^(?:0?[1-9]|1[0-2])$/.test(number))throw Error('需要完整年月')
        value=parts[1]+'-'+number.padStart(2,'0')+(parts[3]?'-'+parts[3].padStart(2,'0'):'')
      }else{
        if(!/^\d{4}$/.test(number))throw Error('年份格式错误')
        value=number+(parts?prior.slice(4):'')
      }
    }
    if(!row){row={id:uid(),fields:{}};rows.push(row);plan?.order[group]?.push(row.id)}
    row.fields[field]=value
  })
}
export async function saveRule(rule:Rule){
  return update(state=>{
    state.rules=state.rules.filter(x=>x.id!==rule.id&&!(x.site===rule.site&&x.label===rule.label&&x.context===rule.context))
    state.rules.unshift(rule)
  })
}
export async function insertHistory(entry:Application,source:'automatic'|'manual'='automatic'){
  return db.transaction('rw',db.history,async()=>{
    const matches=await db.history.where('[company+position]').equals([entry.company,entry.position]).toArray()
    const timestamp=Date.parse(entry.time)
    if(!Number.isFinite(timestamp))throw Error('无效投递时间')
    if(matches.some(x=>Math.abs(timestamp-Date.parse(x.time))<300000&&(source==='automatic'||x.url===entry.url)))return false
    // The original database uses ISO time as its key. Distinct applications
    // can share a minute when entered manually, so never overwrite another row.
    let key=timestamp
    while(await db.history.get(new Date(key).toISOString()))key++
    await db.history.add({...entry,time:new Date(key).toISOString()})
    return true
  })
}
export async function resetAll(){
  await db.transaction('rw',[db.state,db.history,db.files],async()=>{
    await db.history.clear(); await db.state.clear(); await db.files.clear()
    await db.state.put({key:'main',value:makeInitial()})
  })
  await chrome.runtime.sendMessage({event:'resetDone'}).catch(()=>{})
}
