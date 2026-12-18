import {type EngineInput, type Entry, type FieldResult, type Profile} from '../model'
import {type Control,type Scope,active,clean,contextOf,shownText,visible,targetSelector} from './dom'
import {type Match,groupFor,guard,match,sensitive} from './match'
import {controlsFor,employmentOnly,languageRows,recordBox,separateInternships,summary} from './layout'
import {clearHistory,equivalent,format,read,sleep,undoChanges,write} from './write'

type Binding={control:Control;forbidden:boolean}
const ids=new WeakMap<HTMLElement,string>()
const bindings=new Map<string,Binding>()
let deny=new WeakSet<HTMLElement>()
let serial=0
let epoch=0
let paused=false
let currentSignals:FieldResult[]=[]
const idFor=(el:HTMLElement)=>{
  const id=ids.get(el)||String(++serial)
  ids.set(el,id)
  return id
}

function roots() {
  const seen=new Set<Scope>()
  function visit(root:Scope) {
    if(seen.has(root))return
    seen.add(root)
    for(const node of root.querySelectorAll<HTMLElement>('*')){
      if(node.shadowRoot&&visible(node))visit(node.shadowRoot)
      if(node.tagName==='IFRAME'&&visible(node)){
        try {
          const doc=(node as HTMLIFrameElement).contentDocument
          if(doc&&doc.location.origin===document.location.origin)visit(doc)
        }catch{/* Cross-origin frames need independent permission. */}
      }
    }
  }
  visit(document)
  return Array.from(seen)
}

const identities:Record<string,string[]>={
  教育经历:['学校'], 实习经历:['公司名称'], 项目经历:['项目名称'], 校园经历:['活动名称','组织名称'], 科研经历:['科研名称'],
  竞赛与获奖:['奖项名称','比赛名称'], 专业技能:['技能名称'],资格证书:['证书名称'],语言能力:['考试名称']
}
const related:Record<string,Record<string,string>>={
  校园经历:{活动名称:'项目名称',职务:'项目角色',活动描述:'项目描述'},
  项目经历:{项目名称:'活动名称',项目角色:'职务',项目描述:'活动描述'},
  竞赛与获奖:{比赛名称:'项目名称',奖项名称:'奖项名称',奖项描述:'项目成果'}
}
function withTags(input:EngineInput) {
  const profile:Profile={...input.profile}
  for(const [group,entries] of Object.entries(input.profile))for(const e of entries) {
    for(const g of e.tags||[]){
      if(g===group||!Object.hasOwn(related,g))continue
      const primary=identities[g]
      const fields:Record<string,string>={}
      for(const field of [...Object.keys(related[g]),'开始时间','结束时间']){
        if(g==='竞赛与获奖'&&/时间/.test(field))continue
        const from=related[g][field]||field
        if(input.policy[group+'.'+from]&&input.policy[group+'.'+from]!=='auto')continue
        if(e.fields[from])fields[field]=e.fields[from]
      }
      if(!primary.some(p=>!!fields[p]) || profile[g]?.some(old=>old.id===e.id || primary.some(p=>fields[p]&&old.fields[p]===fields[p])))continue
      profile[g]=[...profile[g]||[],{id:e.id,fields,tasks:input.policy[group+'.项目描述']&&input.policy[group+'.项目描述']!=='auto'?undefined:e.tasks}]
    }
  }
  return {...input,profile}
}

function rowValue(e:Entry|undefined,field:string) {
  if(!e)return ''
  const val=Object.hasOwn(e.fields,field)?e.fields[field]:''
  if(val?.trim())return val.trim()
  if(['工作内容','项目描述','活动描述','研究内容'].includes(field))
    return (e.tasks||[]).map(t=>[t.title,t.detail].filter(Boolean).join('：')).join('\n').trim()
  return ''
}

