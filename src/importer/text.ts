import type { Line } from './source'

export const normalize = (s: string) => s.normalize('NFKC').trim().replace(/\u200b|\ufeff/g, '')
export const compact = (s: string) => normalize(s).replace(/\s/g, '')
export const cleaned = (s:string) => normalize(s).replace(/^[\s|·●▪◆•➢▶★◇:—-]+|[\s|·:—-]+$/g, '')
const headings: [RegExp,string][] = [
  [/^(?:教育(?:背景|经历|信息|情况)|学习经历|学历(?:背景|信息)|院校信息)/, '教育经历'],
  [/^(?:(?:工作|实习|职业|任职|实践)(?:经历|经验|信息|背景|情况)|工作及实习经历)/, '实习经历'],
  [/^(?:项目(?:经验|经历|实践|介绍|成果|信息)|个人项目|主要项目)/, '项目经历'],
  [/^(?:(?:科研|研究|学术)(?:项目|成果|经历|经验|论文)|论文专利)/,'科研经历'],
  [/^(?:(?:校园|校内|在校|社团|学生|社会)(?:工作|实践|活动|经历|任职|经验)|课外活动)/, '校园经历'],
  [/^(?:技能(?:特长|清单|证书)|(?:专业|相关|掌握|技术|个人|核心|其他|计算机)技能|技能|技术栈)/, '专业技能'],
  [/^(?:(?:英语|外语|语言)(?:水平|能力|成绩|技能))/, '语言能力'],
  [/^(?:获奖(?:情况|经历|信息|成果|荣誉)?|(?:其余|主要|所获|个人)奖项|(?:校内|个人|所获|相关)?荣誉(?:奖项|奖励|证书|情况)?|奖项|竞赛与获奖|(?:竞赛|比赛)(?:经历|情况|获奖))/, '竞赛与获奖'],
  [/^(?:资格证书|相关证书|职业证书|证书)/, '资格证书'],
  [/^(?:自我评价|个人评价|自我介绍|个人简介|个人优势|职业规划)/, '常用回答'],
  [/^(?:个人信息|基本(?:资料|情况|信息)|联系方式|求职意向)/, '基本信息'],
]

export type Part = {group:string; heading:string; start: number; lines: Row[]}
export type Row = Line & {n:number}

export function sections(lines: Line[]): Part[] {
  const parts: Part[]=[{group:'基本信息',heading:'',start:0,lines:[]}]
  lines.forEach((l,n) => {
    let text=normalize(l.text).replace(/^[·●▪◆•➢▶★◇【「\s]+/, '')
    if (!text || /^(-\s*)?\d+\s*(\/|of)\s*\d+(\s*-)?$/i.test(text)) return
    const title = text.replace(/\s+/g,'')
    let section = parts.at(-1)!
    for (const [pattern, group] of headings) {
      const heading = title.match(pattern)?.[0]
      if (!heading) continue
      const end = text.match(new RegExp('^'+heading.split('').join('\\s*')))?.[0].length ?? heading.length
      const rest=text.slice(end)
      if (rest && !/^[\s:】」/|]/.test(rest)) break
      if (section.group==='项目经历' && /^(技术栈|项目介绍|项目成果)$/.test(heading) && rest.trim()) break
      if (heading==='求职意向' && rest.trim()) break
      section={group,heading,start:n,lines:[]}
      parts.push(section)
      text=rest.replace(/^[\s:】」/|]+/,'').replace(/^(?:Education|Experiences?|Skills?|Experiences? of Work|Projects?)$/i,'')
      break
    }
    if (text.trim()) section.lines.push({...l,text,n})
  })
  return parts
}

const dateToken=String.raw`(?:19|20)\d\d(?:\s*[年.\/-]\s*(?:1[0-2]|0?[1-9])(?!\d)(?:\s*[月.\/-]\s*(?:3[01]|[12]\d|0?[1-9])(?!\d)日?)?月?)?年?`
export const range = new RegExp('('+dateToken+')\\s*[-~—–至到一―]+\\s*('+dateToken+'|至今|今|现在|Present)', 'i')
export const singleDate = new RegExp('(?<!\\d)'+dateToken+'(?!\\d)')
export function normalizeDate(s: string) {
  return s.match(/\d+/g)?.map(i=>i.padStart(2,'0')).join('-') || '至今'
}

/** Treat a date range on its own line as the header of the next block.
 * A single range lower in the paragraph can instead follow its title in Word. */
export function splitRows(lines:Row[], key: RegExp): Row[][] {
  const dated = lines.filter(r => range.test(r.text))
  if (!dated.length) {
    const blocks:Row[][]=[]
    for(const row of lines) {
      if(!blocks.length||/^(?:公司名称|工作单位|项目名称|学校名称|毕业院校|活动名称)\s*:/.test(row.text))blocks.push([])
      blocks.at(-1)!.push(row)
    }
    return blocks
  }
  const blocks:Row[][]=[]
  const lead = lines.indexOf(dated[0])
  const offset = lead && (!cleaned(dated[0].text.replace(range,'')) || key.test(lines[0].text)) ? lead : 0
  let cursor=0
  for (let i=1;i<dated.length;i++) {
    const lastDate=lines.indexOf(dated[i-1]),current=lines.indexOf(dated[i])
    let end=current
    if (offset && !cleaned(dated[i].text.replace(range,''))) {
      end=Math.max(lastDate+1, current-offset)
      const match=lines.slice(lastDate+1,current).findLastIndex(row=>key.test(row.text))
      if (match!==-1) end=lastDate+1+match
    }
    blocks.push(lines.slice(cursor,end))
    cursor=end
  }
  blocks.push(lines.slice(cursor))
  return blocks
}

export function mergeLines(rows: Row[]) {
  return rows.reduce((s,r,i)=>{
    const prev=rows[i-1]
    if (!prev) return r.text
    const wrap = prev.box && prev.box.x+prev.box.w > .88 && r.font === prev.font && !/[。；;!?]$/.test(prev.text)
    const sep=wrap ? (/[a-z]$/i.test(prev.text)&&/^[a-z]/i.test(r.text)?' ':''):'\n'
    return s+sep+r.text
  },'')
}
