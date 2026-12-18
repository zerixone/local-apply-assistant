import {chromium} from 'playwright'
// Run against an unpacked WXT build. Only an isolated test profile is touched.
import assert from 'node:assert/strict'
import path from 'node:path'
import { mkdirSync, readFileSync, mkdtempSync } from 'node:fs'
import { createRequire } from 'node:module'

const dir = path.resolve(process.env.EXTENSION_DIR || '.output/chrome-mv3')
const manifest = JSON.parse(readFileSync(path.join(dir,'manifest.json'),'utf8'))
const tmp = path.resolve('tmp')
mkdirSync(tmp, {recursive:true})
const work = mkdtempSync(path.join(tmp,'management-'))
for (const name of ['TEMP','TMP','TMPDIR','LOCALAPPDATA','APPDATA','USERPROFILE','HOME']) process.env[name]=work
const local = createRequire(import.meta.url)
const JSZip = createRequire(local.resolve('mammoth'))('jszip')

const fixture = {
  基本信息: {姓名:'顾小样',现居城市:'北京'},
  联系方式: {邮箱:'demo@example.com'},
  教育经历: [{学校:'明川大学',学历:'本科',专业:'通信工程',入学时间:'2023-09',毕业时间:'2027-06'}],
  求职意向: {意向岗位:'硬件工程师实习生'},
  实习安排: {每周实习天数:'5',可实习时长:'6',最早到岗日期:'2027-01-10'},
  项目经历: [
    {项目名称:'教学机器人',开始时间:'2025-06',结束时间:'2026-06',项目描述:'完成主控板设计与电机驱动测试。'},
    {项目名称:'智能车控制系统',开始时间:'2024-10',结束时间:'2024-12',项目描述:'设计传感器电路，完成 PCB 布局与整车联调。'},
  ],
  竞赛与获奖: [
    {奖项名称:'机器人技能赛冠军',比赛名称:'明川大学机器人挑战赛',奖项等级:'冠军'},
    {奖项名称:'校级优秀学生奖'},
  ],
}

async function syntheticDocx() {
  // Construct a minimal Word package with no linked or externally hosted resources.
  const pack = new JSZip()
  pack.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
  pack.file('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
  const lines = ['姓名：顾小样','现居城市：杭州','实习经历','辰光科技','2026.7-2026.9','硬件工程师','负责原理图设计与测试。']
  const xml=lines.map(line=>'<w:p><w:r><w:t>'+line+'</w:t></w:r></w:p>').join('')
  pack.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+xml+'</w:body></w:document>')
  return pack.generateAsync({type:'nodebuffer'})
}

