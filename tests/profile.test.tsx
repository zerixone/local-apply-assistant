import React, {act} from 'react'
import {createRoot, type Root} from 'react-dom/client'
import {afterEach, beforeEach, expect, it, vi} from 'vitest'
import {emptyBundle, type Bundle} from '../src/model'
import {ProfilePage, ResumePage, type ProfileProps} from '../src/profile'
import {labelOf} from '../src/profile/helpers'
import {activeData,parseData} from '../src/logic'

let data: Bundle, root: Root
let Page = ProfilePage

function render() {
  const props: ProfileProps = {
    data, onChange: next => {data=next; render()}, onImport:vi.fn(), onJSON:vi.fn(), onExport:vi.fn(),
    goProfile:vi.fn(), addFile:vi.fn(), removeFile:vi.fn(), previewFile:vi.fn(), notify:vi.fn(),
  }
  root.render(React.createElement(Page, props))
}

function click(key: string) {
  const button = Array.from(document.querySelectorAll('button')).find(b =>
    b.textContent?.trim()===key || b.title===key || b.getAttribute('aria-label')===key)
  if (!button) throw Error('Button missing: '+key)
  act(() => button.click())
}

function fill(key:string, text:string) {
  const target = [...document.querySelectorAll('label')].find(label => label.textContent?.trim()===key)?.control
    || document.querySelector(key)
  if (!target) throw Error('Field missing: '+key)
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(target),'value')!.set!.call(target,text)
    target.dispatchEvent(new Event(target.tagName==='SELECT'?'change':'input',{bubbles:true}))
  })
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
  vi.stubGlobal('React',React)
  vi.stubGlobal('scrollTo',vi.fn())
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement){ this.open=true }, close(this: HTMLDialogElement){ this.open=false },
  })
  Page=ProfilePage
  data=emptyBundle()
  document.body.innerHTML='<div id="root"></div>'
  root=createRoot(document.getElementById('root')!)
  act(render)
})
afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

it('edits shared entries, tasks and common answers, then selects them per plan', () => {
  fill('姓名','测试')
  click('保存修改')
  expect(data.profile.基本信息[0].fields.姓名).toBe('测试')
  click('教育经历')
  fill('学校','测试大学')
  fill('专业','自动化')
  click('保存修改')
  click('实习经历')
  fill('公司名称','测试科技')
  click('添加任务')
  fill('[aria-label="任务标题 1"]','电路设计')
  click('保存修改')
  expect(data.profile.实习经历[0].tasks?.[0].title).toBe('电路设计')
  click('更多')
  click('常用回答')
  fill('问题','自我评价')
  fill('回答','严谨')
  click('保存修改')
  expect(data.profile.常用回答[0].fields.回答).toBe('严谨')
  Page=ResumePage
  act(render)
  expect(document.body.textContent).toContain('电路设计')
  click('新建方案')
  fill('方案名称','通信岗')
  const workBox = [...document.querySelectorAll<HTMLLabelElement>('dialog label')].find(t=>t.textContent?.includes('测试科技'))!
  act(()=>workBox.click())
  click('创建方案')
  expect(data.plans[1].name).toBe('通信岗')
  expect(activeData(data,data.plans[1].id).profile.实习经历).toEqual([])
  expect(activeData(data,data.active).profile.实习经历).toHaveLength(1)
})

it('validates custom field types and field permission metadata across JSON round-trip', () => {
  click('身份证号填写权限与有效期')
  fill('dialog select','never')
  click('确认')
  click('保存修改')
  expect(data.policy['基本信息.身份证号']).toBe('never')
  click('更多')
  click('新增模块')
  fill('模块名称','作品资料')
  click('确认')
  click('添加第一个字段')
  fill('字段名称','个人作品页')
  fill('dialog select','url')
  click('确认')
  fill('个人作品页','https://example.com')
  click('保存修改')
  const loaded = parseData(JSON.parse(JSON.stringify(data)))
  expect(loaded.fieldTypes?.['作品资料.个人作品页']).toBe('url')
  expect(loaded.profile.作品资料[0].fields.个人作品页).toBe('https://example.com')
  expect(loaded.policy['基本信息.身份证号']).toBe('never')
})

it('cancels draft edits and keeps the saved profile unchanged', () => {
  click('实习安排')
  fill('每周实习天数','5')
  click('保存修改')
  fill('每周实习天数','3')
  click('取消')
  expect(data.profile.实习安排[0].fields.每周实习天数).toBe('5')
  expect(document.querySelector('[data-dirty=true]')).toBeNull()
})

it('竞赛标题随输入变化，收起和预览时保留比赛及奖项，存储仍为独立字段',()=>{
  click('更多')
  click('竞赛与获奖')
  const title=()=>document.querySelector('.p-expand')?.textContent
  fill('奖项名称','技能赛冠军')
  expect(title()).toBe('1. 技能赛冠军')
  fill('比赛名称','机器人挑战赛')
  fill('奖项等级','冠军')
  expect(title()).toBe('1. 机器人挑战赛 · 技能赛冠军')
  click('1. 机器人挑战赛 · 技能赛冠军')
  expect(title()).toBe('1. 机器人挑战赛 · 技能赛冠军')
  click('保存修改')
  expect(data.profile.竞赛与获奖[0].fields).toEqual({比赛名称:'机器人挑战赛',奖项名称:'技能赛冠军',奖项等级:'冠军'})
  Page=ResumePage
  act(render)
  expect(document.querySelector('.p-detail')?.textContent).toBe('机器人挑战赛 · 技能赛冠军')
  click('新建方案')
  expect(document.querySelector('.p-choices')?.textContent).toContain('机器人挑战赛 · 技能赛冠军')
})

it('单独的奖项、空白和包含比赛全名的奖项没有多余分隔符或重复标题',()=>{
  const title=(fields:Record<string,string>)=>labelOf({id:'award',fields},'竞赛与获奖')
  expect(title({比赛名称:'  ',奖项名称:' 优秀学生奖 '})).toBe('优秀学生奖')
  expect(title({比赛名称:'电子设计赛',奖项名称:'电子设计赛一等奖'})).toBe('电子设计赛一等奖')
  expect(title({比赛名称:'电子设计赛',奖项等级:'二等奖'})).toBe('电子设计赛 · 二等奖')
  expect(title({比赛名称:'电子设计赛'})).toBe('电子设计赛')
  expect(title({比赛名称:'',奖项名称:''})).toBe('未命名')
})