type Job={c:Control; m:Match; index:number; entry?:Entry; foreign?:boolean; blocked?:string; summary?:boolean; linkedMonth?:Job; defaultMonth?:boolean}
function labelPos(c:Control) {
  if(/年份|(?:入学|毕业|开始|结束|出生)年$|year$/i.test(c.label))return 'year'
  if(/月份|(?:入学|毕业|开始|结束|出生)月$|month$/i.test(c.label))return 'month'
  return ''
}
function plan(root:Scope,input:EngineInput):Job[]{
  const jobs:Job[]=[]
  const occurrences=new Map<string,number>()
  const records=new Map<string,Map<Element,number>>()
  const controls=controlsFor(root)
  const splitWork=separateInternships(root,controls)
  let priorGroup=''
  for(const c of controls) {
    if(splitWork&&employmentOnly(c.context))continue
    // Context from the preceding unambiguous field helps flat forms with no section heading.
    if(!groupFor(c.context)&&priorGroup&&/^(?:开始|结束|起始|终止|start|end)(?:日期|时间|年月|date|time)?$/i.test(c.label)){
      c.context=priorGroup
    }
    const blocked=guard(c)
    // summary() attaches a per-run entry ID, never mutate the shared field dictionary.
    const m=blocked?{group:groupFor(c.context),field:'',score:0}:{...match(c,input)}
    const independent=summary(c,m,input.profile[m.group]||[])
    if(!independent&&m.score>=90&&identities[m.group]?.includes(m.field))priorGroup=m.group
    if(input.scope&&input.scope!==m.group)continue
    const key=m.group+'-'+m.field+'-'+labelPos(c)
    const repeated=!independent&&identities[m.group]&&m.field&&!m.entryId
    let index=repeated?(occurrences.get(key)||0):0
    const record=repeated&&groupFor(c.context)===m.group&&c.el.closest(recordBox)
    if(record){
      const map=records.get(m.group)||new Map<Element,number>()
      if(!map.has(record))map.set(record,map.size)
      records.set(m.group,map)
      index=map.get(record)!
    }
    if(repeated&&m.score>=90)occurrences.set(key,index+1)
    jobs.push({c,m,index,blocked,summary:independent})
  }
  const groups=new Set(jobs.map(j=>j.m.group))
  for(const g of groups) {
    const subset=jobs.filter(j=>j.m.group===g)
    const entries=rowsFor(g,input,subset)
    // Reuse a prefilled record's own identity even when the site has the opposite sort order.
    const taken=new Set<string>()
    const rows=new Map<number,Entry>()
    const foreign=new Set<number>()
    if(input.mode!=='overwrite')for(const job of subset) {
      if(job.summary||job.m.score<90||job.m.entryId||!identities[g]?.includes(job.m.field))continue
      const current=read(job.c)
      if(!clean(current))continue
      const e=entries.find(r=>!taken.has(r.id)&&equivalent(job.c,current,rowValue(r,job.m.field)))
      if(e){rows.set(job.index,e);taken.add(e.id)}
      else if(!rows.has(job.index))foreign.add(job.index)
    }
    for(const j of subset){
      if(j.summary||j.m.entryId){j.entry=input.profile[g]?.find(e=>e.id===j.m.entryId);continue}
      if(foreign.has(j.index)&&!rows.has(j.index)){
        j.foreign=true
        j.entry=entries[j.index]
        continue
      }
      if(!rows.has(j.index)){
        const free=entries.find(e=>!taken.has(e.id))
        if(free){rows.set(j.index,free);taken.add(free.id)}
      }
      j.entry=rows.get(j.index)
    }
  }
  // Sugar Select initializes an empty month to January when its year is selected.
  for(const [i,j] of jobs.entries()){
    const next=jobs[i+1]
    if(!next||j.blocked||next.blocked||labelPos(j.c)!=='year'||labelPos(next.c)!=='month')continue
    const container=j.c.el.closest('.month-range-select')
    if(container&&container.contains(next.c.el)&&j.c.el.closest('[class*="sd-Select-container-"]')&&
      j.entry===next.entry&&j.m.field===next.m.field&&j.m.group===next.m.group)j.linkedMonth=next
  }
  return jobs
}

