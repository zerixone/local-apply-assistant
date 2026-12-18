import assert from 'node:assert/strict'

// Local model of the résumé editor. The component class suffixes are intentionally fictitious.
const field=(title,control=`<input placeholder="${title}" autocomplete="new_password">`,kind='string_info')=>`
 <div class="apply-field-test ${kind}-test">
  <div class="title-test"><span>${title}</span>${title==='姓名'?'<span class="required-asterisk-test"></span>':''}</div>
  <div class="ctrl-test">${control}</div>
 </div>`
const section=(id,title,content,repeat=false)=>`
 <div class="apply-block-test" data-nav-id="block-${id}">
  <div class="blockTitle-test">
   <div class="sd-Spacing-container-test">
    <span class="text-test theme-border-color">${title}</span>
    ${repeat?'<div class="sd-Button-container-test"><span>添加</span></div>':''}
   </div>
  </div>
  <div class="apply-fields-test">${content}</div>
 </div>`
const years=['2023','2024','2025','2026','2027']
const months=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'))
const native=(label,values)=>`<select><option value="">${label}</option>${values.map(v=>`<option value="${v}">${v}${label}</option>`).join('')}</select>`
const custom=(label,values)=>`<div class="sd-Select-container-test" data-items="${values.join(',')}"><input placeholder="${label}" readonly></div>`
const pair=native('年',years)+native('月',months)
const range=title=>field(title,`<div class="month-range-select">${pair} - ${pair}</div>`,'date_group_info')
const experience=range('起止时间')+field('公司名称')+field('职位名称')+field('工作职责','<textarea></textarea>','text_info')
const search=(title,kind)=>field(title,`<div class="${kind}-input"><div class="sd-Select-container-test">
 <div class="sd-Input-container-test"><input placeholder="${title}"></div>
 </div></div>`)

export const resumePage=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>我的简历</title>
<form onsubmit="event.preventDefault();this.dataset.saved='yes'">
 ${section('basicInfo','个人信息',
   field('姓名','<span class="sd-Input-message-test">必填项未填写</span><input placeholder="姓名" autocomplete="new_password" oninput="this.previousElementSibling.hidden=true">')+
   field('手机号码','<select><option>+86</option></select><input type="tel" placeholder="请输入手机号">')+
   field('邮箱')+field('性别',custom('请选择',['男','女']),'select_info')+
   field('最高学历','<select><option value="">请选择</option><option>本科</option></select>')+
   field('所在地')+field('最近公司')+
   field('验证码','<input autocomplete="one-time-code" placeholder="验证码">'))}
 ${section('jobIntention','求职意向',field('期望城市','<input value="广州" placeholder="期望城市" autocomplete="new_password">'))}
 ${section('experienceInfo','工作经历',experience,true)}
 ${section('educationInfo','教育背景',range('就读时间')+search('学校名称','school')+search('专业名称','major'),true)}
 ${section('practiceInfo','实习经历',experience,true)}
 ${section('projectInfo','项目经历',range('起止时间')+field('项目名称')+field('职责')+field('项目描述','<textarea></textarea>','text_info'),true)}
 ${section('languageInfo','语言能力',field('语言类型'),true)}
 ${section('awardInfo','获奖经历',field('获奖时间','<div class="month-range-select">'+custom('年',years)+custom('月',months)+'</div>','date_info')+field('奖项名称'),true)}
 <button type="submit" onclick="this.dataset.clicked='yes'">保存</button>
