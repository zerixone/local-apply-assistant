import { type Control, CHOICE, active, choiceText, clean, comboWrapper, isCombo, lookup, shownText } from './dom'

export const sleep=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms))
type AbortCheck=()=>boolean
type Restore=(cancel:AbortCheck)=>void|Promise<unknown>
type Choice=HTMLOptionElement|HTMLElement
type Result={ok:boolean;reason?:string}
const failed=(reason:string):Result=>({ok:false,reason})
const ok={ok:true}
const multi=(s:string)=>s.split(/[,，;；、|\n]/g).map(clean).filter(Boolean)
const emptyOption=/^(?:请(?:输入|选择|搜索).*|未选择|点击选择|[-—]*选择|年|月|年份|月份|yyyy|mm|select|choose|please select|--+)$/i
// Moka's Sugar Select displays a committed choice beside the input. Its value is only the search query.
const selectedText='.ant-select-selection-item,.el-select__selected-item:not(.is-transparent),.arco-select-view-value,.ivu-select-selected-value,.Select-value-label,[class*="sd-Input-display-value-"],[class*="sd-Select-tag-"]'
const optionSelector=[
  '[role=option]','.ant-select-item-option','.el-select-dropdown__item','.arco-select-option','.ivu-select-item','.el-cascader-node',
  '.Select-option','[data-key="sugar.select.label"]','[class*="sd-Select-menu-item-"]','[class*="sd-Select-common-item-"]',
  '[class*="sd-Select-common-item-"] [class*="sd-Menu-content-item-"]',
].join(',')
const unsafeClick=[
  'a','[type=submit]','button:not([type=button])','[formaction]','[formmethod]','[onclick*="submit" i]',
  '.is-disabled','.ant-select-item-option-disabled','.Select-option-create','[class*="sd-Menu-disabled-"]',
  '[class*="sd-Select-disabled-"]','[class*="sd-Select-containerDisabled-"]','[aria-label^="全选选项"]',
].join(',')
function checked(el:HTMLElement){return (el as HTMLInputElement).checked || el.getAttribute('aria-checked')==='true'}
function meaningful(s:string){return emptyOption.test(s)?'':s}

export function read({el,nodes}:Control):string {
  if(el.matches(CHOICE))return nodes.filter(checked).map(choiceText).join('、')
  if(el.tagName==='SELECT')return Array.from((el as HTMLSelectElement).selectedOptions).filter(o=>o.value!=='').map(o=>meaningful(clean(o.text))).filter(Boolean).join('、')
  if(isCombo(el)) {
    const parent=el.closest(comboWrapper)
    const labels=Array.from((parent||el).querySelectorAll(selectedText))
      .filter(n=>!n.querySelector(selectedText)).map(n=>meaningful(shownText(n))).filter(Boolean)
    if(labels.length)return labels.join('、')
    return meaningful(clean(el.matches('input')?(el as HTMLInputElement).value:shownText(el)))
  }
  if(el.matches('input,textarea'))return (el as HTMLInputElement).value
  return (el.innerText || el.textContent || '')
}

