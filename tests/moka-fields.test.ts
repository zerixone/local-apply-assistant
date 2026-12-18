// @vitest-environment jsdom
import {describe,it,expect,beforeEach} from 'vitest'
import {scan,contextOf,isCombo} from '../src/engine/dom'
import {guard,match} from '../src/engine/match'
import {fill,setTarget,stop} from '../src/engine'
import type {EngineInput} from '../src/model'

const input:EngineInput={
  mode:'smart',autoAdd:false,rules:[],policy:{},
  profile:{
    基本信息:[{id:'A',fields:{姓名:'苏小例',现居城市:'杭州'}}],
    联系方式:[{id:'C',fields:{手机号:'00000000000',邮箱:'test@example.org'}}],
    常用回答:[{id:'Q',fields:{问题:'自我评价',回答:'喜欢实地调研'}}]
  }
}

const field=(title:string,control:string)=>`<div class="apply-form__field">
  <div class="apply-form__field-title">
    <span class="apply-form__field-title-text"><span>${title}</span></span>
    <span class="apply-form__title-error">必填项未填写</span>
  </div>
  <div class="apply-form__field-error">必填项未填写</div>
  <div>${control}</div>
</div>`
const block=(title:string,content:string)=>`<div class="apply-form__block">
  <div class="apply-form__block-title">
    <span class="apply-form__block-title-text">${title}</span><a>+ 添加</a>
  </div><div class="apply-form__fields">${content}</div>
</div>`
const sd=(display:string,placeholder='')=>`<div class="sd-Select-container-random"><span class="sd-Input-display-value-random">${display}</span><input readonly placeholder="${placeholder}"></div>`

