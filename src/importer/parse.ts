import { SCHEMA, uid, type Entry } from '../model'
import { cleaned, compact, mergeLines, normalizeDate, range, sections, singleDate, splitRows, type Part, type Row } from './text'
import type { Line } from './source'

export type Draft = Entry & {
  group: string
  refs: Record<string, number[]>
  check: string[]
}
export const emptyDraft=(group:string):Draft=>({id:uid(),group,fields:{},refs:{},check:[]})
export const singleGroups=['基本信息','联系方式','求职意向','实习安排']

function set(d:Draft,key:string,value:string|undefined,source:Row|Row[],review=false) {
  if (!value?.trim() || d.fields[key]) return
  d.fields[key]=value.trim()
  d.refs[key]=(Array.isArray(source)?source:[source]).map(r=>r.n)
  if (review) d.check.push(key)
}

const school=/[\p{Script=Han}]{2,22}?(?:大学|学院|学校|中学)/u
const org=/公司|企业|设计院|研究院|工作室|事务所|科技$|大学|学院/
const role=/工程师|开发|设计师|销售|运营|经理|实习生|主管|负责人|助理|主管|专员|组长|成员|队员|队长|委员|部长|干事|主席|班长|会长|社长|团支书|技术员|研究员/
const rank=/(?:[一二三特优四五\d]等奖|[金银铜优]奖|优秀奖|[冠亚季]军|[金银铜]牌|[市省县国校]级奖项)/

function contact(rows: Row[]) {
  const info=emptyDraft('基本信息'), contact=emptyDraft('联系方式'), role=emptyDraft('求职意向'), availability=emptyDraft('实习安排')
  for (const r of rows) {
    const s = r.text
    set(info,'姓名',s.match(/姓\s*名\s*:\s*([\p{Script=Han}·]{2,8})/u)?.[1],r)
    set(info,'年龄',s.match(/(?:年龄\s*:\s*|^)(\d{1,2})\s*岁/)?.[1],r)
    set(info,'出生日期',s.match(/(?:出生(?:日期|年月)|生日)\s*:\s*([\d.\/-年月日]{4,12})/)?.[1],r)
    set(info,'现居城市',s.match(/(?:现居(?:住地|城市|地)?|居住地|所在城市)\s*:\s*([^\s|，,;]+)/)?.[1],r)
    for (const key of ['民族','籍贯','性别','政治面貌','国籍']) {
      set(info,key,s.match(new RegExp(key+'\\s*:\\s*([^\\s|，,;]+)'))?.[1],r)
    }
    set(contact,'邮箱',s.match(/[A-Z\d._%+-]+@[A-Z\d.-]+\.[a-z]{2,}/i)?.[0],r)
    const cleanPhone=s.replace(/[ -]/g,'')
    if(!/紧急|家长/.test(s)) set(contact,'手机号',cleanPhone.match(/(?:^|[^\d])(?:\+?86)?(1[3-9]\d{9})(?!\d|@)/)?.[1],r)
    set(contact,'微信',s.match(/微信(?:号)?\s*:\s*([a-z\d_-]+)/i)?.[1],r)
    set(contact,'GitHub',s.match(/https?:\/\/github\.com\/[a-z0-9-]+/i)?.[0],r)
    set(role,'意向岗位',s.match(/(?:求职意向|应聘职位|目标岗位|意向岗位)\s*[:\t ]+\s*([^\t|;]+)/)?.[1],r)
    set(role,'意向城市',s.match(/(?:期望城市|意向城市|期望工作地点)\s*:\s*([^\s|;]+)/)?.[1],r)
    set(availability,'每周实习天数',s.match(/每周(?:实习|到岗|出勤)(?:天数)?\s*:?\s*([1-7])\s*天/)?.[1],r)
    set(availability,'可实习时长',s.match(/(?:可连续实习|可实习时长|实习时长)\s*:?\s*(\d{1,2})\s*个月/)?.[1],r)
    const day=s.match(/(?:最快到岗|最早到岗|到岗时间)\S{0,2}\s*:\s*(.+)/)?.[1]?.match(singleDate)?.[0]
    if(day)set(availability,'最早到岗日期',normalizeDate(day),r)
  }
  if(!info.fields.姓名) {
    const candidate=rows.slice(0,4).find(r=>/^[\p{Script=Han}·]{2,4}$/u.test(compact(r.text)) && !/简历|应聘|资料|毕业|电话|手机|邮箱|学校|专业|教育|校园|招聘|年龄|姓名|信息|联系方式|经历|岗位|个人|地址|性别|籍贯|现居/.test(compact(r.text)))
    if(candidate) set(info,'姓名',compact(candidate.text),candidate, true)
    if(!candidate&&rows[0]) {
      const name=rows[0].text.match(/^([\p{Script=Han}·]{2,5})[\s|]+(?=(?:联系方式|电话|男|女|1[3-9]\d{9}|[a-z.\d]+@))/iu)?.[1]
      if(name&&!/简历|信息|联系/.test(name)) set(info,'姓名',name,rows[0],true)
    }
  }
  return [info,contact,role,availability]
}

