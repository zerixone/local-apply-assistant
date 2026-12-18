import { describe, expect, it } from 'vitest'
import { orderRows, textLines } from '../src/importer/source'
import { parseLines } from '../src/importer/parse'
import { conflictKey, joinDraft, reconcile, reclassify } from '../src/importer/merge'

const parse=(txt:string)=>parseLines(textLines(txt))
describe('本机解析简历',()=>{
  it('重排 PDF 坐标，保留原始日期精度，不从现居地和年龄推断敏感信息',()=>{
    const line=orderRows([
      {x:410,y:91,w:60,h:11,font:'b',text:'2023-2027'},
      {x:20,y:91.3,w:65,h:13,font:'b',text:'明川大学'},
      {x:245,y:90,w:25,h:11,font:'b',text:'本科'},
      {x:120,y:90.5,w:48,h:11,font:'b',text:'通信工程'},
    ],600,880,1)
    expect(line).toHaveLength(1)
    const ds=parseLines([...textLines('顾小样\n年龄：21 岁\t现居：上海\n电话：138 0000 0000\t邮箱：demo@example.org\n教育背景'),...line])
    expect(ds.find(d=>d.group==='基本信息')?.fields).toEqual({姓名:'顾小样',年龄:'21',现居城市:'上海'})
    expect(ds.find(d=>d.group==='联系方式')?.fields).toEqual({手机号:'138' + '0'.repeat(8),邮箱:'demo@example.org'})
    expect(ds.find(d=>d.group==='教育经历')?.fields).toEqual({学校:'明川大学',专业:'通信工程',学历:'本科',入学时间:'2023',毕业时间:'2027'})
  })
  it('按日期切分实习，保留多任务并合并跨页内容',()=>{
    const lines=textLines('实习经历\n远川科技\t2026.7-2026.9\n硬件工程师\n设计原理图\n完成仪表电路及原型测试。\n打样交付\n编制物料单并整理交付文件。\n海岚公司\t2025年7月 至 2025年8月\n研发实习生\n参与前端开发。')
      .map((r,i)=>({...r,page:i>4?2:1,font:[3,5].includes(i)?'bold':'body'}))
    const ds=parseLines(lines)
    expect(ds).toHaveLength(2)
    expect(ds[0].tasks?.map(t=>t.title)).toEqual(['设计原理图','打样交付'])
    expect(ds[0].fields.开始时间).toBe('2026-07')
    expect(ds[1].fields.结束时间).toBe('2025-08')
    expect(ds[1].fields.岗位).toBe('研发实习生')
    expect(ds[1].fields.工作内容).toBe('参与前端开发。')
  })
  it('校园项目中的奖项不当作职务、参赛日期不当作获奖日期',()=>{
    const ds=parse('校园经历\n校机器人比赛 2025.10–2025.12\n二等奖\n负责机械设计\n其余奖项\t设计竞赛一等奖\t2025.1\n英语能力 大学英语六级（CET-6）500分；雅思6.5')
    expect(ds[0].group).toBe('项目经历')
    expect(ds[0].fields.项目角色).toBeUndefined()
    expect(ds[1].fields.获奖时间).toBeUndefined()
    expect(ds[2].fields.获奖时间).toBe('2025-01')
    expect(ds.slice(3).map(d=>d.fields)).toEqual([{考试名称:'CET-6',成绩:'500'},{考试名称:'雅思',成绩:'6.5'}])
  })
  it('支持另一种分行日期排列、Word 段落与细分技能标题',()=>{
    const ds=parse('姓名：顾小样\n\n实习经验：\n\n万川公司\n2025-01 至今\n前端开发实习生\n负责功能测试。\n北城公司\n2024.01 - 2024.03\n硬件工程师\n负责技术验证。\n专业技能\n嵌入式：C++, Python')
    expect(ds.map(d=>d.group)).toEqual(['基本信息','实习经历','实习经历','专业技能'])
    expect(ds[1].fields.结束时间).toBe('至今')
    expect(ds[2].fields.公司名称).toBe('北城公司')
    expect(ds[3].fields.技能描述).toBe('C++, Python')
  })
})
describe('校对与合并',()=>{
  it('比赛名称排在前面后，重导独立奖项仍能匹配，一场比赛的不同奖项仍可并存',()=>{
    const awards=parse('获奖经历\n优秀学生奖\n团队一等奖\n个人二等奖')
    for(const item of awards.slice(1))item.fields.比赛名称='机器人挑战赛'
    const old={竞赛与获奖:[{id:'existing',fields:{奖项名称:'优秀学生奖'}}]}
    const first=reconcile(old,awards,new Set()).merged
    expect(first.竞赛与获奖.map(e=>e.fields.奖项名称)).toEqual(['优秀学生奖','团队一等奖','个人二等奖'])
    expect(reconcile(first,awards,new Set()).merged).toEqual(first)
  })
  it('原资料保留，冲突字段只有主动勾选后覆盖，重复导入不丢失记录 ID',()=>{
    const p={基本信息:[{id:'base',fields:{姓名:'顾小样',现居城市:'重庆',籍贯:'宁波'}}],教育经历:[{id:'school',fields:{学校:'明川大学',入学时间:'2023-09'}}]}
    const ds=parse('姓名：顾小样\n现居城市：南京\n教育经历\n明川大学 通信工程 本科 2023-2027')
    const {merged,conflicts}=reconcile(p,ds,new Set())
    expect(conflicts.size).toBe(2)
    expect(merged.基本信息).toEqual(p.基本信息)
    expect(merged.教育经历).toHaveLength(1)
    expect(merged.教育经历[0].id).toBe('school')
    expect(merged.教育经历[0].fields.入学时间).toBe('2023-09')
    const next=reconcile(p,ds,new Set([conflictKey(ds[0],'现居城市')])).merged
    expect(next.基本信息[0].fields.现居城市).toBe('南京')
    expect(next.基本信息[0].fields.籍贯).toBe('宁波')
    expect(p.基本信息[0].fields.现居城市).toBe('重庆')
  })
  it('可更换经历分类、合并分段',()=>{
    const ds=parse('校园经历\n科普活动 2023-2024\n实验展示\n第二期 2024-2025\n校内交流')
    const grouped=joinDraft(ds[0],ds[1])
    const project=reclassify(grouped,'项目经历')
    expect(project.fields.项目名称).toContain('科普活动')
    expect(project.fields.项目描述).toEqual('实验展示\n校内交流')
  })
})
