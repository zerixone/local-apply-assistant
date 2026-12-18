import {chromium} from 'playwright'
import {mkdtempSync,readFileSync,writeFileSync,cpSync,mkdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {createServer} from 'node:http'
import assert from 'node:assert/strict'
import {resumePage,checkResume} from './fixtures/moka.mjs'
const tmp=resolve('tmp');mkdirSync(tmp,{recursive:true})
const work=mkdtempSync(join(tmp,'flow-'))
for(const name of ['TEMP','TMP','TMPDIR','APPDATA','LOCALAPPDATA','HOME','USERPROFILE'])process.env[name]=work
const app=join(work,'unpacked')
const source=resolve(process.env.EXTENSION_DIR||'.output/chrome-mv3')
cpSync(source,app,{recursive:true})
const manifest=JSON.parse(readFileSync(join(app,'manifest.json'),'utf8'))
assert.ok(!manifest.host_permissions?.length,'release must use activeTab only')
// Headless Playwright has no toolbar. Grant only the disposable fixture copy loopback access.
manifest.host_permissions=['http://127.0.0.1/*']
writeFileSync(join(app,'manifest.json'),JSON.stringify(manifest))
const fixture={
 基本信息:{姓名:'顾小样',性别:'女',现居城市:'珠海'},联系方式:{邮箱:'demo@example.com',手机号:'00000000000'},
 教育经历:[{学校:'明川大学',专业:'通信工程',学历:'本科',入学时间:'2023-09',毕业时间:'2027'}],
 实习经历:[
   {公司名称:'云帆电子',岗位:'硬件工程师',开始时间:'2026-07',结束时间:'2026-09',工作内容:'调试模块'},
   {公司名称:'明川科技',岗位:'设计助理',开始时间:'2025-07',结束时间:'2025-08',工作内容:'验证接口'}
 ],
 项目经历:[{项目名称:'实验记录仪',项目角色:'组员',项目描述:'采集信号',开始时间:'2024-05',结束时间:'2024-08'}],
 竞赛与获奖:[{奖项名称:'校级优秀作品奖',获奖时间:'2025-12'}],
 语言能力:[{考试名称:'CET-4'},{考试名称:'CET-6'}],
 求职意向:{意向城市:'深圳'},
 实习安排:{每周实习天数:'5'},
}
const heading='<html lang="zh-CN"><meta charset="UTF-8"><title>硬件工程师实习生 - 星屿智造招聘</title><h1>硬件工程师实习生</h1><span class="company-name">星屿智造</span><a href="/my-applications?token=neverkeep">我的投递</a><hr>'
const education='<section><h2>教育经历</h2><label>学校<input id=school></label><label>专业<input id=major value="旧专业"></label><label>学历<select id=level><option value="">请选择</option><option value=b>本科</option></select></label><label>入学时间<input type=month id=start></label></section>'
const exp='<div class="experience"><label>公司名称<input class="org"></label><label>岗位<input class="role"></label></div>'
const pages={
 '/apply':heading+'<form><section><h2>基本信息</h2><label>姓名<input id=name required></label><label>邮箱<input id=mail type=email></label></section>'+education+'<section><h2>实习经历</h2><div id=rows>'+exp+'</div><button type=button onclick="document.querySelector(\'#rows\').append(document.querySelector(\'.experience\').cloneNode(true))">新增实习经历</button></section><button type=button onclick="location.href=\'/next\'">下一步</button></form>',
 '/next':heading+'<h2>实习安排</h2><label>每周实习天数<input type=number id=days></label><label>期望日薪<input type=number id=salary></label><label>本科所学方向<input id=unknown></label><button onclick="location.href=\'/done\'">提交申请</button>',
 '/done':heading+'<h1>投递成功</h1>',
 '/another':heading+'<label>本科所学方向<input id=another></label><label>期望日薪<input type=number id=salary></label><label>我同意隐私协议<input type=checkbox id=agreement></label><input type=password id=pw><button onclick="document.body.dataset.sent=1">提交申请</button>',
 '/auto':heading+'<label>姓名<input id=name></label><button type=button onclick="location.href=\'/confirm\'">下一步</button>',
 '/confirm':heading+'<label>学校<input id=school></label><button onclick="document.body.dataset.sent=1">提交申请</button>',
 '/file':heading+'<label>简历附件<input type=file id=resume accept=".pdf"></label>',
 '/single':heading+'<label>姓名<input id=name></label><label>补充说明<input id=alias></label><label>学校<input id=school></label>',
 '/resume':resumePage,
}
const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html;charset=utf-8');res.end(pages[req.url]||'')})
await new Promise(done=>server.listen(0,'127.0.0.1',done))
const host='http://127.0.0.1:'+server.address().port
console.log('Flow artifacts',work)
let ctx,panel,job,options
const errors=[]
try{
 ctx=await chromium.launchPersistentContext(join(work,'profile'),{channel:'chromium',headless:true,locale:'zh-CN',args:['--disable-extensions-except='+app,'--load-extension='+app,'--disable-background-networking','--no-first-run']})
 ctx.setDefaultTimeout(6500)
 await ctx.route(/^https?:/,route=>route.request().url().startsWith(host+'/')?route.continue():route.abort())
 const watch=p=>{p.on('pageerror',e=>{console.error(e);errors.push(e.message)});p.on('dialog',d=>d.accept());p.on('console',m=>{if(m.type()==='error')console.warn(m.text())})}
 ctx.on('page',watch)
 const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
 const base='chrome-extension://'+new URL(sw.url()).host+'/'
 options=ctx.pages()[0];watch(options)
 await options.goto(base+'options.html')
 await options.locator('input[accept=".json"]').first().setInputFiles({name:'profile.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))})
 await options.getByText('顾小样',{exact:true}).first().waitFor()
 await options.getByRole('button',{name:'绑定简历附件'}).click()
 await options.locator('.p-files input[type=file]').setInputFiles({name:'only-fixture.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.6 fixture bytes')})
 await options.getByText('only-fixture.pdf').first().waitFor()
 await options.goto(base+'options.html#history')
 job=await ctx.newPage()
 await job.goto(host+'/apply')
 const panelPage=ctx.waitForEvent('page')
 await sw.evaluate(()=>chrome.tabs.create({url:chrome.runtime.getURL('sidepanel.html'),active:false}))
 panel=await panelPage
 await panel.setViewportSize({width:420,height:895})
 const btn=name=>panel.getByRole('button',{name,exact:true})
 const shot=async name=>panel.screenshot({path:join(work,name+'.png'),fullPage:true})
 await btn('一键填写').waitFor()
 await shot('start')
 await btn('一键填写').click()
 await btn('确认并继续').waitFor()
 await shot('conflict')
 assert.equal(await job.locator('#name').inputValue(),'顾小样')
 assert.equal(await job.locator('#mail').inputValue(),'demo@example.com')
 assert.equal(await job.locator('#school').inputValue(),'明川大学')
 assert.equal(await job.locator('#major').inputValue(),'旧专业')
 assert.equal(await job.locator('#level').inputValue(),'b')
 assert.equal(await job.locator('#start').inputValue(),'2023-09')
 assert.deepEqual(await job.locator('.org').evaluateAll(els=>els.map(n=>n.value)),['云帆电子','明川科技'])
 await btn('撤销').click()
 await btn('一键填写').waitFor()
 assert.equal(await job.locator('#name').inputValue(),'')
 assert.equal(await job.locator('#major').inputValue(),'旧专业')
 await btn('一键填写').click()
 await btn('确认并继续').click()
 await job.waitForURL(host+'/next')
 const issue=panel.locator('[data-issue]').filter({hasText:'本科所学方向'})
 await issue.waitFor()
 assert.equal(await job.locator('#days').inputValue(),'5')
 await issue.getByLabel('选择对应字段').selectOption({label:'教育经历 › 专业'})
 await issue.getByLabel(/记住对应关系/).check()
 const salary=panel.locator('input[aria-label="期望日薪"]')
 await salary.fill('300')
 await shot('review')
 await btn('确认并继续').click()
 await job.waitForFunction(()=>document.querySelector('#unknown').value==='通信工程')
 assert.equal(await job.locator('#salary').inputValue(),'300')
 await panel.getByText(/已到提交页/).waitFor()
 assert.equal(await options.locator('tbody tr').count(),0)
 assert.equal(job.url(),host+'/next')
 await job.getByText('提交申请',{exact:true}).click()
 await job.waitForURL(host+'/done')
 await options.locator('tbody tr').first().waitFor()
 assert.equal(await options.locator('tbody tr').count(),1)
 assert.equal(await options.locator('tbody td').count(),4)
 assert.equal(await options.locator('tbody a').getAttribute('href'),host+'/my-applications')
 await job.reload()
 await job.waitForTimeout(350)
 assert.equal(await options.locator('tbody tr').count(),1)
 await job.goto(host+'/another')
 await panel.waitForTimeout(550)
 await btn('一键填写').click()
 await panel.locator('input[aria-label="期望日薪"]').waitFor()
 assert.equal(await job.locator('#another').inputValue(),'通信工程')
 assert.equal(await job.locator('#salary').inputValue(),'')
 assert.equal(await job.locator('#agreement').isChecked(),false)
 assert.equal(await job.locator('#pw').inputValue(),'')
 await salary.fill('260')
 await panel.locator('[data-issue]').filter({hasText:'期望日薪'}).getByLabel('记住',{exact:true}).check()
 await btn('确认并继续').click()
 await job.waitForFunction(()=>document.querySelector('#salary').value==='260')
 await panel.waitForTimeout(300)
 assert.equal(await job.evaluate(()=>document.body.dataset.sent),undefined)
 await job.reload()
 await panel.waitForTimeout(550)
 await btn('一键填写').click()
 await job.waitForFunction(()=>document.querySelector('#salary').value==='260')
 await job.goto(host+'/auto')
 await panel.waitForTimeout(550)
 await btn('一键填写').click()
 await job.waitForURL(host+'/confirm')
 await job.waitForFunction(()=>document.querySelector('#school').value==='明川大学')
 await panel.getByText(/已到提交页/).waitFor()
 assert.equal(await job.evaluate(()=>document.body.dataset.sent),undefined)
 await shot('final')
 await options.screenshot({path:join(work,'history.png')})
 await job.goto(host+'/file')
 await panel.waitForTimeout(650)
 await btn('使用').click()
 await job.waitForFunction(()=>document.querySelector('#resume').files.length===1)
 assert.equal(await job.locator('#resume').evaluate(async el=>el.files[0].text()),'%PDF-1.6 fixture bytes')
 await job.goto(host+'/single')
 await panel.waitForTimeout(650)
 await panel.getByLabel('填写范围').selectOption('group')
 await btn('一键填写').click()
 await job.waitForFunction(()=>document.querySelector('#school').value==='明川大学')
 assert.equal(await job.locator('#name').inputValue(),'')
 await btn('重新填写').waitFor()
 await job.locator('#alias').focus()
 await job.locator('#alias').dispatchEvent('contextmenu')
 // Simulate the browser menu's signal, then operate the actual side panel and content script.
 await sw.evaluate(async()=>{
   const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
   await chrome.runtime.sendMessage({event:'choose',tab:tab.id}).catch(()=>{})
 })
 await panel.getByLabel('选择对应字段').selectOption({label:'基本信息 › 姓名'})
 await btn('确认填写').click()
 await job.waitForFunction(()=>document.querySelector('#alias').value==='顾小样')
 await btn('撤销').click()
 await job.waitForFunction(()=>document.querySelector('#alias').value==='')
 assert.equal(await options.locator('tbody tr').count(),1)
 console.log('PASS local attachment, selected group, context field and undo')
 await job.goto(host+'/resume#/candidateHome/resume')
 await checkResume(job,panel)
 assert.equal(await options.locator('tbody tr').count(),1)
 assert.deepEqual(errors,[])
 console.log('PASS conflict, repeated experience, undo, navigation, manual submission, stable URL, history dedupe, mappings, opt-in, consent')
} catch(e){
 if(panel)console.error(await panel.locator('body').innerText({timeout:1200}).catch(()=>'-'))
 if(job)console.error('page',job.url())
 if(panel)await panel.screenshot({path:join(work,'failure.png'),fullPage:true}).catch(()=>{})
 throw e
}finally{await ctx?.close();server.close()}