function rowsFor(group:string,input:EngineInput,jobs:Job[]){
  if(group!=='语言能力')return input.profile[group]||[]
  const fields=jobs.filter(j=>j.m.group===group).map(j=>j.m.field)
  return languageRows(input,fields.includes('语言类型')&&!fields.includes('考试名称'))
}

function buttonText(el:HTMLElement){return clean(el.tagName==='INPUT'?(el as HTMLInputElement).value:shownText(el)||el.getAttribute('aria-label'))}
function safeButton(el:HTMLElement) {
  if(!active(el)||el.closest('a,[type=submit],[formaction],[formmethod],[onclick*="submit" i],button[type=reset]'))return false
  if(el.matches('button') && (el as HTMLButtonElement).form && (el as HTMLButtonElement).type!=='button')return false
  return !/提交|投递|同意|授权|保存|删除|申请|确认|完成|submit|apply|agree|save|final|delete|confirm/i.test(
    [el.id,el.getAttribute('aria-label'),el.getAttribute('title'),el.getAttribute('name'),buttonText(el)].join(' '))
}
const buttons='button,input[type=button],[role=button]'
const addButtons=buttons+',.apply-form__title-add,[data-nav-id^="block-"] [class*="blockTitle-"] [class*="sd-Button-container-"],[data-nav-id^="block-"] [class*="blockTitle-"] [class*="sd-Button-outer-"]'
function additions(root:Scope,group:string,splitWork:boolean) {
  const candidates=Array.from(root.querySelectorAll<HTMLElement>(addButtons)).filter(el=>{
    const text=buttonText(el).replace(/[＋+\s]/g,'')
    if(!/^(新增|添加|增加|新建|再添|add)/i.test(text))return false
    if(el.closest('.school-input,.major-input,[role=listbox],[role=option],[class*="sd-Select-menu-"],[class*="sd-Menu-"]'))return false
    const suffix=text.replace(/^(新增|添加|增加|新建|再添|add)(?:一段|一条|一个|更多)?/i,'')
    const section=suffix||contextOf(el)
    if(splitWork&&group==='实习经历'&&(employmentOnly(section)||employmentOnly(contextOf(el))))return false
    return groupFor(section)===group&&safeButton(el)
  })
  const unique=candidates.filter(outer=>!candidates.some(inner=>outer!==inner&&outer.contains(inner)))
  return unique
}

async function expand(root:Scope,input:EngineInput,run:number){
  let jobs=plan(root,input)
  if(!input.autoAdd||root.querySelector('dialog[open],[aria-modal=true]'))return jobs
  for(const g of Object.keys(identities)){
    if(input.scope&&input.scope!==g)continue
    const entries=rowsFor(g,input,jobs)
    if(!entries.length)continue
    const primary=identities[g]
    const count=(list:Job[])=>Math.max(0,...list.filter(j=>j.m.group===g&&j.m.score>=90&&!j.summary&&!j.m.entryId).map(j=>j.index+1))
    const initial=count(jobs)
    // Already collapsed records cannot be safely assigned by position. Do not duplicate them.
    const cards=Array.from(root.querySelectorAll<HTMLElement>('.el-card,.ant-card,.resume-item,[data-entry],.experience-item,.resume-card,.work-item,article,li')).filter(n=>!n.querySelector(targetSelector)&&visible(n))
    const present=entries.some(e=>primary.some(p=>e.fields[p]&&cards.some(card=>shownText(card).includes(e.fields[p]))))
    if(present)continue
    for(let i=initial;i<entries.length;i++){
      if(!await runnable(run))break
      const add=additions(root,g,g==='实习经历'&&separateInternships(root,jobs.map(j=>j.c)))
      if(add.length!==1)break
      const before=count(jobs)
      add[0].click()
      for(let tries=0;tries<10;tries++){
        await sleep(70)
        if(run!==epoch)return []
        jobs=plan(root,input)
        if(count(jobs)>before)break
      }
      if(count(jobs)<=before||root.querySelector('dialog[open],[aria-modal=true]'))break
    }
  }
  return jobs
}