function setter(el:HTMLElement,prop:'value'|'checked',value:string|boolean) {
  // Skip React's per-instance value tracker. Native setters also work for same-origin frames.
  const set=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),prop)?.set
  if(!set)throw Error('unsupported')
  set.call(el,value)
}
function emit(el:HTMLElement,type:string) {
  const w=el.ownerDocument.defaultView!
  el.dispatchEvent(new w.Event(type,{bubbles:true,composed:true}))
}
function announce(el:HTMLElement) {emit(el,'input');emit(el,'change')}
function mouse(el:HTMLElement,type:string) {
  const w=el.ownerDocument.defaultView!
  el.dispatchEvent(new w.MouseEvent(type,{bubbles:true,cancelable:true}))
}
function press(el:HTMLElement) {
  mouse(el,'mousedown')
  if(active(el))mouse(el,'mouseup')
  if(active(el))mouse(el,'click')
}
async function clearCombo(el:HTMLElement,cancel:AbortCheck) {
  const container=el.closest<HTMLElement>(comboWrapper)||el
  // Sugar renders the clear affordance only while hovering over the control.
  if(container.matches('[class*="sd-Select-container-"]')){
    mouse(el,'mouseover')
    await sleep(35)
  }
  if(!cancel()&&active(el)){
    const clear=container.querySelector<HTMLElement>(
      '.ant-select-clear,.el-select__clear,.arco-select-view-clear-btn,.ivu-select-clear,.Select-clear-zone,[class*="sd-Input-clear-"],[aria-label="清空"],[aria-label="清除"]')
    if(clear&&active(clear)&&!clear.closest(unsafeClick))press(clear)
    else if(el.matches('input:not([readonly])')&&!container.querySelector(selectedText)){setter(el,'value','');announce(el)}
  }
  if(container.matches('[class*="sd-Select-container-"]'))mouse(el,'mouseout')
}
function restoreSnapshot(c:Control,prior:string):Restore {
  const {el,nodes}=c
  if(el.matches(CHOICE)){
    const prev=nodes.map(checked)
    return ()=>{
      for(const [i,node] of nodes.entries()) {
        if(!active(node)||checked(node)===prev[i])continue
        if(node.tagName==='INPUT') {setter(node,'checked',prev[i]);announce(node)}
      }
    }
  }
  if(el.tagName==='SELECT'){
    const select=el as HTMLSelectElement
    const old=Array.from(select.selectedOptions).map(o=>o.value)
    return ()=>{
      if(!active(el))return
      for(const o of select.options)o.selected=old.includes(o.value)
      if(!old.length)select.selectedIndex=-1
      announce(el)
    }
  }
  if(isCombo(el))return cancel=>{
    if(!active(el))return
    if(prior)return chooseCombo(c,prior,cancel)
    // Never fake a selection by replacing framework-owned text nodes.
    return clearCombo(el,cancel)
  }
  if(el.matches('input,textarea')) {
    const old=(el as HTMLInputElement).value
    return ()=>{if(active(el)) {setter(el,'value',old);announce(el)}}
  }
  const old=Array.from(el.childNodes)
  return ()=>{if(active(el)){el.replaceChildren(...old);announce(el)}}
}
let history:Restore[]=[]
export function clearHistory(){history=[]}
export async function undoChanges() {
  const current=history
  const cancelled=()=>current!==history
  for(const restore of current.splice(0).reverse()) {
    if(cancelled())break
    try{
      // Plain HTML controls still restore synchronously.
      const pending=restore(cancelled)
      if(pending)await pending
    }catch{/* An SPA can replace a section while restoring. */}
  }
}

const normalizeValue=(s:string)=>clean(s).toLowerCase()
function optionText(node:Choice){
  if(node.matches('[class*="sd-Menu-content-item-"]')&&node.querySelector('[class*="sd-Menu-sub-title-"]'))
    return shownText(node.firstElementChild)
  return node.tagName==='OPTION'?clean((node as HTMLOptionElement).text):node.matches(CHOICE)?choiceText(node):shownText(node)
}
function optionValue(node:Choice) {return node.tagName==='OPTION'?(node as HTMLOptionElement).value:clean(node.getAttribute('value'))}
function canonical(s:string) {
  const text=normalizeValue(s)
  const variants:Record<string,string>={
    '男':'male','男性':'male','女':'female','女性':'female','本科':'本科','大学本科':'本科','本科生':'本科',
    '硕士研究生':'硕士','博士研究生':'博士','专科':'大专','是':'yes','否':'no','接受':'yes','不接受':'no',
  }
  if(Object.hasOwn(variants,text))return variants[text]
  if(/^\d+(?:年|月|天|日|个月|分)?$/.test(text))return String(parseInt(text,10))
  return text
}
function resolve(options:Choice[],candidate:string) {
  const filters=[(n:Choice)=>normalizeValue(optionText(n))===normalizeValue(candidate),
    (n:Choice)=>canonical(optionText(n))===canonical(candidate),
    // An option's numeric ID can be zero-based or internal. Never select "8月" for a requested 7.
    (n:Choice)=>!/^\d+$/.test(candidate)&&normalizeValue(optionValue(n))===normalizeValue(candidate)]
  for(const filter of filters) {
    const matches=options.filter(filter)
    if(matches.length>1)return
    if(matches[0])return matches[0]
  }
}
function selectedTargets(options:Choice[],value:string,multiple:boolean):Choice[]|undefined {
  const direct=resolve(options,value)
  if(direct)return [direct]
  if(!multiple)return
  const targets=multi(value).map(s=>resolve(options,s))
  if(targets.length && targets.every(Boolean))return targets as Choice[]
}