function setDates(d:Draft,rows:Row[],education=false) {
  const source=rows.find(r=>range.test(r.text))
  if(!source) return
  const m=source.text.match(range)!
  set(d,education?'入学时间':'开始时间',normalizeDate(m[1]),source)
  set(d,education?'毕业时间':'结束时间',normalizeDate(m[2]),source)
}

function education(rows:Row[]) {
  const d=emptyDraft('教育经历')
  setDates(d,rows,true)
  for(const r of rows) {
    const text=cleaned(r.text.replace(range,' ')).replace(/(?:毕业院校|就读院校|学校(?:名称)?|院校|大学名称)\s*:\s*/,'')
    const schoolName = text.match(school)?.[0]
    if(schoolName && !d.fields.学校) set(d,'学校',schoolName,r)
    const degree=text.match(/博士(?:研究生)?|硕士(?:研究生)?|本科|专科|大专|研究生|高中/)?.[0]
    set(d,'学历',degree,r)
    set(d,'学位',text.match(/学士|硕士学位|博士学位/)?.[0],r)
    const gpa=text.match(/(?:GPA|平均绩点|绩点)\s*:?\s*(\d(?:\.\d+)?)\s*(?:\/\s*(\d(?:\.\d+)?))?/i)
    set(d,'GPA',gpa?.[1],r)
    set(d,'绩点满分',gpa?.[2],r)
    const position=text.match(/(?:专业|年级)?排名\s*:?\s*(\d+%?)(?:\s*\/\s*(\d+))?/)
    set(d,'专业排名',position?.[1],r)
    set(d,'专业人数',position?.[2],r)
    const rest=cleaned(text.replace(schoolName||'','').replace(degree||'','').replace(/学历\s*:/,''))
    const major=rest.match(/(?:专业|主修)\s*:\s*([^\s,，|;]+)/)?.[1]
    if(major) set(d,'专业',major,r)
    const college=rest.match(/[\p{Script=Han}]{2,12}学院/u)?.[0]
    if(college) set(d,'学院',college,r)
    const part=cleaned(rest.replace(college||'','')).split(/[\s,|;·()]+/).find(s=>s && !/学士|学院|全日制|课程|成绩|荣誉|奖|班|分|级|学生|学位|GPA|排名|绩点/i.test(s))
    if(part && part.length>=2 && part.length<22 && /^[\p{Script=Han}a-zA-Z]+$/u.test(part))
      set(d,'专业',part.replace(/专业$/,''),r,true)
  }
  return d
}

function award(row:Row,contest?:string) {
  const d=emptyDraft('竞赛与获奖')
  const date=contest?null:row.text.match(singleDate)?.[0]
  const title=cleaned(row.text.replace(date||'',''))
  set(d,'奖项名称',title,row)
  set(d,'比赛名称',contest,row)
  set(d,'奖项等级',title.match(rank)?.[0],row)
  if(date)set(d,'获奖时间',normalizeDate(date),row)
  return d
}

// A visually distinct short heading followed by long paragraphs starts a task.
// Work across page boundaries without resetting a task on the next page.
function tasks(d:Draft,rows:Row[],description:string) {
  const starts=rows.filter((r,i)=>{
    const next=rows[i+1]
    if (!next||r.text.length>38||/[。;，,]/.test(r.text)) return false
    const different = r.font && next.font && r.font!==next.font && next.text.length>r.text.length
    return different || /^([•▪●·]|\d{1,2}[.、])/u.test(r.text)
  })
  if (starts.length<2 || starts[0]!==rows[0]) {
    set(d,description,mergeLines(rows),rows)
    return
  }
  d.tasks=starts.map((r,i)=>{
    const end=starts[i+1]?rows.indexOf(starts[i+1]):rows.length
    const body=rows.slice(rows.indexOf(r)+1,end)
    d.refs['task'+i]=[r.n,...body.map(r=>r.n)]
    return {title:cleaned(r.text),detail:mergeLines(body)}
  })
}

