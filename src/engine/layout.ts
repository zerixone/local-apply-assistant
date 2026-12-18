import {type Entry, type EngineInput} from '../model'
import {type Control, type Scope, CHOICE, boxSelector, clean, isCombo, norm, scan, visible} from './dom'
import {groupFor, type Match} from './match'

// Four menus can share one title. Never infer a time range from four unrelated selects.
const dateBox='.month-range-select,.apply-form__date_group_info,.apply-form__date_info,[class^="apply-field-"],[class*=" apply-field-"],'+boxSelector
const rangeTitle=/^(?:起止时间|就读时间|就读日期|在校时间|工作时间|实习时间|项目时间|项目周期|起止年月|起止日期)$/
const singleTitle=/^(?:获奖时间|获奖年月|获奖日期|颁奖时间|入学时间|毕业时间|开始时间|结束时间|出生日期)$/
function part(c:Control){
  const option=c.el.tagName==='SELECT'?(c.el as HTMLSelectElement).options[0]?.text:''
  const hints=[...c.hints,clean(option)]
  if(hints.some(h=>/^(?:请选择)?(?:年|年份|yyyy|year)$/i.test(h)))return '年份'
  if(hints.some(h=>/^(?:请选择)?(?:月|月份|mm|month)$/i.test(h)))return '月份'
  return ''
}

function splitDates(controls:Control[]){
  const groups=new Map<Element,Control[]>()
  for(const c of controls){
    if(c.el.matches(CHOICE)||!(c.el.matches('select')||isCombo(c.el)))continue
    const box=c.el.closest(dateBox) || c.el.parentElement
    if(!box||box===c.el.ownerDocument.body)continue
    const group=groups.get(box)||[]
    group.push(c)
    groups.set(box,group)
  }
  for(const [box,list] of groups){
    if(list.length!==4 && list.length!==2)continue
    const field=box.closest('.apply-form__field,[class^="apply-field-"],[class*=" apply-field-"]')||box
    const title=clean(field.querySelector('.apply-form__field-title-text,[class^="title-"] > span:first-child')?.textContent).replace(/[*:]/g,'').trim()
    const candidates=[title,...list.flatMap(c=>c.hints)]
    const label=candidates.find(t=>rangeTitle.test(t)||singleTitle.test(t))
    const range=list.length===4
    const cx=groupFor(list[0].context)
    if(!label||range!==rangeTitle.test(label)||list.some(c=>c.context!==list[0].context))continue
    if(range&&!['教育经历','实习经历','项目经历','科研经历','校园经历'].includes(cx))continue
    const parts=list.map(part)
    const knownOrder=box.matches('.month-range-select,.apply-form__date_group_info,.apply-form__date_info,[class*="date_group_info-"],[class*="date_info-"]')||
      (box.closest('[data-nav-id^="block-"]')&&list.every(c=>c.el.closest('[class*="sd-Select-container-"]')))
    if(parts.some((p,i)=>p?p!==(i%2?'月份':'年份'):!knownOrder))continue
    const names=range?(cx==='教育经历'?['入学','毕业']:['开始','结束']):[/奖/.test(label)?'获奖':label.slice(0,2)]
    list.forEach((c,i)=>{
      const base=names[Math.floor(i/2)]
      c.label=base+(i%2?'月份':'年份')
      c.hints=[base+(base==='出生'?'日期':'时间'),c.label,...c.hints]
    })
  }
}

export function controlsFor(root:Scope){
  const controls=scan(root)
  splitDates(controls)
  return controls
}

export function separateInternships(root:Scope,controls:Control[]){
  return controls.some(c=>/^实习(?:经历|经验)$/.test(c.context))||
    Array.from(root.querySelectorAll<HTMLElement>('[data-nav-id="block-practiceInfo"],.apply-form__title-text,.theme-border-color,h2,h3,[role=heading]'))
      .some(t=>(t.matches('[data-nav-id="block-practiceInfo"]')||/^实习(?:经历|经验)$/.test(clean(t.textContent)))&&visible(t))
}
export const employmentOnly=(cx:string)=>/^(?:工作经历|工作经验|任职经历)$/.test(cx)
export const recordBox='.apply-form__fields,[class^="apply-fields-"],[class*=" apply-fields-"]'

// Summary fields do not take a position in a list of employment or school records.
export function summary(c:Control,m:Match,entries:Entry[]){
  const label=norm(c.label)
  let rank:((e:Entry)=>number)|undefined
  if(label==='最近公司'&&m.group==='实习经历'&&m.field==='公司名称'){
    rank=e=>{
      const end=e.fields.结束时间
      if(/^(至今|现在|今)$/.test(end))return Infinity
      const d=(end||e.fields.开始时间||'').match(/^(\d{4})(?:[-./年](\d{1,2}))?/)
      return d?Number(d[1])*100+Number(d[2]||0):0
    }
  }
  if(m.group==='教育经历'&&(label==='最高学历'||groupFor(c.context)==='基本信息')){
    const levels=[/初中/,/高中|中专/,/大专|专科/,/本科/,/硕士|研究生/,/博士/]
    rank=e=>levels.findLastIndex(re=>re.test(e.fields.学历))
  }
  if(!rank)return false
  const available=entries.filter(e=>e.fields[m.field]?.trim())
  const entry=available.sort((a,b)=>rank(b)-rank(a))[0]
  if(entry)m.entryId=entry.id
  return true
}

// A language picker expects a language, not an exam name or a guessed proficiency.
export function languageRows(input:EngineInput,byLanguage:boolean){
  const entries=input.profile.语言能力||[]
  if(!byLanguage)return entries
  const seen=new Set<string>()
  return entries.flatMap(e=>{
    const exam=norm(e.fields.考试名称||'')
    const canInfer=!input.policy['语言能力.考试名称']||input.policy['语言能力.考试名称']==='auto'
    const language=e.fields.语言类型?.trim()||(canInfer&&/^(?:英语|大学英语|cet[46]|ielts|toefl|雅思|托福)/.test(exam)?'英语':'')
    if(!language||seen.has(language))return []
    seen.add(language)
    return [{...e,fields:{...e.fields,语言类型:language}}]
  })
}