const dateFormat=/^(\d{4})(?:[\/年.\-](\d{1,2})(?:[\/月.\-](\d{1,2}))?)?[年月日]?$/
function dateParts(s:string){
  const m=clean(s).replace(/\s*([/.年月日-])\s*/g,'$1').match(dateFormat)
  if(!m || (m[2]&&(+m[2]<1||+m[2]>12)) || (m[3]&&(+m[3]<1||+m[3]>31)))return []
  return [m[1],m[2]?.padStart(2,'0'),m[3]?.padStart(2,'0')].filter(Boolean)
}
export function format(c:Control,value:string,field:string):string {
  const el=c.el as HTMLInputElement
  if(!value)return ''
  if(field==='现居城市') {
    const label=c.label.trim()
    const location=clean(value)
    const cityState=location.match(/^(北京|上海|天津|重庆)市?/)
    const province=location.match(/^(.+?(?:省|自治区))/)
    const city=cityState?cityState[1]+'市':location.slice(province?.[0].length||0).match(/^(.+?市)/)?.[0]
    const area=location.slice((cityState?.[0].length || ((province?.[0].length||0)+(city?.length||0)))).match(/^(.+?(?:区|县))$/)?.[1]
    if(/(?:省|省份)$/.test(label))return cityState?cityState[1]+'市':(province?.[0]||'')
    if(/(?:区县|区|县)$/.test(label))return area||''
    if(el.tagName==='SELECT'&&city) {
      const options=Array.from((c.el as HTMLSelectElement).options)
      const stripped=city.replace(/市$/,'')
      return options.some(o=>clean(o.text)===stripped)?stripped:city
    }
  }
  if(/时间|日期/.test(field) || el.type==='date' || el.type==='month'){
    const [year,month,day]=dateParts(value)
    const hint=clean(c.label+' '+(el.placeholder||''))
    // A split date is not a free-text field. Never turn "至今" or a year alone into a month.
    if(el.type!=='month'&&el.type!=='date'){
      if(/年份|(?:开始|结束|出生|入学|毕业)年(?=\s|$)|毕业届|(?:^|\s)(?:年|yyyy)$|year$/i.test(hint))return year||''
      if(/月份|(?:开始|结束|出生|入学|毕业)月(?=\s|$)|(?:^|\s)(?:月|mm)$|month$/i.test(hint))return month?String(Number(month)):''
    }
    if(!year)return value
    if(el.type==='month'&&month)return year+'-'+month
    if(el.type==='date')return day?[year,month,day].join('-'):value
    const template=el.placeholder?.match(/yyyy([/.-]|年)mm(?:([/.-]|月)dd)?/i)
    if(template&&month){
      if(template[2]&&!day)return value
      return year+template[1]+month+(template[2]?template[2]+day:'')+(template[1]==='年'?(template[2]?'日':'月'):'')
    }
    if(/年月(?!日)/.test(hint)&&month)return year+'-'+month
  }
  if(el.type==='number'||/每周实习天数|可实习时长|期望日薪/.test(field)) {
    const n=clean(value).match(/^(\d+(?:\.\d+)?)\s*(?:天(?:\/周)?|日|个月|月|分|元(?:\/天)?|岁)$/)
    if(n)return n[1]
  }
  return value
}
function dayPrecisionMissing(c:Control,value:string){
  const el=c.el as HTMLInputElement
  const p=dateParts(value)
  return (el.type==='date'||/yyyy[年./\-]mm[月./\-]dd/i.test(el.placeholder||''))&&p.length<3 ||
    (el.type==='month'||/yyyy[年./\-]mm/i.test(el.placeholder||''))&&p.length<2
}