console.log('Management artifacts:',work)
const browser = await chromium.launchPersistentContext(path.join(work,'profile'),{
  channel:'chromium', headless:true, locale:'zh-CN', viewport:{width:1440,height:920},
  acceptDownloads:true,downloadsPath:path.join(work,'downloads'),
  args:['--disable-extensions-except='+dir,'--load-extension='+dir,'--disable-background-networking','--no-first-run'],
})
try {
  const sw = browser.serviceWorkers().find(w=>w.url().startsWith('chrome-extension://'))
    ?? await browser.waitForEvent('serviceworker',{timeout:10000,predicate:w=>w.url().startsWith('chrome-extension://')})
  const id = new URL(sw.url()).host
  const page = browser.pages()[0] || await browser.newPage()
  const errors = []
  const dialogs = []
  const external = []
  page.setDefaultTimeout(8500)
  page.on('pageerror',error => { errors.push(error.message); console.error(error) })
  page.on('console',msg => { if(msg.type()==='error')console.error(msg.text()) })
  page.on('dialog',async dialog => {
    dialogs.push(dialog.message())
    await dialog.accept()
  })
  page.on('request',request=>{if(/^https?:/.test(request.url()))external.push(request.url())})
  await browser.route(/^https?:/,route=>route.abort())
  const btn = name=>page.getByRole('button',{name,exact:true})
  const click = name=>btn(name).click()
  const label = name=>page.getByLabel(name,{exact:true})
  const wait = text=>page.getByText(text,{exact:true}).first().waitFor()
  const shot = async name=>{
    await page.mouse.move(0,0)
    if (process.env.CLEAN_SHOTS) await page.locator('.toast').waitFor({state:'hidden'})
    await page.screenshot({path:path.join(work,name+'.png'),animations:'disabled',fullPage:true})
    const overflow = await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth + 2)
    assert.equal(overflow,false,name+' has horizontal page overflow')
  }
  async function upload(name, mimeType, buffer, button='导入简历') {
    const pending=page.waitForEvent('filechooser')
    await click(button)
    await (await pending).setFiles({name,mimeType,buffer})
  }
  async function exported(button) {
    const pending=page.waitForEvent('download')
    await click(button)
    const download=await pending
    const to = path.join(work,download.suggestedFilename())
    await download.saveAs(to)
    return JSON.parse(readFileSync(to,'utf8'))
  }
  // The input file is real PDF bytes printed from a local, synthetic document.
  await page.setContent('<style>body{font-family:"Microsoft YaHei",sans-serif;margin:42px}h2{color:#0065da;border-bottom:1px solid;padding-bottom:7px}</style><h1>顾小样</h1><p>现居城市：北京</p><h2>教育背景</h2><p>明川大学 通信工程 本科 2023.09-2027.06</p><h2>实习经历</h2><p>远川科技 2025.7-2025.9</p><p>硬件工程师</p><p>负责电源原理图设计与测试。</p>')
  const pdf=await page.pdf({format:'A4'})
  const options = manifest.options_ui?.page || manifest.options_page || 'options.html'
  await page.goto(new URL(options,'chrome-extension://'+id+'/').href)
  try {
    await wait('添加第一份简历')
    await shot('01-empty')
    await upload('sample.json','application/json',Buffer.from(JSON.stringify(fixture)))
    await wait('顾小样')
    await wait('智能车控制系统')
    const awardTitles=['明川大学机器人挑战赛 · 机器人技能赛冠军','校级优秀学生奖']
    const awards=page.locator('.p-block').filter({has:page.getByRole('heading',{name:'竞赛与获奖'})})
    assert.deepEqual(await awards.locator('.p-detail strong').allTextContents(),awardTitles)
    await shot('02-resume')
    const projectSort=page.locator('.p-block').filter({has:page.getByRole('heading',{name:'项目经历'})}).locator('.p-sort').last()
    await projectSort.hover()
    await projectSort.getByRole('button',{name:'上移'}).click()
    await page.waitForFunction(()=>document.querySelector('.p-sort')?.closest('.p-experience')?.textContent.includes('智能车'))
    await click('新建方案')
    await label('方案名称').fill('硬件岗简历')
    await page.getByText('设为默认方案').click()
    await click('创建方案')
    await wait('硬件岗简历')
    await click('个人信息库')
    await click('更多')
    await click('竞赛与获奖')
    await label('比赛名称').first().waitFor()
    assert.deepEqual(await page.locator('.p-entry .p-expand').allTextContents(),awardTitles.map((title,i)=>`${i+1}. ${title}`))
    assert.deepEqual((await page.locator('.p-entry').first().locator('.p-field label').allTextContents()).slice(0,2),['比赛名称','奖项名称'])
    await shot('03-awards')
    await click('实习安排')
    assert.equal(await label('每周实习天数').inputValue(),'5')
    await label('可实习时长').fill('4')
    await click('保存修改')
    await shot('03-profile')
    await page.reload()
    await click('实习安排')
    assert.equal(await label('可实习时长').inputValue(),'4')
    const backup=await exported('导出 JSON')
    assert.equal(backup.profile.实习安排[0].fields.可实习时长,'4')
    assert.equal(backup.plans.find(p=>p.id===backup.active)?.name,'硬件岗简历')
    assert.equal(backup.plans[0].order.项目经历[0],backup.profile.项目经历[1].id)
    console.log('OK: JSON import/export, persistent profile, reorder, plans')
    await click('简历管理')
    await upload('sample.pdf','application/pdf',pdf)
    await wait('本地解析完成')
    await page.locator('.imp-line[title*="远川科技"]').first().click()
    assert.equal(await label('公司名称').first().inputValue(),'远川科技')
    await page.waitForFunction(()=>document.querySelector('.imp-paper canvas')?.width>500)
    await shot('04-pdf')
    await click('确认并导入')
    await page.locator('.p-file').filter({hasText:'sample.pdf'}).first().waitFor()
    await wait('sample.pdf')
    await wait('远川科技')
    console.log('OK: PDF upload, preview, linked source, confirmed import and attachment binding')
    await upload('sample.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document',await syntheticDocx())
    await wait('本地解析完成')
    await page.locator('.imp-line[title*="辰光科技"]').first().click()
    assert.equal(await label('公司名称').first().inputValue(),'辰光科技')
    await shot('05-docx')
    await click('确认并导入')
    await page.locator('.p-file').filter({hasText:'sample.docx'}).first().waitFor()
    await wait('辰光科技')
    await wait('sample.docx')
    await shot('05-resume-with-files')
    await click('个人信息库')
    assert.equal(await label('现居城市').inputValue(),'北京')
    await click('更多')
    await click('附件资料')
    await wait('sample.pdf')
    await wait('sample.docx')
    console.log('OK: DOCX, preserving existing fields, attachments')
    await click('字段记忆')
    await click('新增规则')
    await page.getByPlaceholder('例如 第一主修学科').fill('第一主修学科')
    await page.locator('.dialog select').first().selectOption({label:'教育经历'})
    await page.locator('.dialog select').last().selectOption({label:'专业'})
    await page.getByPlaceholder('jobs.example.com').fill('jobs.example.com')
    await click('保存规则')
    await page.locator('tbody').getByText('jobs.example.com',{exact:true}).waitFor()
    await shot('06-rules')
    const rules = await exported('导出规则')
    assert.equal(rules[0].field,'专业')
    assert.equal(rules[0].site,'jobs.example.com')
    assert.ok(!JSON.stringify(rules).includes('顾小样'))
    await click('删除规则')
    await wait('还没有字段记忆')
    await page.locator('.desk input[type="file"]').setInputFiles({
      name:'rules.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(rules)),
    })
    await page.locator('tbody').getByText('jobs.example.com',{exact:true}).waitFor()
    await click('投递历史')
    await wait('还没有投递记录')
    assert.deepEqual((await page.locator('thead th').allTextContents()).map(s=>s.replace(/[↑↓]/g,'').trim()),['公司名称','投递岗位','投递时间','公司网址'])
    await shot('07-history')
    const historyRows=page.locator('tbody tr')
    const submitSite=async(url,company='',role='')=>{
      await click('手动添加')
      await label('公司网址').fill(url)
      if(company)await label('公司名称').fill(company)
      if(role)await label('投递岗位').fill(role)
      await label('投递时间').fill('2025-07-05T10:20')
      await click('保存记录')
    }
    await click('手动添加')
    assert.ok(await label('投递时间').inputValue())
    await label('公司网址').fill('javascript:alert(0)')
    await click('保存记录')
    await page.getByRole('alert').waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({state:'hidden'})
    assert.equal(await historyRows.count(),0)
    await click('手动添加')
    await label('公司网址').fill('careers.example.net/portal/#/applications')
    await click('保存记录')
    await wait('careers.example.net')
    await submitSite('jobs.example.org/apply?utm_source=old&jobId=401&token=removed#/candidateHome/applications','星屿电子','硬件实习生')
    await wait('星屿电子')
    const link=historyRows.filter({hasText:'星屿电子'}).getByRole('link')
    assert.equal(await link.getAttribute('href'),'https://jobs.example.org/apply?jobId=401#/candidateHome/applications')
    assert.equal(await link.getAttribute('target'),'_blank')
    await submitSite('join.example.net','远川科技','嵌入式实习生')
    await wait('远川科技')
    assert.equal(await historyRows.count(),3)
    await submitSite('join.example.net','远川科技','嵌入式实习生')
    await page.getByRole('alert').waitFor()
    await click('取消')
    await page.reload()
    await wait('星屿电子')
    assert.equal(await historyRows.count(),3)
    await label('搜索').fill('jobs.example.org')
    assert.equal(await historyRows.count(),1)
    const downloadRequest=page.waitForEvent('download')
    await click('导出 CSV')
    const historyFile=await downloadRequest
    const csv=readFileSync(await historyFile.path(),'utf8')
    assert.match(csv,/星屿电子/)
    assert.match(csv,/2025.*10:20/)
    assert.ok(!/removed|远川科技/.test(csv))
    await click('重置')
    await shot('07-history-added')
    await click('手动添加')
    await label('公司网址').fill('campus.example.com/#/applications')
    await shot('07-history-dialog')
    await click('取消')
    await label('起始日期').fill('2025-07-05')
    await label('结束日期').fill('2025-07-05')
    assert.equal(await historyRows.count(),2)
    await historyRows.filter({hasText:'远川科技'}).getByRole('button',{name:'删除记录'}).click()
    await page.getByText('远川科技',{exact:true}).waitFor({state:'hidden'})
    assert.equal(await historyRows.count(),1)
    await click('重置')
    assert.equal(await historyRows.count(),2)
    console.log('OK: manual site, link safety, search, local dates, deduplication, persistence, filtered CSV, deletion')
    await click('插件设置')
    const advance=page.getByRole('switch',{name:'自动进入下一页'})
    assert.equal(await advance.getAttribute('aria-checked'),'true')
    await advance.click()
    await page.locator('[aria-label="自动进入下一页"][aria-checked=false]').waitFor()
    await page.reload()
    assert.equal(await advance.getAttribute('aria-checked'),'false')
    await click('恢复默认')
    await page.locator('[aria-label="自动进入下一页"][aria-checked=true]').waitFor()
    await shot('08-settings')
    await click('简历管理')
    await page.setViewportSize({width:1024,height:768})
    await shot('09-smaller')
    assert.equal(errors.length,0,errors.join('; '))
    assert.deepEqual(external,[])
    console.log('OK: mappings, 4-column history, settings, responsive view, no page errors or network requests')
  } catch(error) {
    console.error('Synthetic page state:',(await page.locator('body').innerText()).slice(-1000))
    console.error('Dialogs:',dialogs)
    await page.screenshot({path:path.join(work,'failure.png'),fullPage:true})
    throw error
  }
} finally {
  await browser.close()
}
