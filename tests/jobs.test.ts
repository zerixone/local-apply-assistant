// @vitest-environment jsdom
import {describe,it,expect,beforeEach} from 'vitest'
import {jobInfo,isSubmitTarget,submissionSucceeded} from '../src/jobs'
beforeEach(()=>{
  document.head.innerHTML=''
  document.body.innerHTML=''
  history.replaceState(null,'','/')
})
const anchor=(label:string,url:string)=>{
  const a=document.createElement('a')
  a.textContent=label
  a.setAttribute('href',url)
  document.body.append(a)
  return a
}
describe('职位元数据与稳定链接',()=>{
  it('优先采用独立的 JobPosting，清理查询参数',()=>{
    document.head.innerHTML='<script type="application/ld+json">{invalid}</script>'
    const script=document.createElement('script')
    script.type='application/ld+json'
    script.textContent=JSON.stringify({'@graph':[{'@type':'Organization'},{'@type':'JobPosting',title:'嵌入式开发实习生',hiringOrganization:{name:'星屿智造'},url:'/jobs/detail?id=42&token=test&channel=mail#secret'}]})
    document.head.append(script)
    document.body.innerHTML='<h1>硬件工程师实习生</h1><p class="company-name">云帆电子</p>'
    expect(jobInfo()).toEqual({company:'星屿智造',position:'嵌入式开发实习生',url:location.origin+'/jobs/detail?id=42',rank:2})
  })
  it('从页面标题栏获取公司与岗位，链接以投递页优先',()=>{
    history.replaceState(null,'','/job/123?sso_token=bad')
    document.body.innerHTML='<h1>硬件工程师实习生</h1><p class="company-name">云帆电子</p>'
    expect(jobInfo()).toEqual({company:'云帆电子',position:'硬件工程师实习生',url:location.origin+'/job/123',rank:2})
    anchor('个人中心','/profile?userid=friend')
    expect(jobInfo().rank).toBe(3)
    anchor('我的投递','/center/applications?token=abc')
    expect(jobInfo()).toMatchObject({rank:4,url:location.origin+'/center/applications'})
  })
  it('识别校园招聘标题和本地哈希路由',()=>{
    document.title='通信工程实习生 - 森合通信校园招聘'
    anchor('申请进度','/#/my/applications?ticket=secret')
    expect(jobInfo()).toEqual({company:'森合通信',position:'通信工程实习生',rank:4,url:location.origin+'/#/my/applications'})
  })
  it('绝不保存跨站、标识串、临时凭据、特殊协议或会产生操作的链接',()=>{
    history.replaceState(null,'','/apply?token=bad')
    for(const href of ['javascript:void(0)','//careers.example.org','data:text/plain,abc','/token/abc','/callback?x#malformed','/my/uid-alice','/my/00000000-0000-4000-a000-000000000000','/auth/code','/withdraw','/my/123456','/personal/abc%40test','/#/my/token/abc','/app/%2fscript','/user/abcdefghijklmnopqrstuvwxyz123456789','http://guest:pw@'+location.host+'/center'])anchor('我的申请',href)
    expect(jobInfo()).toMatchObject({rank:1,url:location.origin+'/'})
  })
  it('拒绝从简历输入框、申请成功标题或列表中的多个职位推断公司和岗位',()=>{
    document.body.innerHTML='<input name=company value="候选人的实习单位"><h1>投递成功</h1><label>实习经历<div class="company-name">旧单位</div></label><span class="job-name">岗位一</span><span class="job-name">岗位二</span>'
    expect(jobInfo()).toMatchObject({company:'',position:''})
  })
})
describe('投递确认',()=>{
  it.each(['投递成功','简历投递成功！','您的申请已提交','您的简历已成功投递','已经收到您的申请','恭喜您，已成功申请该职位！','恭喜你，申请成功！','Your application was submitted successfully.'])('识别明确的成功状态 %s',s=>{
    document.body.innerHTML='<h1>'+s+'</h1>'
    expect(submissionSucceeded()).toBe(true)
  })
  it('过滤页面隐藏文案和帮助区内容',()=>{
    document.body.innerHTML='<div hidden><h1>投递成功</h1></div><div style="display:none"><p>申请成功</p></div><details><summary>如何确认投递成功</summary><p>投递成功</p></details><script>投递成功</script><button>投递成功</button>'
    expect(submissionSucceeded()).toBe(false)
  })
  it.each(['提交成功','已成功提交','投递失败','申请未成功','申请已取消','简历上传成功','是否申请成功？','如果申请成功将收到通知','投递成功后无法修改','尚未投递','申请已提交失败'])('不误报 %s',s=>{
    document.body.innerHTML='<main><span>'+s+'</span></main>'
    expect(submissionSucceeded()).toBe(false)
  })
  it('仅接受可见且未禁用的最终操作按钮',()=>{
    document.body.innerHTML='<button><span>提交申请</span></button><input type=submit value=投递简历><button>保存并下一步</button><button disabled>申请职位</button><div>投递</div>'
    expect(isSubmitTarget(document.querySelector('span')!)).toBe(true)
    expect([...document.body.children].map(isSubmitTarget)).toEqual([true,true,false,false,false])
  })
})