function experience(group:string,rows:Row[]) {
  const work=group==='实习经历'
  const stripped=rows.map(r=>({...r,text:cleaned(r.text.replace(range,' '))})).filter(r=>r.text)
  const header=stripped.shift()
  if(!header)return []
  let title=header.text.replace(/^(?:公司(?:名称)?|项目名称|项目|工作单位|单位|活动名称)\s*:\s*/,'')
  const words=title.split(/[\t|]+|\s{2,}/).map(cleaned).filter(Boolean)
  let position=words.length>1 ? words.find(w=>w.length<30&&role.test(w)&&!org.test(w)) : undefined
  if (!position && work) position=title.match(/\s+(\S{2,20})$/)?.[1]
  if(position&&role.test(position)) title=cleaned(title.replace(position,''))
  else position=undefined
  const autoProject=group==='校园经历'&&/比赛|竞赛|锦标赛|世锦赛|精英赛|项目|大创|创新创业|挑战赛/.test(title)
  if(autoProject)group='项目经历'
  const d=emptyDraft(group)
  if(autoProject)d.tags=['校园经历']
  const [name]=SCHEMA[group]
  const job=work?'岗位':group==='校园经历'?'职务':group==='项目经历'?'项目角色':''
  set(d,name,title,header,!range.test(rows.map(r=>r.text).join(' ')))
  setDates(d,rows)
  if(job&&position)set(d,job,position,header,true)
  const output=[d]
  const next=stripped[0]
  if(next&&next.text.length<=30&&rank.test(next.text)) {
    set(d,group==='项目经历'?'项目成果':work?'工作成果':'活动描述',next.text,next)
    output.push(award(next,title))
    stripped.shift()
  } else if(job&&!position&&next&&next.text.length<=30&&(role.test(next.text)||/^(?:职位|岗位|项目角色|角色|职务)\s*:/.test(next.text))&&!/[，。;]/.test(next.text)) {
    set(d,job,next.text.replace(/^(?:职位|岗位|项目角色|角色|职务)\s*:\s*/,''),next)
    stripped.shift()
  }
  for(let i=stripped.length-1;i>=0;i--) {
    const r=stripped[i]
    const pair=r.text.match(/^([^\s:]{2,8})\s*:\s*(.+)$/)
    if(pair&&SCHEMA[group].includes(pair[1])&&!d.fields[pair[1]]&&!/工作内容|描述|研究内容/.test(pair[1])) {
      set(d,pair[1],pair[2],r)
      stripped.splice(i,1)
    }
  }
  if(work||group==='项目经历')tasks(d,stripped,work?'工作内容':'项目描述')
  else set(d,group==='校园经历'?'活动描述':'研究内容', mergeLines(stripped),stripped)
  return output
}

function languages(rows: Row[]) {
  const out:Draft[]=[]
  for (const r of rows) {
    const matches=r.text.matchAll(/(?:大学)?英语(?:四|六)级(?:\s*\(\s*CET[- ]?[46]\s*\))?|CET[- ]?[46]|雅思(?:\s*\(IELTS\))?|IELTS|托福|TOEFL|GRE|GMAT/ig)
    for (const result of matches) {
      const d=emptyDraft('语言能力')
      const name=result[0]
      set(d,'考试名称',/六|6/.test(name)?'CET-6':/四|4/.test(name)?'CET-4':name,r)
      const score=r.text.slice(result.index!+name.length).match(/^\s*(?:[: ,]|成绩|总分)*\s*(\d{1,3}(?:\.\d+)?)(?!\d)/)
      set(d,'成绩',score?.[1],r)
      out.push(d)
    }
  }
  return out
}

function skills(rows:Row[]) {
  const out:Draft[]=[]
  for(let i=0;i<rows.length;i++) {
    const r=rows[i]
    if(!r.text)continue
    const d=emptyDraft('专业技能')
    const heading=cleaned(r.text.split(':')[0])
    set(d,'技能名称',heading,r,heading.length>20)
    let j=i+1
    while(j<rows.length&&(rows[j].text.length>24|| (rows[j].font && rows[j].font!==r.font && (rows[j].fontSize??0)<(r.fontSize??0))))j++
    const rest=[r.text.split(':').slice(1).join(':'), mergeLines(rows.slice(i+1,j))].filter(Boolean).join('\n')
    set(d,'技能描述',rest,rows.slice(i,j))
    i=j-1
    out.push(d)
  }
  return out
}

function parsePart(p:Part) {
  const {lines,group}=p
  if(!lines.length)return []
  switch(group) {
    case '基本信息': {
      const basics=contact(lines)
      if(p.heading==='求职意向')set(basics[2],'意向岗位',lines[0].text,lines[0],true)
      const schools=lines.filter(row=>school.test(row.text)&&/(?:教育|院校|学校|本科|硕士|博士|专科)/.test(row.text))
      if(schools.length)basics.push(education(lines.filter(row=>schools.includes(row)||/^(?:(?:所学)?专业|学历|学位|GPA)\s*:/.test(row.text))))
      return basics
    }
    case '教育经历': return splitRows(lines,school).map(education)
    case '实习经历':
    case '项目经历':
    case '校园经历':
    case '科研经历': return splitRows(lines,org).flatMap(block=>experience(group,block))
    case '专业技能': return skills(lines)
    case '竞赛与获奖':return lines.map(r=>award(r))
    case '资格证书':return lines.map(r=>{
      const d=emptyDraft(group)
      const date=r.text.match(singleDate)?.[0]
      set(d,'证书名称',cleaned(r.text.replace(date||'','')),r)
      if(date)set(d,'获得时间',normalizeDate(date),r)
      return d
    })
    case '常用回答':{
      const d=emptyDraft(group)
      set(d,'问题',p.heading,lines[0])
      set(d,'回答',mergeLines(lines),lines)
      return [d]
    }
    default:return []
  }
}

export function parseLines(lines:Line[]):Draft[] {
  const parts=sections(lines)
  const result=parts.flatMap(parsePart)
  result.push(...languages(parts.flatMap(p=>p.lines)))
  return result.filter(d=>Object.keys(d.fields).length)
}
