import {beforeEach,describe,expect,it} from 'vitest'
import {fill,stop} from '../src/engine'
import {controlsFor} from '../src/engine/layout'
import {read} from '../src/engine/write'
import type {EngineInput} from '../src/model'

const data:EngineInput={mode:'smart',autoAdd:true,rules:[],policy:{},profile:{
  教育经历:[{id:'school',fields:{学校:'明川大学',入学时间:'2023-09',毕业时间:'2027',学历:'本科'}},
    {id:'other',fields:{学校:'明城大学',学历:'硕士'}}],
  实习经历:[{id:'a',fields:{公司名称:'甲公司',岗位:'设计',结束时间:'2025-10'}},{id:'b',fields:{公司名称:'乙公司',岗位:'制作',结束时间:'2026-08'}}]
}}
const selects=()=>'<div class="sd-Select-container-x"><input readonly placeholder="年"></div><div class="sd-Select-container-x"><input readonly placeholder="月"></div>'

function dates(){
  document.body.innerHTML='<div data-nav-id="block-educationInfo"><div class="apply-fields-x"><div class="apply-field-x"><div class="title-x"><span>就读时间</span></div><div class="month-range-select">'+selects()+'-'+selects()+'</div></div></div></div>'
  const inputs=Array.from(document.querySelectorAll('input'))
  function show(el:HTMLInputElement,value:string){
    el.parentElement?.querySelector('span')?.remove()
    el.placeholder=''
    const text=document.createElement('span')
    text.className='sd-Input-display-value-x'
    text.textContent=value
    el.before(text)
  }
  for(const [i,el] of inputs.entries())el.onclick=()=>{
    const option=document.createElement('div')
    option.dataset.key='sugar.select.label'
    option.textContent=['2023','9','2027','6'][i]
    option.onclick=()=>{
      show(el,option.textContent!)
      if(!(i%2)&&!inputs[i+1].previousElementSibling)show(inputs[i+1],'1')
      option.remove()
    }
    document.body.append(option)
  }
  return {inputs,show}
}
beforeEach(()=>{stop();document.body.innerHTML=''})
describe('Moka 经历与日期',()=>{
  it('纠正控件联动产生的默认一月，缺月份的日期交给本人，复填仍然对应原年月',async()=>{
    dates()
    const result=await fill(data)
    expect(result.map(r=>r.label)).toEqual(['入学年份','入学月份','毕业年份','毕业月份'])
    expect(result.map(r=>r.status)).toEqual(['filled','filled','review','missing'])
    expect(controlsFor(document).map(read)).toEqual(['2023','9','',''])
    expect((await fill(data)).map(r=>r.status)).toEqual(['same','same','review','missing'])
  })
  it('网站原有一月不视为本次联动，智能对比保留手填值',async()=>{
    const {inputs,show}=dates()
    show(inputs[1],'1')
    const result=await fill(data)
    expect(result[1].status).toBe('conflict')
    expect(controlsFor(document).map(read)).toEqual(['2023','1','',''])
  })
  it('概览的最近公司、最高学历不打乱经历顺序，同侧重复行按容器而非列数配对',async()=>{
    document.body.innerHTML='<div data-nav-id="block-basicInfo"><input placeholder="最近公司"><input placeholder="最高学历"></div>'+
      '<div data-nav-id="block-experienceInfo"><input placeholder="公司名称" value="已有全职公司"><input placeholder="职位名称"></div>'+
      '<div data-nav-id="block-practiceInfo"><div class="apply-fields-x"><input placeholder="公司名称"></div>'+
      '<div class="apply-fields-x"><input placeholder="公司名称"><input placeholder="职位名称"></div></div>'
    await fill(data)
    const values=()=>Array.from(document.querySelectorAll('input'),i=>i.value)
    expect(values()).toEqual(['乙公司','硕士','已有全职公司','','甲公司','乙公司','制作'])
    await fill(data)
    expect(values()).toEqual(['乙公司','硕士','已有全职公司','','甲公司','乙公司','制作'])
  })
  it('只有工作经历的表单仍支持实习，禁止填写的公司不通过概览泄露',async()=>{
    document.body.innerHTML='<input placeholder="最近公司"><section><h2>工作经历</h2><input placeholder="公司名称"><input placeholder="职位名称"></section>'
    const r=await fill({...data,policy:{'实习经历.公司名称':'never'}})
    expect(r.map(v=>v.status)).toEqual(['blocked','blocked','filled'])
    expect(JSON.stringify(r)).not.toContain('公司名称":"乙公司')
    expect(Array.from(document.querySelectorAll('input'),i=>i.value)).toEqual(['','','设计'])
  })
})