async function runnable(run:number){
  while(epoch===run&&paused)await sleep(80)
  return run===epoch
}
function bind(c:Control,forbidden:boolean) {
  const id=idFor(c.el)
  bindings.set(id,{control:c,forbidden})
  for(const el of c.nodes){
    if(forbidden)deny.add(el)
    ids.set(el,id)
  }
  return id
}

async function runField(job:Job,input:EngineInput,run:number):Promise<FieldResult>{
  const {c,m,entry}=job
  const policy=input.policy[m.group+'.'+m.field]
  const blocked=job.blocked||guard(c)||(policy==='never'?'此字段禁止填写':'')
  const id=bind(c,!!blocked)
  const base={id,label:c.label||'未命名字段',group:m.group,field:m.field,entryId:entry?.id,required:c.required}
  if(blocked)return {...base,status:'blocked',reason:blocked}
  if(!active(c.el))return {...base,status:'skipped',reason:'网页已更新'}
  const existing=read(c)
  const ask=policy==='ask'||sensitive(c)||m.field==='身份证号'
  const v=format(c,rowValue(entry,m.field),m.field)
  const info={...base,current:ask?undefined:existing,value:v||undefined}
  const hasCurrent=!!clean(existing)&&!(job.defaultMonth&&equivalent(c,existing,'1'))
  if(hasCurrent&&v&&equivalent(c,existing,v))return {...base,status:'same'}
  if(hasCurrent&&input.mode==='empty')return {...base,status:'skipped',reason:'保留已有内容'}
  if(job.foreign)return {...info,status:hasCurrent?'conflict':'review',reason:'此段经历与本地记录不一致，请核对'}
  if(!v){
    if(hasCurrent)return {...base,status:'skipped',reason:'保留已有内容'}
    return {...info,status:'missing',reason:m.reason||(m.field?'请补充资料':'未匹配到字段')}
  }
  if(hasCurrent&&input.mode==='smart')return {...info,status:'conflict',reason:'已有内容不同'}
  if(ask||m.score<90)return {...info,status:'review',reason:ask?'填写前请确认':m.reason||'请核对字段含义'}
  const month=job.linkedMonth
  const monthWasEmpty=month&&!clean(read(month.c))
  if(monthWasEmpty&&!format(month.c,rowValue(entry,m.field),m.field)){
    return {...info,status:'review',reason:'网页选择年份会默认填入 1 月，请同时补充实际月份'}
  }
  const result=await write(c,v,()=>run!==epoch)
  if(result.ok&&monthWasEmpty&&equivalent(month.c,read(month.c),'1'))month.defaultMonth=true
  return result.ok?{...base,status:'filled'}:{...info,status:'failed',reason:result.reason}
}

