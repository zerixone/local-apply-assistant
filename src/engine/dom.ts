/** A control may be a radio/checkbox group or a single editable node. */
export interface Control {
  el: HTMLElement
  nodes: HTMLElement[]
  label: string
  hints: string[]
  context: string
  required: boolean
}
export type Scope = Document | ShadowRoot

export const clean = (s: string | null | undefined) => (s || '').normalize('NFKC').replace(/\s+/g, ' ').trim()
export const norm = (s: string) => clean(s).toLowerCase().replace(/[\s:*•·_.,?()\[\]{}，。？【】\-\/]+/g, '')

function parent(el: HTMLElement): HTMLElement | null {
  return el.parentElement || ((el.getRootNode() as ShadowRoot).host as HTMLElement | undefined) || null
}
export function visible(el: HTMLElement) {
  if (!el.isConnected) return false
  for (let p: HTMLElement | null = el; p; p = parent(p)) {
    if (p.hidden || p.inert || p.getAttribute('aria-hidden') === 'true' || p.hasAttribute('data-apply-assistant')) return false
    const css = p.ownerDocument.defaultView?.getComputedStyle(p)
    if (css?.opacity === '0' && !(p === el && el.matches(CHOICE))) return false
    if (css?.display === 'none' || css?.visibility === 'hidden' || css?.visibility === 'collapse') return false
  }
  return true
}

export function active(el: HTMLElement) {
  return visible(el) && !el.matches(':disabled') && !el.closest('[aria-disabled=true], [inert]')
}

export function shownText(el?: Element | null): string {
  if (!el) return ''
  return clean((el as HTMLElement).innerText || el.textContent)
}

export const CHOICE = 'input[type=radio],input[type=checkbox],[role=radio],[role=checkbox]'
export const comboSelector = '[role=combobox],[aria-haspopup=listbox],.ant-select-selector,.el-select__wrapper,.Select-control,[class*="sd-Select-container-"]'
export const comboWrapper = '.ant-select,.el-select,.arco-select,.el-cascader,.ivu-select,.Select,[class*="sd-Select-container-"],.school-input,.major-input'
export function isCombo(el:HTMLElement) {
  if (el.closest(comboSelector+','+comboWrapper) ||
    el.matches('input[readonly][placeholder="年"],input[readonly][placeholder="月"]')) return true
  const list=el.getAttribute('aria-controls')
  return !!list && !!lookup(el,list)?.matches('[role=listbox]')
}
export const targetSelector = [
  'input:not([type=hidden],[type=password],[type=submit],[type=reset],[type=button],[type=image],[type=color],[type=range])',
  'select', 'textarea', '[contenteditable=true]', '[contenteditable=""]', '[contenteditable=plaintext-only]',
  comboSelector, '[role=radio]', '[role=checkbox]'
].join(',')

// Match the stable CSS-module prefixes, not a particular build's hashed suffix.
const mokaBox = '[class*="apply-field-"],[class*="applyField-"],.apply-form__field,.campus-apply__group,.job-form__question__item'
const mokaTitle = '[class*="title-"] > span:first-child,.apply-form__field-title-text,.campus-apply__label,.job-form__question__item__label'
const mokaSections:Record<string,string> = {
  basicInfo:'个人信息',jobIntention:'求职意向',experienceInfo:'工作经历',educationInfo:'教育背景',
  practiceInfo:'实习经历',projectInfo:'项目经历',languageInfo:'语言能力',selfDescription:'自我描述',awardInfo:'获奖经历'
}
export const boxSelector = '.ant-form-item,.el-form-item,.arco-form-item,.form-group,.form-item,.form-field,.field,.field-wrapper,[role=group],[role=radiogroup],.ivu-form-item,[data-field],'+mokaBox
const labelSelector = 'label,legend,.ant-form-item-label,.el-form-item__label,.arco-form-item-label,.form-label,.field-label,.control-label,.ivu-form-item-label,[data-label]'

export function lookup(el: HTMLElement, id: string) {
  return (el.getRootNode() as Scope).getElementById(id)
}

/** Text within a label, excluding the current value, option list and action links. */
function titleText(el?: Element | null) {
  if (!el || (el.textContent?.length ?? 0) > 2000) return ''
  const copy = el.cloneNode(true) as Element
  copy.querySelectorAll('input,textarea,select,button,script,style,[role=listbox],[role=combobox],.ant-select,.el-select,[contenteditable],[hidden],.error,.ant-form-item-explain,[role=alert],.apply-form__title-error,.apply-form__field-error,.apply-form__title-add,.apply-form__tips').forEach(n => n.remove())
  return stripValidation(copy.textContent)
}

