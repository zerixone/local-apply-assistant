import {Bookmark, MapPin, Paperclip} from 'lucide-react'
import {useState} from 'react'
import {type FieldResult,type Profile,type Policy,type Bundle} from '../../src/model'
import {allColumns} from '../../src/logic'
import {request,type SiteInfo} from '../../src/bridge'
import {db} from '../../src/store'
import {labelOf} from '../../src/profile/helpers'

export interface Choice{group:string;field:string;entry?:string;value:string;save:boolean;map:boolean}
export function initial(r:FieldResult,save:boolean):Choice{
 return {group:r.group,field:r.field,entry:r.entryId,value:r.value||'',save,map:false}
}
export function Issue({item,profile,policy,value,onChange,focus,skip,siteOnly}:{
 item:FieldResult;profile:Profile;policy:Record<string,Policy>;value:Choice;onChange:(d:Choice)=>void;focus:()=>void;skip:()=>void;siteOnly:boolean
}){
 const [q,search]=useState(''),[choose,show]=useState(!item.field||!item.group||item.id==='context')
 const patch=(part:Partial<Choice>)=>onChange({...value,...part})
 const entries=profile[value.group]||[]
 const all=allColumns(profile).filter(([g,f])=>policy[g+'.'+f]!=='never'&&(!q||(g+f).toLowerCase().includes(q.toLowerCase())))
 function pick(group:string,field:string,entry?:string){
   const row=profile[group]?.find(r=>r.id===entry)??profile[group]?.[0]
   const allowed=policy[group+'.'+field]!=='never'
   const contents=allowed?(row?.fields[field]||(['工作内容','项目描述','活动描述'].includes(field)?row?.tasks?.map(t=>[t.title,t.detail].filter(Boolean).join('：')).join('\n'):'')||''):''
   patch({group,field,entry:row?.id,value:contents||(!value.field?value.value:''),map:false})
 }
 const canMap=!!(value.group&&value.field&&item.label&&!['当前字段','未命名字段'].includes(item.label))
 const hasSource=!!(value.group&&value.field)
 const isLong=value.value.length>28||/描述|内容|优势|评价|经历|规划|工作职责|介绍/.test(item.label)
 const options={className:'ctrl',value:value.value,'aria-label':item.label,placeholder:'输入本次答案',onChange:(e:{target:{value:string}})=>patch({value:e.target.value})}
 return <div className="issue" data-issue={item.id}>
   <div className="spread"><button className="caption" onClick={focus} title="定位到网页"><MapPin size={15}/>{item.label}{item.required&&<span className="red">*</span>}</button>
   {item.id!=='context'&&<button className="mutelink" onClick={skip}>{item.current?'保留原值':'跳过'}</button>}</div>
   {item.reason&&<div className="tiny flag">{item.reason}</div>}
   {item.current&&<div className="tiny">网页原值　{item.current}</div>}
   <button className="link tiny" onClick={()=>show(!choose)}>{hasSource?value.group+' › '+value.field+' · '+(choose?'收起':'更换字段'):'从信息库选择字段'}</button>
   {choose&&<div className="lookup">
     <input type="search" className="ctrl" placeholder="搜索分类或字段" value={q} onChange={e=>search(e.target.value)}/>
     <select className="ctrl" aria-label="选择对应字段" value={JSON.stringify([value.group,value.field])} onChange={e=>{if(e.target.value){const [g,f]=JSON.parse(e.target.value);pick(g,f)}}}>
      <option value="">选择对应字段</option>{all.map(pair=><option key={JSON.stringify(pair)} value={JSON.stringify(pair)}>{pair.join(' › ')}</option>)}
     </select>
     {canMap&&<label><input type="checkbox" checked={value.map} onChange={e=>patch({map:e.target.checked})}/>记住对应关系 · {siteOnly?'本站':'所有网站'}</label>}
   </div>}
   {entries.length>1&&<select className="ctrl" aria-label="选择记录" value={value.entry??''} onChange={e=>pick(value.group,value.field,e.target.value)}>
     <option disabled value="">选择一条经历</option>{entries.map((r,i)=><option key={r.id} value={r.id}>{i+1}. {value.group==='竞赛与获奖'?labelOf(r,value.group):Object.values(r.fields).find(Boolean)?.slice(0,32)||'新记录'}</option>)}
   </select>}
   {policy[value.group+'.'+value.field]==='ask'&&<div className="tiny flag">敏感或已过期的内容，请核实后填写。</div>}
   <div className="pair">{isLong?<textarea {...options} rows={3}/>:<input {...options}/>}
     <label title="仅勾选后保存答案到个人信息库"><input type="checkbox" checked={value.save} disabled={!hasSource} onChange={e=>patch({save:e.target.checked})}/>记住</label>
   </div>
   {!hasSource&&<div className="tiny">直接输入只用于本次，关联字段后可记住答案。</div>}
 </div>
}
export function Uploads({tab,site,data,selected,notify}:{
 tab:number;site:SiteInfo;data:Bundle;selected?:string;notify:(s:string)=>void
}){
 const [picked,setPicked]=useState<Record<number,string>>({})
 const [busy,start]=useState(false)
 async function provide(index:number,id:string){
  const meta=data.files.find(f=>f.id===id)
  if(!meta||!confirm('将「'+meta.name+'」交给 '+site.host+' 的附件控件。网站可能立即上传，确定继续？'))return
  start(true)
  try{
    const file=await db.files.get(id)
    if(!file)throw Error('请在信息库重新添加附件')
    const reader=new FileReader()
    const uri=await new Promise<string>((resolve,reject)=>{
      reader.onload=()=>resolve(String(reader.result))
      reader.onerror=()=>reject(new Error('本机文件读取失败'))
      reader.readAsDataURL(file)
    })
    const ok=await request<boolean>(tab,{op:'file',index,uri,name:meta.name},site.doc)
    notify(ok?'附件已交给网页，请检查上传状态':'已有文件或控件不兼容，请在网页中手动上传')
  }catch{notify('上传控件不可用，请手动选择文件')}
  finally{start(false)}
 }
 if(!site.uploads.length)return null
 return <section className="card"><h2><Paperclip size={18}/>附件</h2>{site.uploads.map(x=>{
   const choice=picked[x.id]??(/简历|resume|CV/i.test(x.label)?selected:'')
   return <div key={x.id} className="file"><b>{x.label}</b><div className="pair"><select className="ctrl" value={choice||''} aria-label="选择附件" onChange={e=>setPicked({...picked,[x.id]:e.target.value})}><option value="">选择本地附件</option>{data.files.map(f=><option key={f.id} value={f.id}>{f.kind} · {f.name}</option>)}</select><button className="btn" disabled={!choice||busy} onClick={()=>void provide(x.id,choice!)}>使用</button></div></div>
 })}</section>
}
export function Reminder(){return <div className="tiny wrap"><Bookmark size={14}/>勾选「记住」后，下次自动填写</div>}