/** Executes sequentially so province/city selectors and dynamic layouts can settle. */
export async function fill(input:EngineInput,progress?:(done:number,total:number)=>void):Promise<FieldResult[]>{
  const run=++epoch
  paused=false
  clearHistory()
  bindings.clear()
  deny=new WeakSet()
  currentSignals=[]
  const prepared=withTags(input)
  const jobs:Job[]=[]
  for(const root of roots()){
    if(!await runnable(run))return []
    jobs.push(...await expand(root,prepared,run))
  }
  const signals:FieldResult[]=[]
  const done=new Set<HTMLElement>()
  const process=async(job:Job)=>{
    if(!job.c.el.isConnected||done.has(job.c.el))return
    done.add(job.c.el)
    const result=await runField(job,prepared,run)
    if(run!==epoch)return
    signals.push(result)
    progress?.(signals.length,Math.max(signals.length,jobs.length))
    if(signals.length%6===0||job.c.el.matches('select,input[type=radio]'))await sleep(20)
  }
  progress?.(0,jobs.length)
  for(const j of jobs){
    if(!await runnable(run))return signals
    await process(j)
  }
  // A previous selection can reveal a new field. Only one bounded follow-up pass.
  await sleep(60)
  if(run!==epoch)return signals
  for(const root of roots()){
    for(const j of plan(root,prepared)){
      if(!await runnable(run))return signals
      if(!done.has(j.c.el))await process(j)
    }
  }
  for(const result of signals){
    const c=bindings.get(result.id)?.control
    if(!c?.el.isConnected)continue
    if(result.status==='filled'&&(!clean(read(c))||c.el.matches(':invalid,[aria-invalid=true]'))){
      result.status='failed'
      result.reason='页面未保留填写结果，请检查'
    }
  }
  if(run===epoch)currentSignals=signals.filter(s=>bindings.get(s.id)?.control.el.isConnected)
  return currentSignals
}
export function getElement(id:string){return bindings.get(id)?.control.el}
export function focusField(id:string) {
  const el=getElement(id)
  if(!el?.isConnected)return
  el.scrollIntoView?.({block:'center',behavior:'smooth'})
  el.focus({preventScroll:true})
  el.animate?.([{outline:'3px solid #0871ff'},{outline:'3px solid transparent'}],{duration:1600})
}
export async function setField(id:string,value:string):Promise<boolean>{
  const binding=bindings.get(id)
  if(!binding||binding.forbidden||!binding.control.el.isConnected||guard(binding.control))return false
  const current=controlsFor(binding.control.el.getRootNode() as Scope).find(c=>c.el===binding.control.el)
  if(!current||guard(current)||current.label!==binding.control.label||deny.has(current.el))return false
  const result=await write(current,value)
  if(result.ok){
    const s=currentSignals.find(s=>s.id===id)
    if(s)s.status='filled'
  }
  return result.ok
}
export async function setTarget(el:Element,value:string):Promise<boolean>{
  const node=el.closest<HTMLElement>(targetSelector)
  if(!node||deny.has(node)||!active(node))return false
  const c=controlsFor(node.getRootNode() as Scope).find(c=>c.nodes.includes(node))
  if(!c||guard(c))return false
  return setField(bind(c,false),value)
}
export function stop(){epoch++;paused=false;currentSignals=[]}
export function pause(state:boolean){paused=state}
export function undo(){stop();return undoChanges()}
/** Forget local rollback data without changing the employer's page. */
export function undoReset(){stop();clearHistory();bindings.clear()}

export async function nextPage():Promise<string>{
  if(paused)return '任务已暂停'
  if(!currentSignals.some(s=>['filled','same','skipped'].includes(s.status)))return '请检查当前页面'
  if(currentSignals.some(s=>['failed','conflict','review'].includes(s.status)))return '请先确认有差异或填写失败的项目'
  const scopes=roots()
  const candidates:HTMLElement[]=[]
  for(const root of scopes) {
    const confirmers=Array.from(root.querySelectorAll<HTMLElement>('dialog[open],[aria-modal=true],iframe[src*="captcha" i],[class*="captcha" i],[id*="captcha" i],input[type=password],[aria-invalid=true],.ant-form-item-explain-error,.el-form-item__error'))
    if(confirmers.some(visible))return '请先处理验证、弹窗或表单错误'
    for(const c of controlsFor(root)){
      if(c.el.matches('input[type=file]')&&!c.required)continue
      if((c.required&&!clean(read(c)))||c.el.matches(':invalid')||(!read(c)&&!c.el.matches('input[type=search]')&&guard(c)))return '请检查未填写项或需本人确认的内容'
    }
    for(const el of root.querySelectorAll<HTMLElement>(buttons)) {
      if(!active(el))continue
      const text=buttonText(el)
      if(/^(提交|提交申请|确认提交|立即申请|申请职位|确认投递|立即投递|提交简历|完成申请|投递简历|submit|apply now|finish)$/i.test(text))return '已到提交页，请本人检查并提交'
      if(/^(?:下一步|下一页|next|next step|next page)\s*[>›»→]?$/i.test(text)&&safeButton(el))candidates.push(el)
    }
  }
  if(candidates.length!==1)return '未找到唯一安全的下一步按钮，请手动继续'
  candidates[0].click()
  currentSignals=[]
  return ''
}
