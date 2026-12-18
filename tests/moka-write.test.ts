import {beforeEach,describe,expect,it} from 'vitest'
import {scan,type Control} from '../src/engine/dom'
import {clearHistory,equivalent,format,read,undoChanges,write} from '../src/engine/write'

beforeEach(()=>{
  clearHistory()
  document.body.innerHTML=''
})

function control(html:string,label:string):Control {
  document.body.innerHTML=html
  const fields=scan(document)
  expect(fields).toHaveLength(1)
  return {...fields[0],label}
}
function sugar(label:string,editable=false) {
  const c=control('<div class="sd-Input-container-test sd-Select-container-test"><input placeholder="请选择" '+(editable?'':'readonly')+'></div>',label)
  const input=c.el as HTMLInputElement
  const parent=input.parentElement!
  function show(text:string){
    parent.querySelector('.sd-Input-display-value-test')?.remove()
    input.placeholder=''
    input.value=''
    const span=document.createElement('span')
    span.className='sd-Input-display-value-test'
    span.textContent=text
    input.before(span)
  }
  return {c,input,parent,show}
}

describe('Moka 下拉与建议项',()=>{
  it('拆分开始/结束年月，保留年精度，拒绝无效月份',()=>{
    const c=control('<input readonly placeholder="月">','开始月份')
    expect(format(c,'2025.07','开始时间')).toBe('7')
    expect(format(c,'2025 年 8 月','开始时间')).toBe('8')
    expect(format(c,'2025','开始时间')).toBe('')
    expect(format(c,'2025-13','开始时间')).toBe('')
    expect(format(c,'至今','结束时间')).toBe('')
    const y=control('<select><option>年</option></select>','毕业年份')
    expect(read(y)).toBe('')
    expect(format(y,'2027','毕业时间')).toBe('2027')
    expect(format(y,'至今','结束时间')).toBe('')
  })
  it('在唯一新弹出的年/月菜单点击标准选项，读回已选标签，撤销时使用控件自己的清空按钮',async()=>{
    const {c,input,parent,show}=sugar('开始月份')
    const unrelated=document.createElement('span')
    unrelated.setAttribute('role','option')
    unrelated.textContent='7'
    let unrelatedClicks=0
    unrelated.onclick=()=>{unrelatedClicks++}
    document.body.append(unrelated)
    input.onclick=()=>{
      const menu=document.createElement('div')
      menu.innerHTML='<div class="sd-Menu-disabled-test"><span data-key="sugar.select.label">7</span></div>'+
        '<div class="sd-Menu-content-item-test"><span data-key="sugar.select.label">07月</span></div>'
      menu.lastElementChild!.addEventListener('click',()=>{show('07月');menu.remove()})
      document.body.append(menu)
    }
    input.onmouseover=()=>{
      const clear=document.createElement('span')
      clear.className='sd-Input-clear-test'
      clear.onclick=()=>{parent.querySelector('.sd-Input-display-value-test')?.remove();clear.remove()}
      parent.append(clear)
    }
    expect((await write(c,'7')).ok).toBe(true)
    expect(input.value).toBe('')
    expect(read(c)).toBe('07月')
    expect(equivalent(c,read(c),'7')).toBe(true)
    expect(unrelatedClicks).toBe(0)
    await undoChanges()
    expect(read(c)).toBe('')
  })
  it('等待延迟返回的学校候选项，选择完整校名，不点击近似项和手动添加链接',async()=>{
    const {c,input,show}=sugar('学校名称',true)
    const clicks:string[]=[]
    input.oninput=()=>{
      const query=input.value
      if(!query)return
      setTimeout(()=>{
        const menu=document.createElement('div')
        menu.className='sd-Select-menu-test'
        for(const title of ['明川大学海滨校区','明川大学']){
          const row=document.createElement('div')
          row.className='sd-Select-common-item-test'
          row.innerHTML='<div><div class="sd-Menu-content-item-test"><div>'+title+'</div><div class="sd-Menu-sub-title-test">Campus</div></div></div>'
          row.firstElementChild!.addEventListener('click',()=>{clicks.push(title);show(title);menu.remove()})
          menu.append(row)
        }
        const add=document.createElement('button')
        add.textContent='添加学校全称'
        add.onclick=()=>{clicks.push('添加')}
        menu.append(add)
        document.body.append(menu)
      },550)
    }
    expect((await write(c,'明川大学')).ok).toBe(true)
    expect(clicks).toEqual(['明川大学'])
    expect(read(c)).toBe('明川大学')
    show('手工录入')
    await undoChanges()
    expect(read(c)).toBe('手工录入')
  })
  it('检索文本与已提交的专业值不同，查询菜单消失也不能认定选中',async()=>{
    const {c,input}=sugar('专业名称',true)
    input.oninput=()=>{
      if(!input.value)return
      const item=document.createElement('span')
      item.dataset.key='sugar.select.label'
      item.textContent=input.value
      item.onclick=()=>item.remove()
      document.body.append(item)
    }
    expect((await write(c,'通信工程')).ok).toBe(false)
    expect(read(c)).toBe('')
  })
  it('兼容通过 mousedown 选择的旧版下拉，恢复被覆盖的历史选项',async()=>{
    const c=control('<div class="Select"><div class="Select-control"><span class="Select-value-label">大专</span></div></div>','最高学历')
    c.el.onmousedown=()=>{
      const menu=document.createElement('div')
      for(const text of ['大学本科','大专']){
        const option=document.createElement('div')
        option.className='Select-option'
        option.textContent=text
        option.onmousedown=()=>{c.el.querySelector('span')!.textContent=text;menu.remove()}
        menu.append(option)
      }
      c.el.after(menu)
    }
    expect((await write(c,'本科')).ok).toBe(true)
    expect(read(c)).toBe('大学本科')
    await undoChanges()
    expect(read(c)).toBe('大专')
  })
  it('不使用内部数值序号猜测月份',async()=>{
    const c=control('<select><option value="">月</option><option value="7">8月</option></select>','结束月份')
    expect((await write(c,'7')).ok).toBe(false)
    expect(read(c)).toBe('')
  })
  it('通知依赖 focusout 的姓名验证逻辑重新校验',async()=>{
    const c=control('<input placeholder="姓名" autocomplete="new_password" aria-invalid="true">','姓名')
    c.el.addEventListener('focusout',()=>setTimeout(()=>c.el.removeAttribute('aria-invalid'),15))
    expect((await write(c,'顾小样')).ok).toBe(true)
    expect(read(c)).toBe('顾小样')
  })
})