export function equivalent(c:Control,current:string,value:string) {
  if(current&&c.el.matches('input:not([readonly])')&&
      c.el.closest('[class*="sd-Select-container-"]')&&!c.el.closest(comboWrapper)?.querySelector(selectedText))return false
  if(clean(current)===clean(value))return true
  if(!current||!value)return false
  if(c.el.matches('select,'+CHOICE)||isCombo(c.el))return canonical(current)===canonical(value) ||
    multi(current).map(canonical).sort().join('\n')===multi(value).map(canonical).sort().join('\n')
  const a=dateParts(current), b=dateParts(value)
  return !!a.length&&!!b.length&&a.join('-')===b.join('-')
}

async function chooseCombo(c:Control,value:string,cancel:AbortCheck,plainSearch=false):Promise<Result>{
  const {el}=c
  const container=el.closest<HTMLElement>(comboWrapper)||el
  const w=el.ownerDocument.defaultView!
  const opts=(scope:Element | Document | ShadowRoot)=>Array.from(scope.querySelectorAll<HTMLElement>(optionSelector))
    .filter(n=>!n.querySelector(optionSelector)&&!n.closest(unsafeClick)&&active(n))
  const root=el.getRootNode() as Document|ShadowRoot
  const initial=new Set(opts(root))
  const options=()=>{
    const id=el.getAttribute('aria-controls')||el.getAttribute('aria-owns')
    const specific=id?lookup(el,id):null
    // Sugar Select portals attach to the document body. Ignore unrelated menus already on the page.
    return specific?opts(specific):opts(root).filter(o=>!initial.has(o)||container.contains(o))
  }
  const clickTarget=container.querySelector<HTMLElement>('.ant-select-selector,.el-select__wrapper,.Select-control') || el
  if(clickTarget.closest(unsafeClick))return failed('下拉控件需手动确认')
  try{
    el.focus({preventScroll:true})
    const opened=()=>el.getAttribute('aria-expanded')==='true'||options().length>0
    if(plainSearch){
      setter(el,'value',value)
      announce(el)
    }else if(!opened()){
      mouse(clickTarget,'mousedown')
      if(!opened())clickTarget.click()
    }
    // Moka debounces school/major searches by 500 ms before fetching suggestions.
    const polls=/学校|院校|专业/.test(c.label)?60:22
    let queried=plainSearch,sawOptions=false
    for(let i=0;i<polls&&!cancel()&&active(el);i++){
      const candidates=options()
      if(candidates.length)sawOptions=true
      const found=resolve(candidates,value)
      if(found) {
        const target=found.matches('[class*="sd-Select-common-item-"]')&&found.childElementCount===1?
          found.firstElementChild as HTMLElement:found
        if(target.closest(unsafeClick))return failed('请手动选择下拉选项')
        press(target)
        for(let tries=0;tries<4&&!cancel();tries++) {
          await sleep(40)
          if(equivalent(c,read(c),value)&&(!queried||!active(found)||container.querySelector(selectedText)||el.getAttribute('aria-expanded')==='false'))return ok
        }
        return failed('请检查选择结果')
      }
      if(i===1&&!queried&&el.matches('input:not([readonly])')) {
        queried=true
        setter(el,'value',value);emit(el,'input')
      }
      if(i===10&&plainSearch&&!sawOptions&&equivalent(c,read(c),value))return ok
      await sleep(55)
    }
    return failed('请手动选择下拉选项')
  }finally {
    // Sugar Select checks the legacy keyCode when closing its portal.
    if(el.isConnected&&(el.getAttribute('aria-expanded')==='true'||options().length||
      container.matches('[class*="sd-Select-container-"]')&&el.matches(':focus')&&!container.querySelector(selectedText)))
      el.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',code:'Escape',keyCode:27,bubbles:true}))
    if(el.matches(':focus'))el.blur()
  }
}