</form>
<script>
 for(const add of document.querySelectorAll('.sd-Button-container-test')){
   const block=add.closest('[data-nav-id]')
   const template=block.querySelector('.apply-fields-test').cloneNode(true)
   add.onclick=()=>{
     const row=template.cloneNode(true)
     block.append(row)
     bindSelectors(row)
   }
 }
 function display(view,item){
   view.querySelector('.sd-Input-display-value-test')?.remove()
   const displayed=document.createElement('span')
   displayed.className='sd-Input-display-value-test'
   displayed.textContent=item
   const input=view.querySelector('input')
   input.value=input.placeholder=''
   input.before(displayed)
   view.dataset.chosen=item
 }
 // The search query is transient. Only clicking the exact item commits the selection.
 function showMenu(view,items,searchable){
   const menu=document.createElement('div')
   menu.className='sd-Select-menu-test'
   for(const item of items){
     const wrapper=document.createElement('div')
     wrapper.className='sd-Select-common-item-test'
     const option=document.createElement('div')
     option.className='sd-Menu-content-item-test'
     const label=document.createElement(searchable?'div':'span')
     if(!searchable)label.dataset.key='sugar.select.label'
     label.textContent=item
     option.append(label)
     if(searchable){
       const subtitle=document.createElement('div')
       subtitle.className='sd-Menu-sub-title-test'
       subtitle.textContent='类别说明'
       option.append(subtitle)
     }
     option.onclick=()=>{
       display(view,item)
       if(view.closest('.month-range-select')&&view.nextElementSibling&&!view.nextElementSibling.dataset.chosen){
         display(view.nextElementSibling,'1')
       }
       menu.remove()
     }
     wrapper.append(option)
     menu.append(wrapper)
   }
   document.body.append(menu)
 }
 function bindSelectors(root){
   for(const view of root.querySelectorAll('.sd-Select-container-test')){
     if(view.dataset.items)view.onclick=()=>showMenu(view,view.dataset.items.split(','),false)
     else{
       const input=view.querySelector('input')
       input.oninput=()=>setTimeout(()=>showMenu(view,[input.value+'（其他）',input.value],true),50)
     }
   }
 }
 bindSelectors(document)
</script></html>`

export async function checkResume(job,panel){
 const block=(id,selector)=>job.locator(`[data-nav-id="block-${id}"] ${selector}`)
 const values=(id,selector=':is(input,textarea,select)')=>block(id,selector).evaluateAll(nodes=>nodes.map(n=>n.value))
 const chosen=id=>block(id,'.sd-Select-container-test').evaluateAll(nodes=>nodes.map(n=>n.dataset.chosen))
 await panel.getByRole('heading',{name:'网申自动填写'}).waitFor()
 await panel.getByLabel('填写范围').selectOption('page')
 await panel.getByRole('button',{name:'一键填写',exact:true}).click()
 await panel.getByRole('button',{name:'撤销',exact:true}).waitFor({timeout:15000})
 assert.deepEqual(await values('basicInfo','input:not([readonly])'),['顾小样','00000000000','demo@example.com','珠海','云帆电子',''])
 assert.deepEqual(await values('basicInfo','select'),['+86','本科'])
 assert.deepEqual(await chosen('basicInfo'),['女'])
 assert.ok(await block('basicInfo','.sd-Input-message-test').isHidden(),'name input event must clear the required-field warning')
 assert.deepEqual(await panel.getByRole('button',{name:/请在网页手动完成验证/}).allTextContents(),['验证码 · 请在网页手动完成验证'])
 assert.deepEqual(await values('jobIntention'),['广州'],'keep a value typed by the applicant')
 assert.deepEqual(await values('experienceInfo'),Array(7).fill(''),'internships must not become employment')
 assert.deepEqual(await values('educationInfo','select'),['2023','09','2027',''],'never invent a missing graduation month')
 assert.deepEqual(await chosen('educationInfo'),['明川大学','通信工程'],'commit exact suggestions, not just the search text')
 assert.deepEqual(await values('practiceInfo'),[
   '2026','07','2026','09','云帆电子','硬件工程师','调试模块',
   '2025','07','2025','08','明川科技','设计助理','验证接口'
 ])
 assert.deepEqual(await values('projectInfo'),['2024','05','2024','08','实验记录仪','组员','采集信号'])
 assert.deepEqual(await values('languageInfo'),['英语'],'English exams describe one language')
 assert.deepEqual(await chosen('awardInfo'),['2025','12'])
 assert.deepEqual(await values('awardInfo','input:not([readonly])'),['校级优秀作品奖'])
 assert.equal(await job.locator('[data-clicked],[data-saved]').count(),0,'saving stays manual')
 console.log('PASS local résumé editor: validation noise, exact suggestions, split dates, independent internship rows, awards and guarded fields')
}
