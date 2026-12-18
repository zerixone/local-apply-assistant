import { SCHEMA, type Entry, type Profile } from '../model'
import { compact } from './text'
import { type Draft, emptyDraft, singleGroups } from './parse'

function matches(profile: Profile, d:Draft) {
  const list=profile[d.group]||[]
  if(singleGroups.includes(d.group)&&list.length<=1) return list[0]
  // Award records may have no competition name, or several prizes for one contest.
  const title=d.group==='竞赛与获奖'?'奖项名称':SCHEMA[d.group][0]
  const norm=(s:string)=>compact(s).toLowerCase()
  if(d.group==='联系方式') {
    const candidates=list.filter(e=>['手机号','邮箱'].some(k=>d.fields[k]&&e.fields[k]&&norm(d.fields[k])===norm(e.fields[k])))
    return candidates.length===1 ? candidates[0] : undefined
  }
  const qualifiers=['入学时间','开始时间','考试时间','获奖时间','比赛名称','岗位','专业']
  return list.find(e=> e.fields[title] && d.fields[title] && norm(e.fields[title])===norm(d.fields[title]) &&
    qualifiers.every(k=>{
      const a=e.fields[k],b=d.fields[k]
      return !a||!b||norm(a)===norm(b)||(k.endsWith('时间')&&(a.startsWith(b+'-')||b.startsWith(a+'-')))
    }))
}

export const conflictKey=(d:Draft,key:string)=>d.id+'/'+key

export function reconcile(profile:Profile,drafts:Draft[],accept:Set<string>) {
  const merged:Profile=structuredClone(profile)
  const conflicts=new Map<string,string>()
  const matched=new Set<string>()
  for(const d of drafts) {
    const old=matches(merged,d)
    const entry=old??{id:d.id,fields:{}} as Entry
    if(old)matched.add(d.id)
    for(const [key,value] of Object.entries(d.fields)) {
      if(!value.trim())continue
      const prior=entry.fields[key]
      // Never replace manually-entered formatting on a no-op reimport.
      if(prior && compact(prior)===compact(value)) continue
      if(prior) {
        const id=conflictKey(d,key)
        conflicts.set(id,prior)
        if(!accept.has(id))continue
      }
      entry.fields[key]=value.trim()
    }
    if(d.tasks?.length) {
      const id=conflictKey(d,'tasks')
      if(entry.tasks?.length && JSON.stringify(entry.tasks)!==JSON.stringify(d.tasks)) {
        conflicts.set(id,entry.tasks.map(t=>t.title).join('、'))
      }
      if(!conflicts.has(id)||accept.has(id))entry.tasks=structuredClone(d.tasks)
    }
    if(d.tags?.length)entry.tags=[...new Set([...(entry.tags??[]),...d.tags])]
    if(!old&&(Object.keys(entry.fields).length||entry.tasks?.length))(merged[d.group]??=[]).push(entry)
  }
  return {merged,conflicts,matched}
}

const equivalents=[
  ['公司名称','科研名称','项目名称','活动名称','奖项名称'],
  ['工作内容','项目描述','研究内容','活动描述','奖项描述'],
  ['岗位','项目角色','职务'],
  ['项目成果','工作成果'],
]
export const reclassify=(draft:Draft,group:string):Draft=>{
  const d:Draft={...emptyDraft(group),id:draft.id,tasks:draft.tasks}
  const schema=SCHEMA[group]
  for(const [key,value] of Object.entries(draft.fields)) {
    const newKey=equivalents.find(set=>set.includes(key))?.find(k=>schema.includes(k))||key
    if(!schema.includes(newKey)) {
      const target=equivalents[1].find(k=>schema.includes(k))
      if(target)d.fields[target]=[d.fields[target],key+'：'+value].filter(Boolean).join('\n')
      continue
    }
    d.fields[newKey]=[d.fields[newKey],value].filter(Boolean).join('\n')
    d.refs[newKey]=draft.refs[key]??[]
  }
  if(!['实习经历','项目经历'].includes(group)&&d.tasks?.length) {
    const key=equivalents[1].find(k=>schema.includes(k))!
    d.fields[key]=[d.fields[key],...d.tasks.map(t=>[t.title,t.detail].join('\n'))].filter(Boolean).join('\n')
    delete d.tasks
  }
  for(const [key,refs] of Object.entries(draft.refs))if(key.startsWith('task'))d.refs[key]=refs
  return d
}

export function joinDraft(a:Draft,b:Draft) {
  const d=structuredClone(a)
  for(const [k,v] of Object.entries(b.fields)) {
    if(!v||v===d.fields[k])continue
    if(d.fields[k]) d.check.push(k)
    d.fields[k]=[d.fields[k],v].filter(Boolean).join('\n')
    d.refs[k]=[...(d.refs[k]??[]),...(b.refs[k]??[])]
  }
  if(b.tasks?.length) {
    b.tasks.forEach((t,i)=>{
      const list=(d.tasks??=[])
      d.refs['task'+list.length]=b.refs['task'+i]||[]
      list.push(t)
    })
  }
  return d
}
