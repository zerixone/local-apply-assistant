import {describe,expect,it} from 'vitest'
import {historyUrl} from '../src/history'

describe('手动添加投递网址',()=>{
  it('补全协议并保留招聘网站的路径、岗位参数和中文域名',()=>{
    expect(historyUrl('  Jobs.Example.com:8443/open?id=105&city=SZ  ')).toBe('https://jobs.example.com:8443/open?id=105&city=SZ')
    expect(historyUrl('HTTP://JOBS.EXAMPLE.COM')).toBe('http://jobs.example.com/')
    expect(historyUrl('招聘.公司/职位')).toBe(new URL('https://招聘.公司/职位').href)
  })
  it('保留候选人中心路由和招聘站点标记',()=>{
    const link='https://jobs.example.org/social-recruitment/demo/100001?hideMokaBrand=true&customBrand=https%3A%2F%2Fcdn.example.org%2Flogo.png#/candidateHome/resume'
    expect(historyUrl(link)).toBe(link)
    expect(historyUrl(link.replace('&','\\&'))).toBe(link)
  })
  it('清理普通参数和前端路由中的令牌、来源、跳转和个人信息',()=>{
    const link='careers.example.org/list?jobId=2&access_token=a&access_token=b&UTM_Source=s&email=x&redirect_uri=bad#/my/applications?positionId=3&sessionId=q&code=x&fbclid=abc'
    expect(historyUrl(link)).toBe('https://careers.example.org/list?jobId=2#/my/applications?positionId=3')
    expect(historyUrl('example.com/#access_token=secret&expires=30')).toBe('https://example.com/')
    expect(historyUrl('example.com/#/status?to=javascript%3Aalert&user_id=5')).toBe('https://example.com/#/status')
  })
  it.each(['','无效地址','https://','https:///bad.test','http:example.org','data:text/html,hi','javascript:alert(1)',
    'file:///C:/file','chrome://extensions/','ftp://jobs.test','https://test:pass@jobs.test/','name@jobs.test',
    'https://@jobs.test','https://bad..test','https://-bad.test','https://some thing.test','https://jobs.test\\@evil.test',
    'https://jobs.test/\nclick','https://jobs.test:65536'])('拒绝无效或不安全的地址 %s',raw=>{
    expect(()=>historyUrl(raw)).toThrow(/有效的招聘网址/)
  })
})
