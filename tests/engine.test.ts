// @vitest-environment jsdom
import {describe, it, expect, beforeEach} from 'vitest'
import {fill, setField, setTarget, undo, nextPage, stop, pause} from '../src/engine'
import {type EngineInput} from '../src/model'
import {scan} from '../src/engine/dom'

const data:EngineInput={
  profile:{
    基本信息:[{id:'A',fields:{姓名:'苏小例',性别:'女',身份证号:'123456',出生日期:'2003-01',现居城市:'北京'}}],
    联系方式:[{id:'C',fields:{手机号:'00000000000',邮箱:'sample@example.org'}}],
    教育经历:[{id:'E',fields:{学校:'明川大学',专业:'电子信息',学历:'本科',入学时间:'2021-09',毕业时间:'2025-06'}}],
    实习经历:[{id:'I',fields:{公司名称:'云城科技',岗位:'工程师',开始时间:'2024-02',结束时间:'2024-03'},tasks:[{title:'板卡测试',detail:'测试信号'}]},
      {id:'I2',fields:{公司名称:'明城科技',岗位:'研发助理',开始时间:'2024-06',结束时间:'2024-08',工作内容:'程序调试'}}],
    项目经历:[{id:'P',fields:{项目名称:'黑白棋',项目描述:'实验课程'},tags:['校园经历']}],
    求职意向:[{id:'H',fields:{意向城市:'北京、上海',是否接受调剂:'是'}}],
    实习安排:[{id:'T',fields:{每周实习天数:'5 天',可实习时长:'6个月'}}],
    常用回答:[{id:'Q',fields:{问题:'自我评价',回答:'善于团队协作'}}],
  },rules:[],mode:'smart',autoAdd:true,policy:{}
}
const values=()=>Array.from(document.querySelectorAll<HTMLInputElement>('input,textarea,select')).map(el=>el.value)
beforeEach(()=>{stop();document.body.innerHTML=''})
describe('本地填写',()=>{
  it('识别多种类型和命名线索，不改变未显示的表单',async()=>{
    document.body.innerHTML='<label for="m">* 中文姓名：</label><input id=m><input type=email name=email><input aria-label="联系电话"><input placeholder="现居城市"><input hidden name=name><section hidden><input id=phone></section><input type=password>'
    const result=await fill(data)
    expect(result.map(s=>s.status)).toEqual(['filled','filled','filled','filled'])
    expect(values()).toEqual(['苏小例','sample@example.org','00000000000','北京','','',''])
  })
  it('多行、下拉、单选、多选、带单位数字输入及事件',async()=>{
    document.body.innerHTML='<label>学历<select><option value="">请选择</option><option value="B">本科</option></select></label><fieldset><legend>性别</legend><label><input name=g type=radio value=1>男</label><label><input name=g type=radio value=2>女</label></fieldset><fieldset><legend>意向城市</legend><label><input name=city type=checkbox>北京</label><label><input name=city type=checkbox>上海</label><label><input name=city type=checkbox>杭州</label></fieldset><label>自我评价<textarea></textarea></label><label>每周实习天数<input type=number></label>'
    let changes=0
    document.body.onchange=()=>{changes++}
    const r=await fill(data)
    expect(r.map(s=>[s.label,s.status])).toEqual(['学历','性别','意向城市','自我评价','每周实习天数'].map(l=>[l,'filled']))
    expect(document.querySelector('select')!.value).toBe('B')
    expect(document.querySelectorAll('input:checked')).toHaveLength(3)
    expect(document.querySelector('input[type=radio]:checked')?.getAttribute('value')).toBe('2')
    expect(document.querySelector('textarea')!.value).toBe('善于团队协作')
    expect(values().at(-1)).toBe('5')
    expect(changes).toBeGreaterThanOrEqual(6)
    undo()
    expect(document.querySelectorAll('input:checked')).toHaveLength(0)
    expect(document.querySelector('select')!.value).toBe('')
  })
  it('智能对比，保留内容，用户指定覆盖，撤销时保护手改', async()=>{
    document.body.innerHTML='<input name=name value="小明"><input name=email value="sample@example.org">'
    const r=await fill(data)
    expect(r.map(s=>s.status)).toEqual(['conflict','same'])
    expect(await setField(r[0].id,'苏小例')).toBe(true)
    expect(values()[0]).toBe('苏小例')
    undo()
    expect(values()[0]).toBe('小明')
    expect((await fill({...data,mode:'empty'}))[0].status).toBe('skipped')
    await fill({...data,mode:'overwrite'})
    expect(values()[0]).toBe('苏小例')
    document.querySelector('input')!.value='手改'
    undo()
    expect(values()[0]).toBe('手改')
  })
  it('口令、条款、验证码、本人确认、禁止字段不被写入或泄漏',async()=>{
    document.body.innerHTML='<form><input type=password><input name=email></form><label><input type=checkbox>我同意隐私协议</label><label>验证码<input></label><label>身份证号<input></label><input name=phone>'
    const r=await fill({...data,policy:{'联系方式.手机号':'never'}})
    expect(r.map(s=>s.status)).toEqual(['blocked','blocked','blocked','review','blocked'])
    expect(JSON.stringify(r)).not.toContain('00000000000')
    expect(await setField(r[1].id,'yes')).toBe(false)
    expect(await setTarget(document.querySelector('input[name=phone]')!,'00000000000')).toBe(false)
    expect(values().at(-2)).toBe('')
    expect(await setField(r[3].id,'123456')).toBe(true)
  })
  it('按教育经历上下文识别时间，不伪造出生日期',async()=>{
    document.body.innerHTML='<label>出生日期<input type=date></label><section><h2>教育背景</h2><input placeholder="开始时间" type=month><input placeholder="毕业年份"><input placeholder="毕业月份"></section>'
    const r=await fill(data)
    expect(values()).toEqual(['','2021-09','2025','6'])
    expect(r[0].status).toBe('failed')
  })
  it('添加多段实习，保留预填经历的顺序和对应任务，重复运行不重复添加',async()=>{
    const row='<div><label>公司名称<input></label><input placeholder="职位"><input placeholder="开始时间"><label>工作内容<textarea></textarea></label></div>'
    document.body.innerHTML='<section><h2>实习经历</h2>'+row+'<button type=button>+ 添加实习经历</button></section>'
    document.querySelector('input')!.value='明城科技'
    const add=document.querySelector('button')!
    let count=0
    add.onclick=()=>{count++;add.insertAdjacentHTML('beforebegin',row)}
    await fill(data)
    expect(values()).toEqual(['明城科技','研发助理','2024-06','程序调试','云城科技','工程师','2024-02','板卡测试：测试信号'])
    await fill(data)
    expect(count).toBe(1)
  })
  it('人工规则匹配优先，单模块写入和标签共用',async()=>{
    document.body.innerHTML='<input placeholder="校方单位"><input placeholder="姓名"><section><h2>校园经历</h2><input placeholder="活动名称"><input placeholder="活动描述"></section>'
    const rules=[{id:'x',group:'教育经历',field:'学校',site:'*',label:'校方单位'}]
    await fill({...data,scope:'教育经历',rules})
    expect(values()).toEqual(['明川大学','','',''])
    await fill({...data,scope:'校园经历'})
    expect(values()).toEqual(['明川大学','','黑白棋','实验课程'])
  })
  it('只有明确的非提交按钮才允许翻页',async()=>{
    document.body.innerHTML='<form><input name=name><button>下一步</button></form>'
    let clicks=0
    document.querySelector('button')!.onclick=e=>{e.preventDefault();clicks++}
    await fill(data)
    expect(await nextPage()).not.toBe('')
    expect(clicks).toBe(0)
    document.querySelector('button')!.type='button'
    expect(await nextPage()).toBe('')
    expect(clicks).toBe(1)
    document.querySelector('button')!.textContent='保存并下一步'
    expect(await nextPage()).not.toBe('')
    expect(clicks).toBe(1)
  })
  it('停止和暂停后不继续改动',async()=>{
    document.body.innerHTML=Array(18).fill('<input name=name>').join('')
    let count=0
    await fill(data,d=>{count=d;if(d===2){pause(true);setTimeout(stop,20)}})
    expect(count).toBe(2)
  })
})
describe('控件和隐私边界',()=>{
  it('学校搜索选择器只匹配完整选项', async()=>{
    document.body.innerHTML='<label>学校<input role=combobox aria-controls="options"></label><div id=options hidden role=listbox><div role=option>明川大学海滨学院</div><div role=option>明川大学</div></div>'
    const lookup=document.querySelector('input')!
    const list=document.querySelector<HTMLElement>('#options')!
    lookup.onclick=()=>{list.hidden=false}
    for(const option of list.querySelectorAll<HTMLElement>('[role=option]'))option.onclick=()=>{
      lookup.value=option.textContent!
      list.hidden=true
    }
    const result=await fill(data)
    expect(lookup.value).toBe('明川大学')
    expect(result[0].status).toBe('filled')
  })
  it('紧急联系人一栏不能误用本人姓名电话',async()=>{
    document.body.innerHTML='<section><h2>紧急联系人信息</h2><label>姓名<input></label><label>联系电话<input></label></section>'
    const r=await fill(data)
    expect(r.map(x=>x.status)).toEqual(['missing','missing'])
    expect(values()).toEqual(['',''])
  })
  it('支持动态显示、开放 Shadow DOM、富文本',async()=>{
    document.body.innerHTML='<input type=email><main></main><div contenteditable=true aria-label=自我评价></div>'
    document.querySelector('input')!.oninput=()=>{document.body.insertAdjacentHTML('beforeend','<input type=tel>')}
    const shadow=document.querySelector('main')!.attachShadow({mode:'open'})
    shadow.innerHTML='<label>专业<input></label>'
    await fill(data)
    expect(values()).toEqual(['sample@example.org','00000000000'])
    expect(shadow.querySelector('input')!.value).toBe('电子信息')
    expect(document.querySelector('div')!.textContent).toBe('善于团队协作')
  })
  it('不填写未匹配项、过期项、未授权的敏感信息和疑似错配的字段',async()=>{
    document.body.innerHTML='<input placeholder=意向单位><input placeholder=紧急联系人电话><input placeholder=手机号><input placeholder=邮箱地址2><input placeholder=专业说明 name=major>'
    const r=await fill({...data,policy:{'联系方式.手机号':'ask'}})
    expect(values()).toEqual(['','','','sample@example.org',''])
    expect(r.find(v=>v.field==='手机号')?.status).toBe('review')
  })
  it('禁止通过规则和右键绕过验证码与同意项',async()=>{
    document.body.innerHTML='<label>短信码<input name=otp></label><label><input type=checkbox>确认提交</label>'
    const r=await fill({...data,rules:[{id:'x',label:'短信码',group:'联系方式',field:'手机号',site:'*'}]})
    expect(r.map(s=>s.status)).toEqual(['blocked','blocked'])
    expect(await setTarget(document.querySelector('input')!,'555')).toBe(false)
  })
  it('不会使用含歧义或隐含提交行为的翻页按钮',async()=>{
    document.body.innerHTML='<input name=name><button type=button>下一步</button><button type=button>下一页</button>'
    const r=await fill(data)
    expect(r[0].status).toBe('filled')
    expect(await nextPage()).not.toBe('')
    document.querySelectorAll('button')[1].textContent='提交申请'
    expect(await nextPage()).not.toBe('')
  })
})