// Moka can render validation text before an input, or inside its label.
function stripValidation(text:string|null) {
  return clean(text).replace(/(?:必填项未填写|必填项不能为空|此项为必填项|此项不能为空|该项为必填项|该项不能为空)[!！。]?$/,'').trim()
}

function ariaLabel(el: HTMLElement) {
  const ids = el.getAttribute('aria-labelledby')?.split(/\s+/) || []
  return clean(ids.map(id => titleText(lookup(el, id))).join(' ')) || clean(el.getAttribute('aria-label'))
}
function labelsOf(el: HTMLElement) {
  const labels = (el as HTMLInputElement).labels
  return labels ? Array.from(labels).map(titleText).filter(Boolean) : []
}
export function choiceText(el: HTMLElement) {
  return labelsOf(el)[0] || ariaLabel(el) || shownText(el) || clean(el.getAttribute('value'))
}
function trimField(label: string) {
  return clean(label).replace(/^[*\s]*|[*\s:：]*$/g, '').replace(/\s*\((?:必填|选填|非必填|required|optional)\)\s*$/i, '').trim()
}
const mokaHeading = '.apply-form__title-text,.apply-form__block-title-text,.apply-form__item-title-text,.campus-apply__title-text'
const heading = 'h1,h2,h3,h4,h5,h6,legend,[role=heading],.title,.section-title,.section-header,.ant-card-head-title,.apply-form__title,.apply-form__item-title,.apply-form__block-title,.campus-apply__title,'+mokaHeading
const plainHeading = /^(?:个人信息|基本信息|求职意向|工作经历|实习经历|教育背景|教育经历|项目经历|项目经验|语言能力|自我描述|自我评价|获奖经历|校园经历|家庭成员|紧急联系人(?:信息)?|证明人信息|推荐人信息)$/
function sectionName(text:string) {
  return clean(text).replace(/\s*\+?\s*(?:添加|新增)\s*$/,'').trim()
}

function nearby(el: HTMLElement, group: boolean) {
  const box = el.closest<HTMLElement>(boxSelector)
  let found = ''
  if (group) {
    const container = el.closest<HTMLElement>('[role="radiogroup"],[role="group"]')
    if (container) found = ariaLabel(container)
  }
  if (box && !found) {
    const label = box.querySelector(labelSelector)
    if (label && !(group && label.querySelector(CHOICE))) found = titleText(label)
  }
  if (!found && group) found = titleText(el.closest('fieldset')?.querySelector('legend'))
  if (!found) {
    for (let p: HTMLElement | null = el, i = 0; p && i < 6; i++, p = p.parentElement) {
      let prior = p.previousSibling
      for (let j=0; prior && j<6; j++, prior=prior.previousSibling) {
        if (prior.nodeType===3) {
          const text=stripValidation(prior.textContent)
          if (text) { found=text; break }
        }
        if (prior.nodeType!==1) continue
        const sibling=prior as Element
        if (sibling.matches(targetSelector) || sibling.querySelector(targetSelector) || sibling.matches(heading)) break
        const s=titleText(sibling)
        if (!s) continue
        if (s.length<=80 && !plainHeading.test(sectionName(s))) found=s
        break
      }
      if (found) break
      if ((p.parentElement?.querySelectorAll(targetSelector).length ?? 0) > 1 && !group) break
    }
  }
  return found.length <= 100 ? found : ''
}
export function contextOf(el: HTMLElement) {
  const block=el.closest('[data-nav-id^="block-"]')
  if (block) {
    const header=block.querySelector('[class*="blockTitle-"] .theme-border-color') || block.querySelector('.theme-border-color')
    const name=sectionName(titleText(header))
    if (name) return name
    const id=block.getAttribute('data-nav-id')!.slice('block-'.length)
    if (Object.hasOwn(mokaSections,id)) return mokaSections[id]
  }
  for (let p: HTMLElement | null = el; p && p !== el.ownerDocument.body; p = p.parentElement) {
    const section = clean(p.getAttribute('data-section') || p.getAttribute('data-module'))
    if (section) return sectionName(section)
    if (p.matches('section,fieldset,[role=region]') && ariaLabel(p)) return sectionName(ariaLabel(p))
    let prior = p.previousElementSibling
    for (let i=0; i < 20 && prior; i++, prior=prior.previousElementSibling) {
      if (prior.matches(targetSelector) || prior.querySelector(targetSelector)) continue
      const header = prior.querySelector(mokaHeading) || (prior.matches(heading) ? prior : prior.querySelector(heading))
      if (header && clean(header.textContent).length <= 60) {
        const text=sectionName(titleText(header))
        if (text) return text
      }
      // Preserve the displayed heading here: 工作经历 and 实习经历 can coexist on one page.
      if (prior.matches('div,span,strong,b,header') && (prior.textContent?.length ?? 0)<=60) {
        const text=sectionName(prior.textContent||'')
        if (plainHeading.test(text)) return text
      }
    }
  }
  return ''
}