async function applyValue(c:Control, value:string, cancel:AbortCheck):Promise<Result> {
  const {el,nodes}=c
  if(!clean(value)||cancel()||!active(el))return failed('请重新定位并填写')
  if(el.matches(CHOICE)) {
    const multiple=el.matches('input[type=checkbox],[role=checkbox]')
    const desired=selectedTargets(nodes,value,multiple)
    if(!desired)return failed('没有唯一匹配的选项')
    for(const n of nodes){
      if(cancel()||!active(n))return failed('控件已变化，请重新检查')
      const should=desired.includes(n)
      if((should||multiple)&&checked(n)!==should){
        if(n.closest('a,button:not([type=button])'))return failed('请手动选择')
        n.click()
      }
    }
    return nodes.every(n=>checked(n)===desired.includes(n))?ok:failed('请检查选项')
  }
  if(el.tagName==='SELECT') {
    const select=el as HTMLSelectElement
    for(let i=0;i<6&&!cancel();i++) {
      const options=Array.from(select.options).filter(o=>!o.matches(':disabled')&&o.value!==''&&!emptyOption.test(clean(o.text)))
      const targets=selectedTargets(options,value,select.multiple)
      if(targets){
        for(const o of select.options)o.selected=targets.includes(o)
        announce(select)
        return Array.from(select.options).every(o=>o.selected===targets.includes(o))?ok:failed('联动选项已变化')
      }
      await sleep(55)
    }
    return failed('未找到匹配选项，请手动选择')
  }
  if(isCombo(el))return chooseCombo(c,value,cancel)
  if(el.matches('input,textarea')){
    const e=el as HTMLInputElement
    if(e.readOnly)return failed('请手动操作选择器')
    if(dayPrecisionMissing(c,value))return failed('日期精度不足，请补充日期')
    const test=e.cloneNode(false) as HTMLInputElement
    test.value=value
    if(clean(test.value)!==clean(value)||!test.checkValidity()||e.maxLength>=0&&value.length>e.maxLength)return failed('内容不符合网页格式，请检查')
    if(el.tagName==='INPUT'&&el.closest('.apply-form__field,.campus-apply__group,[class*="sd-Input-container-"]')&&
        /^(?:学校|院校|专业)(?:名称)?$/.test(c.label))return chooseCombo(c,value,cancel,true)
    setter(e,'value',value)
  }else if(el.isContentEditable||el.hasAttribute('contenteditable')) {
    el.textContent=value
  }else return failed('请手动填写此控件')
  announce(el)
  // React delegates onBlur to focusout. Trigger validation even on fields the user has already left.
  if(el.matches(':focus'))el.blur()
  else {emit(el,'blur');emit(el,'focusout')}
  if(el.matches('[aria-invalid=true]'))await sleep(60)
  return equivalent(c,read(c),value)?ok:failed('网页未接受该值')
}

/** Restore only our latest value, never a subsequent hand edit. */
export async function write(c:Control,value:string,cancel:AbortCheck=()=>false):Promise<Result>{
  const prior=read(c)
  const restore=restoreSnapshot(c,prior)
  let result:Result
  try {result=await applyValue(c,value,cancel)}catch{result=failed('控件已变化，请重新检查')}
  if(!result.ok) {
    if(read(c)!==prior&&!cancel()){
      try{await restore(cancel)}catch{/* A dynamic control may disappear during rollback. */}
    }
    return result
  }
  const after=read(c)
  if(after!==prior)history.push(stopped=>{if(read(c)===after)return restore(stopped)})
  return (c.el.matches(':invalid,[aria-invalid=true]'))?failed('网页校验未通过'):ok
}
