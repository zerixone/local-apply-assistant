import {type Bundle, type Entry,type Plan, type Policy, type Profile, type Rule, SCHEMA, emptyBundle, uid} from './model'
const validKey=(s:string)=>s.trim().length>0&&!Object.hasOwn(Object.prototype,s)&&s!=='prototype'
function isMap(x:unknown):x is Record<string,any>{return !!x&&typeof x==='object'&&!Array.isArray(x)}
function stringMap(raw:any){
  if(!isMap(raw)) throw Error('字段必须是键值对')
  return Object.fromEntries(Object.entries(raw).filter(([k])=>validKey(k)).map(([k,v])=>{
    if(!['number','string','boolean'].includes(typeof v))throw Error('字段值应为文字或数字')
    return [k,String(v)]
  }))
}
export function parseData(raw:unknown):Bundle{
  if(!isMap(raw))throw Error('无法识别 JSON 文件')
  const src=raw.profile??raw
  if(!isMap(src))throw Error('profile 应为对象')
  const data=emptyBundle()
  const seen=new Set<string>()
  for(const [g,list] of Object.entries(src)){
    if(!validKey(g))continue
    const rows=Array.isArray(list)?list:[list]
    data.profile[g]=rows.map(e=>{
      if(!isMap(e))throw Error(g+' 的记录格式不正确')
      const id=typeof e.id==='string'&&e.id&&e.id!=='intro'&&!seen.has(e.id)?e.id:uid()
      seen.add(id)
      const r:Entry={id,fields:stringMap(e.fields??e)}
      if(Array.isArray(e.tags))r.tags=e.tags.filter((s:unknown)=>typeof s==='string')
      if(Array.isArray(e.tasks))r.tasks=e.tasks.map((t:any)=>({title:String(t.title||''),detail:String(t.detail||'')}))
      return r
    })
  }
  if(!Object.keys(data.profile).length&&!raw.plans)throw Error('文件没有个人信息')
  if(Array.isArray(raw.plans)&&raw.plans.length){
    const planIds=new Set<string>()
    data.plans=raw.plans.map((x:any)=>{
      if(typeof x.name!=='string'||!x.name)throw Error('方案缺少名称')
      const id=typeof x.id==='string'&&x.id.trim()&&!planIds.has(x.id)?x.id:uid()
      planIds.add(id)
      const p:Plan={id,name:x.name,order:{}}
      if(typeof x.intro==='string')p.intro=x.intro
      if(isMap(x.order))for(const [k,arr] of Object.entries(x.order)){
        if(validKey(k)&&Array.isArray(arr))p.order[k]=Array.from(new Set(arr.filter(a=>data.profile[k]?.some(e=>e.id===a))))
      }
      return p
    })
    data.active=data.plans.find(p=>p.id===raw.active)?.id||data.plans[0].id
  }
  if(isMap(raw.policy))for(const [k,v] of Object.entries(raw.policy))if(validKey(k)&&['auto','ask','never'].includes(v))data.policy[k]=v
  if(raw.expiry)data.expiry=stringMap(raw.expiry)
  if(raw.fieldTypes)data.fieldTypes=stringMap(raw.fieldTypes)
  return data
}
export function parseRules(list:unknown):Rule[]{
 if(!Array.isArray(list))throw Error('规则文件应为数组')
 return list.map(r=>{
   if(!isMap(r)||!['label','group','field','site'].every(k=>typeof r[k]==='string'&&validKey(r[k])))throw Error('请检查规则字段')
   return {id:uid(),site:r.site.toLowerCase(),label:r.label,field:r.field,group:r.group,...(r.context?{context:String(r.context)}:{})}
 })
}
export function activeData(d:Bundle,id:string){
 const plan=d.plans.find(p=>p.id===id)??d.plans.find(p=>p.id===d.active)??d.plans[0]
 const profile:Profile={}
 const policy:Record<string,Policy>={...d.policy}
 for(const [key,when] of Object.entries(d.expiry)){
   if(when&&Date.parse(when+'T23:59:59')<Date.now()&&policy[key]!=='never')policy[key]='ask'
 }
 for(const [g,rows] of Object.entries(d.profile)){
   profile[g]=plan.order[g]?plan.order[g].map(key=>rows.find(r=>r.id===key)).filter((v):v is Entry=>!!v):rows
 }
 if(plan.intro?.trim())profile.常用回答=[{id:'intro',fields:{问题:'自我评价',回答:plan.intro}},...(profile.常用回答??[]).filter(v=>v.fields.问题!=='自我评价')]
 return {profile,policy,plan}
}
export function columns(profile:Profile,group:string){
 return [...new Set([...(SCHEMA[group]||[]),...(profile[group]||[]).flatMap(r=>Object.keys(r.fields))])]
}
export function allColumns(profile:Profile){
 return [...new Set([...Object.keys(SCHEMA),...Object.keys(profile)])].flatMap(g=>columns(profile,g).map(f=>[g,f]))
}
export function download(name:string,data:any,kind='application/json'){
 const url=URL.createObjectURL(new Blob([kind==='application/json'?JSON.stringify(data,null,2):data],{type:kind}))
 const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