export function describe(el: HTMLElement, nodes=[el]): Control {
  const choice = el.matches(CHOICE)
  const group = choice && (nodes.length > 1 || el.matches('input[type=radio],[role=radio]'))
  const direct = group ? '' : labelsOf(el)[0] || ''
  const typeHint = el.matches('input[type=email],input[type=tel]') ? el.getAttribute('type') : ''
  const context=contextOf(el)
  const intro = el.matches('textarea,[contenteditable]') && /^自我(?:描述|评价)$/.test(context) ? context : ''
  const box=el.closest(mokaBox)
  const title=titleText(box?.querySelector(mokaTitle) || box?.querySelector('.apply-form__field-title'))
  const placeholder=shownText(el.closest('.Select-control')?.querySelector('.Select-placeholder'))
  const raw = [direct, title, group ? '' : ariaLabel(el), title ? '' : nearby(el, group), intro, el.getAttribute('placeholder'), placeholder, el.getAttribute('title'), el.getAttribute('name'), el.id, el.getAttribute('autocomplete'), typeHint]
    .map(stripValidation).filter(s => s && s.length < 110 && !['on','off'].includes(s))
  const required = nodes.some(n=> n.matches(':required,[aria-required=true]')) ||
    !!el.closest('.is-required,.required,.ant-form-item-required,.apply-form__required-asterisk') ||
    !!box?.querySelector('.apply-form__required-asterisk,[class*="required-asterisk-"]') || raw.some(s=>/^\*|\*$|\(必填\)/.test(s))
  const hints = raw.map(trimField).filter(Boolean)
  return {el,nodes,label:hints[0]||'',hints,context,required}
}

function isDialPrefix(el:HTMLElement) {
  if (el.matches('select')) {
    const option=(el as HTMLSelectElement).selectedOptions[0]
    return /^\+\d{1,4}$/.test(clean(option?.text))
  }
  if (!isCombo(el)) return false
  // The calling-code selector may have no display value while its options load.
  const code=el.closest('[class^="code-"],[class*=" code-"]')
  if (code?.nextElementSibling?.matches('[class^="number-"],[class*=" number-"]') && el.closest(mokaBox)) return true
  const selected=el.closest(comboWrapper)?.querySelector('.Select-value-label,[class*="sd-Input-display-value-"]')
  const display=shownText(selected) || clean('value' in el ? String(el.value) : shownText(el))
  return /^\+\d{1,4}$/.test(display)
}

export function scan(root: Scope): Control[] {
  const byName = new Map<Element | Scope, Map<string,HTMLElement[]>>()
  const result: {el:HTMLElement;nodes:HTMLElement[]}[] = []
  for (const el of root.querySelectorAll<HTMLElement>(targetSelector)) {
    if (el.matches('input[type=search]') && !isCombo(el)) continue
    if (el.closest('template,[role=listbox],[role=option],datalist,[contenteditable=false],.Select.is-disabled,.Select-menu-outer,[class*="sd-Select-containerDisabled-"],[class*="sd-Select-menu-"]') ||
        el.parentElement?.closest('[contenteditable=true]') ||
        !active(el)) continue
    if (!el.matches('input,textarea,select') && (el.querySelector('input[type=password]') ||
      Array.from(el.querySelectorAll<HTMLElement>('input:not([type=hidden]),textarea,select,'+comboSelector)).some(visible))) continue
    if (el.matches('input[readonly],textarea[readonly]') && !isCombo(el) && !el.closest('.el-date-editor,.ant-picker')) continue
    if (isDialPrefix(el)) continue
    if (el.matches(CHOICE)) {
      const name = el.getAttribute('name') || ''
      const region = el.closest('[role=radiogroup],[role=group]') ||
        (!name ? el.closest(boxSelector+',fieldset') : null) || el.closest('form') || root
      if (name || region !== root && !(region as Element).matches('form')) {
        const groups = byName.get(region) || new Map<string, HTMLElement[]>()
        byName.set(region, groups)
        const key = (el.getAttribute('type') || el.getAttribute('role')) + ':' + name
        const current = groups.get(key)
        if (current) { current.push(el); continue }
        groups.set(key, [el])
        result.push({el,nodes:groups.get(key)!})
        continue
      }
    }
    result.push({el,nodes:[el]})
  }
  return result.map(c=>describe(c.el,c.nodes))
}
