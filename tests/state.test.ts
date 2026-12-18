import 'fake-indexeddb/auto'
import {afterAll,beforeEach,describe,expect,it} from 'vitest'
import {activeData,parseData,parseRules} from '../src/logic'
import {mergeBundle} from '../src/profile/save'
import {db,insertHistory,read,remember,saveRule,update} from '../src/store'
import {emptyBundle} from '../src/model'
beforeEach(async()=>{await db.state.clear();await db.history.clear()})
afterAll(async()=>{await db.delete()})
describe('本地资料',()=>{
 it('同一时刻首次打开管理页和侧栏不会创建两份默认方案',async()=>{
   const stores=await Promise.all([read(),read()])
   expect(stores[0].data.active).toEqual(stores[1].data.active)
 })
 it('导入备份检查跨组、重复及无效的选择',()=>{
  const data=parseData({profile:{教育经历:[{id:'1',fields:{学校:'测试学校'}}],项目经历:[{id:'2',fields:{项目名称:'测试项目'}}]},plans:[{id:'p',name:'一',order:{教育经历:['2','1','1']}},{id:'p',name:'二'}]})
  expect(data.plans[0].order.教育经历).toEqual(['1'])
  expect(data.plans[1].id).not.toBe('p')
  expect(()=>parseData({profile:{联系方式:[null]}})).toThrow()
  expect(()=>parseData({profile:{联系方式:[{手机号:{}}]}})).toThrow()
  expect(()=>parseRules([{group:'abc'}])).toThrow()
 })
 it('过期项转人工确认，不放开禁止填写项',()=>{
   const data=emptyBundle()
   data.expiry={'基本信息.姓名':'2000-01-01','联系方式.手机号':'2000-01-01'}
   data.policy={'联系方式.手机号':'never'}
   const {policy}=activeData(data,data.active)
   expect(policy['基本信息.姓名']).toBe('ask')
   expect(policy['联系方式.手机号']).toBe('never')
 })
 it('方案自我评价在原处修改，不创建无问题的回答',async()=>{
   const s=await read()
   await remember('常用回答','回答','intro','方案专用回答',s.data.active)
   const v=(await read()).data
   expect(v.plans[0].intro).toBe('方案专用回答')
   expect(v.profile.常用回答).toBeUndefined()
 })
 it('绑定单一字段后只更新指定记录',async()=>{
   const s=await update(v=>{v.data=parseData({教育经历:[{学校:'明川大学'},{学校:'云帆大学'}]})})
   await remember('教育经历','专业',s.data.profile.教育经历[1].id,'通信工程')
   const entries=(await read()).data.profile.教育经历
   expect(entries[0].fields.专业).toBeUndefined()
   expect(entries[1].fields.专业).toBe('通信工程')
 })
 it('分开的年份和月份只修改用户勾选的部分',async()=>{
   await remember('教育经历','入学时间',undefined,'2022')
   const e=(await read()).data.profile.教育经历[0]
   await remember('教育经历','入学时间',e.id,'9',undefined,'入学月份')
   expect((await read()).data.profile.教育经历[0].fields.入学时间).toBe('2022-09')
   await remember('教育经历','入学时间',e.id,'2023',undefined,'入学年份')
   expect((await read()).data.profile.教育经历[0].fields.入学时间).toBe('2023-09')
   await expect(remember('教育经历','毕业时间',e.id,'6',undefined,'毕业月份')).rejects.toThrow()
   expect((await read()).data.profile.教育经历[0].fields.毕业时间).toBeUndefined()
 })
 it('同网站规则可更新但不同网站隔离',async()=>{
   const r={id:'a',label:'主修学科',group:'教育经历',field:'专业',site:'jobs.example.com'}
   await saveRule(r)
   await saveRule({...r,id:'b',field:'学院'})
   await saveRule({...r,id:'c',site:'other.example.com'})
   expect((await read()).rules.map(x=>x.field)).toEqual(['专业','学院'])
 })
 it('并发更新不同字段时合并，冲突时阻止覆盖',()=>{
   const base=parseData({基本信息:{姓名:'顾小样',年龄:'20'}})
   const a=structuredClone(base),b=structuredClone(base)
   a.profile.基本信息[0].fields.年龄='21';b.profile.基本信息[0].fields.姓名='顾小新'
   expect(mergeBundle(base,a,b).profile.基本信息[0].fields).toEqual({年龄:'21',姓名:'顾小新'})
   b.profile.基本信息[0].fields.年龄='22'
   expect(()=>mergeBundle(base,a,b)).toThrow()
 })
 it('同一分钟手动补录不同网址或不同岗位时，保留已有投递，过滤重复记录',async()=>{
   const row={company:'',position:'',time:'2026-01-01T05:45:00.000Z',url:'https://one.example/jobs'}
   const other={...row,url:'https://two.example/jobs'}
   expect(await insertHistory(row,'manual')).toBe(true)
   expect(await insertHistory(other,'manual')).toBe(true)
   expect(await insertHistory(other,'manual')).toBe(false)
   expect(await insertHistory({...other,position:'测试实习生'},'manual')).toBe(true)
   const list=await db.history.orderBy('time').toArray()
   expect(list[0]).toEqual(row)
   expect(list.map(x=>[x.url,x.position])).toEqual([[row.url,''],[other.url,''],[other.url,'测试实习生']])
   expect(list.every(x=>new Date(x.time).getUTCMinutes()===45)).toBe(true)
 })
 it('同时收到成功提示，只记录一次；数据库只有四个字段',async()=>{
   const job={company:'测试公司',position:'测试岗位',time:'2026-12-01T03:04:05.000Z',url:'https://example.com/jobs/'}
   await Promise.all([insertHistory(job),insertHistory({...job,time:'2026-12-01T03:04:06.000Z'})])
   expect(await db.history.toArray()).toEqual([job])
 })
})