beforeEach(()=>{stop();document.body.innerHTML=''})
describe('Moka 简历表单识别',()=>{
  it('PC 版哈希类名、new_password 和菜单区号不会影响普通字段',async()=>{
    const pcField=(title:string,html:string)=>`<div class="apply-field-abcd string_info-X">
      <div class="title-xy"><span>${title}</span><span class="required-asterisk-xy"></span></div>
      <div class="ctrl-xy">${html}</div></div>`
    document.body.innerHTML=`
      <div class="apply-block-abcd" data-nav-id="block-basicInfo">
        <div class="blockTitle-abcd"><div><span class="text-abcd theme-border-color">个人信息</span></div></div>
        <div class="apply-fields-abcd">
          ${pcField('姓名','<div class="sd-Input-container-test"><div class="sd-Input-message-test">必填项未填写</div><input placeholder="姓名" autocomplete="new_password"></div>')}
          ${pcField('手机号码','<div class="code-xy">'+sd('')+'</div><div class="number-xy"><input type=text></div>')}
          ${pcField('邮箱','<input autocomplete="new_password" placeholder="请输入">')}
        </div>
      </div>
      <div data-nav-id="block-practiceInfo">
        <div class="blockTitle-xy"><button type=button>添加</button></div>
        ${pcField('公司名称','<input autocomplete="new_password">')}
      </div>`
    const controls=scan(document)
    expect(controls.map(c=>c.label)).toEqual(['姓名','手机号码','邮箱','公司名称'])
    expect(controls.every(c=>c.required&&!guard(c))).toBe(true)
    expect(contextOf(document.querySelector('button')!)).toBe('实习经历')
    expect((await fill(input)).slice(0,3).map(s=>s.status)).toEqual(['filled','filled','filled'])
    expect(controls.slice(0,3).map(c=>(c.el as HTMLInputElement).value)).toEqual(['苏小例','00000000000','test@example.org'])
  })
  it('语言能力的掌握程度与专业技能的熟练程度按所属分区匹配',()=>{
    document.body.innerHTML=block('语言能力',field('掌握程度',sd(''))+field('听说',sd(''))+field('读写',sd('')))+
      block('专业技能',field('掌握程度',sd('')))
    const matches=scan(document).map(c=>match(c,input))
    expect(matches.map(m=>[m.group,m.field])).toEqual([
      ['语言能力','掌握程度'],['语言能力','听说'],['语言能力','读写'],['专业技能','熟练程度']
    ])
  })
  it('必填提示不会抢占姓名；隐藏密码框与防浏览器自动填充的属性不会屏蔽整张简历',async()=>{
    document.body.innerHTML=`<form><input type=password hidden>${block('个人信息',
      field('姓名<span class="apply-form__required-asterisk"></span>','<input autocomplete="new-password" placeholder="姓名">')+
      field('邮箱','<input autocomplete="new-password" placeholder="邮箱">')+
      field('所在地','<input autocomplete="new-password">')+
      field('手机号码',sd('+86')+'<input type=tel>'))}</form>`
    const controls=scan(document)
    expect(controls.map(c=>c.label)).toEqual(['姓名','邮箱','所在地','手机号码'])
    expect(controls[0].required).toBe(true)
    expect(controls.every(c=>c.context==='个人信息' && !guard(c))).toBe(true)
    const signals=await fill(input)
    expect(signals.map(x=>x.status)).toEqual(['filled','filled','filled','filled'])
    expect(controls.map(c=>(c.el as HTMLInputElement).value)).toEqual(['苏小例','test@example.org','杭州','00000000000'])
    expect(document.querySelector<HTMLInputElement>('input[readonly]')!.value).toBe('')
  })
  it('纯 div 标题、错误文案、星号和隐藏的错误提示也能识别',()=>{
    document.body.innerHTML=`
      <div>个人信息</div>
      <div><div>姓名 *</div><div><span>必填项未填写</span><input autocomplete=new-password placeholder=姓名></div></div>
      <div><span>*</span><input placeholder=邮箱></div>
      <div>实习经历<span>+ 添加</span></div>
      <input placeholder=公司名称 autocomplete=new-password>
      <label>职位名称<span>必填项未填写</span><input autocomplete=new-password></label>
      <div>自我描述</div><textarea placeholder=请输入></textarea>`
    const controls=scan(document)
    expect(controls.map(c=>[c.context,c.label])).toEqual([
      ['个人信息','姓名'],['个人信息','邮箱'],['实习经历','公司名称'],['实习经历','职位名称'],['自我描述','自我描述']
    ])
    expect(controls.every(c=>!guard(c)&&match(c,input).score>=90)).toBe(true)
  })
  it('保留工作与实习两个独立标题，识别新旧下拉、项目职责和语言类型',()=>{
    document.body.innerHTML=
      block('个人信息',field('最近公司','<input>')+field('出生日期（年龄）','<input>'))+
      block('工作经历',field('公司名称','<input>'))+
      block('实习经历',field('公司名称','<input>'))+
      block('项目经历',field('职责','<input>')+field('职责','<textarea></textarea>')+field('项目业绩','<textarea></textarea>'))+
      block('语言能力',field('语言类型',sd('','请选择')))+
      block('教育背景',field('就读时间','<div class="Select"><div class="Select-control"><span class="Select-placeholder">年</span><input style="display:none"></div></div>'+sd('','月'))+
        field('学校名称','<input type=search aria-controls=schools><div id=schools role=listbox hidden></div>'))+
      '<input type=search placeholder=全站搜索>'
    const controls=scan(document)
    expect(Array.from(document.querySelectorAll('a')).map(contextOf)).toEqual(['个人信息','工作经历','实习经历','项目经历','语言能力','教育背景'])
    expect(controls.slice(2,4).map(c=>c.context)).toEqual(['工作经历','实习经历'])
    expect(controls.slice(0,8).map(c=>match(c,input).field)).toEqual(['公司名称','出生日期','公司名称','公司名称','项目角色','个人职责','项目成果','语言类型'])
    expect(controls.slice(7).every(c=>isCombo(c.el))).toBe(true)
    expect(controls.slice(8).map(c=>c.label)).toEqual(['就读时间','就读时间','学校名称'])
    expect(controls[8].hints).toContain('年')
    expect(controls[9].hints).toContain('月')
  })
  it('真实登录、密码、验证码、协议仍受保护，右键填写也不能绕过',async()=>{
    document.body.innerHTML=`<form><input type=password><input name=email autocomplete=new-password></form>`+
      block('个人信息',
        field('验证码','<input autocomplete="new-password" placeholder="邮箱">')+
        field('姓名','<input name=otp autocomplete="new-password">')+
        field('邮箱','<input autocomplete=one-time-code>')+
        field('邮箱','<input name=new-password autocomplete=new-password>')+
        field('邮箱','<input autocomplete=current-password>')+
        field('密码','<input type=text autocomplete=new-password>')+
        field('我同意隐私协议','<input type=checkbox>'))
    const controls=scan(document)
    expect(controls).toHaveLength(8)
    expect(controls.every(c=>!!guard(c))).toBe(true)
    expect((await fill(input)).every(s=>s.status==='blocked')).toBe(true)
    expect(await setTarget(controls[1].el,'123456')).toBe(false)
  })
})
