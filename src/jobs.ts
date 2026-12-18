/** Content-script only: read public job metadata. Never use applicant input values for history. */
const clean=(s: unknown)=>typeof s==='string'?s.replace(/[\s\u200b]+/g,' ').trim():''
const text=(el:Element|null)=>clean(el && ((el as HTMLElement).innerText || el.textContent))
function visible(el:Element){
  if(!el.isConnected||el.closest('template,script,style,noscript,[hidden],[inert],[aria-hidden=true],dialog:not([open])'))return false
  for(let p:Element|null=el;p;p=p.parentElement){
    const css=p.ownerDocument.defaultView?.getComputedStyle(p)
    if(css&&(css.display==='none'||css.visibility==='hidden'||css.visibility==='collapse'||css.opacity==='0'))return false
  }
  return true
}

const actionSelector='button,[role=button],input[type=submit],input[type=button],a[href]'
const submitLabel=/^(?:提交(?:申请|网申|简历|应聘申请|求职申请|职位申请|岗位申请)?|(?:确认|确定|立即|正式)?(?:投递|申请|应聘)(?:简历|职位|该职位|岗位|该岗位|该职务)?|(?:确认|确定|立即|正式|最终)提交(?:申请|网申|简历)?|submit(?: (?:my |your )?(?:job )?application)?|apply(?: now| for (?:this )?(?:job|position))?|send (?:my |your )?application)$/i

/** The caller additionally requires a trusted interaction and an independent subsequent success signal. */
export function isSubmitTarget(el:Element):boolean {
  const target=el.closest(actionSelector)
  if(!target||!visible(target)||target.matches(':disabled,[aria-disabled=true]'))return false
  const label=target.tagName==='INPUT'?clean(target.getAttribute('value')):text(target)
  const title=(label || clean(target.getAttribute('aria-label')) || clean(target.getAttribute('title'))).replace(/[!！»›→]+$/,'').trim()
  return submitLabel.test(title)
}

const successPatterns=[
  /^(?:该|本次)?(?:职位|岗位|求职|应聘|网申)?(?:申请|简历|投递|网申|应聘)(?:已|已经)?(?:提交|投递|申请)?成功(?=$|[\s!！,，。;；.])/i,
  /^(?:申请|简历|网申)(?:已|已经)(?:成功)?(?:提交|投递)(?:成功)?(?=$|[\s!！,，。;；.])/i,
  /^(?:已|已经)?成功(?:投递|申请)(?:了)?(?:简历|申请|网申|该职位|该岗位|职位|岗位)?(?=$|[\s!！,，。;；.])/i,
  /^(?:已|已经)?成功提交(?:了)?(?:简历|申请|网申|求职申请)(?=$|[\s!！,，。;；.])/i,
  /^(?:已|已经)收到(?:你|您)的(?:简历|申请)(?=$|[\s!！,，。;；.])/i,
  /^(?:your )?(?:job )?application (?:has been |was )?(?:successfully )?(?:submitted|received)(?: successfully)?(?=$|[\s!！,，。;；.])/i,
]
const noSuccess=/(?:未|尚未|没有|无法|并非|并未|不代表|如果|若|是否|如何|怎么|当您|一旦|若您|取消|失败|错误|撤销|退回|不成功|未成功|示例|提示语|help|faq|failed|unsuccessful|not submitted|not successful|error)/i

/** Check short rendered success statements only; labels, buttons and source templates are not confirmations. */
export function submissionSucceeded():boolean {
  const nodes=document.querySelectorAll('main, section, h1,h2,h3,h4,h5,h6,[role=heading],[role=status],[role=alert],.alert,.toast,[class*="success" i],p,strong,span,div')
  for(const el of nodes){
    const raw=clean(el.textContent)
    if(!raw||raw.length>110||!/(成功|已(?:经)?(?:提交|投递|收到)|application)/i.test(raw))continue
    if(el.closest(actionSelector+',label,textarea,select,[contenteditable],aside,footer,nav,details,article.faq,.faq,.help')||!visible(el))continue
    const s=text(el)
    if(!s||noSuccess.test(s))continue
    const message=s.replace(/^(?:恭喜[你您]?|感谢[你您]?的?(?:投递|申请|应聘))[!！,，。\s]*/,'').replace(/^[你您]的?/,'')
    if(successPatterns.some(re=>re.test(message)))return true
    // A generic “提交成功” on its own is not evidence of an application.
    if(/^提交成功[!！。]*$/.test(s)&&/(?:查看(?:申请|投递)进度|我的(?:投递|申请)|简历已收到)/.test(text(el.parentElement)))return true
  }
  return false
}

type Details={company:string;position:string;url:string}
const unusable=/[\r\n@<>]|https?:\/\/|(?:1[3-9]\d{9})|验证码|投递成功|申请成功|提交成功|申请进度|我的投递|我的申请|登录|注册|个人信息|个人中心|申请提交|投递记录|简历详情|简历信息|基本信息|填写简历|在线申请|职位申请|网申助手|教育经历|工作经历|确认信息|(?:提交|投递)简历|简历填写|求职申请|完善简历|校招系统|申请表|申请记录|招聘官网首页|密码|职位列表|招聘平台|^\d+$|^(?:职位|岗位|公司|详情|校园招聘|社会招聘|招聘|实习招聘|岗位详情|职位详情|招聘官网|校招|社招|招聘系统|首页|申请|投递|应聘|招聘门户|申请职位|确认提交|careers?|jobs?|job details?|apply|application|success|left|right|top|bottom|center|relative|absolute|undefined|null|moka|beisen|北森)$/i
function valid(s:unknown) {
  const value=clean(s)
  return value.length>=2&&value.length<=90&&!unusable.test(value)?value:''
}
function company(s:unknown){
  return valid(clean(s).replace(/^(?:公司名称|招聘单位|企业名称|公司)\s*[:：]\s*/,'').replace(/(?:校园招聘|实习招聘|社会招聘|人才招聘|加入我们|招聘官网|招聘门户|官方招聘|招聘|校招|社招|careers)\s*$/i,'').replace(/[ -]+$/,''))
}
function position(s:unknown){
  const value=clean(s).replace(/^(?:岗位名称|职位名称|应聘岗位|应聘职位|申请职位|申请岗位|职位|岗位)\s*[:：]\s*/,'')
  return valid(value)
}

/** Read one JobPosting only. Listing pages commonly supply many postings with unrelated identities. */
function posting():Details|undefined {
  const result:Details[]=[]
  function inspect(v:any,depth=0) {
    if(!v||depth>6)return
    if(Array.isArray(v)){for(const child of v)inspect(child,depth+1);return}
    if(typeof v!=='object')return
    const types=Array.isArray(v['@type'])?v['@type']:[v['@type']]
    if(types.some((type:unknown)=>/(^|[\/#])JobPosting$/i.test(clean(type)))){
      const org=Array.isArray(v.hiringOrganization)?v.hiringOrganization[0]:v.hiringOrganization
      result.push({company:company(org?.name||org?.legalName||org),position:position(v.title||v.name),url:clean(v.url)})
    }
    inspect(v['@graph'],depth+1)
    inspect(v.mainEntity,depth+1)
  }
  for(const script of document.querySelectorAll('script[type="application/ld+json"]')){
    const source=script.textContent||''
    if(source.length>800000)continue
    try{inspect(JSON.parse(source))}catch{/* Invalid markup should not break on-page detection. */}
  }
  return result.length===1?result[0]:undefined
}

function first(selectors:string[],parse:(s:unknown)=>string){
  for(const selector of selectors) {
    const found=new Set<string>()
    for(const e of document.querySelectorAll(selector)){
      if(e.closest('label,textarea,select,[contenteditable],.experience-list,.resume-item'))continue
      if(e.tagName!=='META'&&!visible(e))continue
      const s=parse(e.getAttribute('data-company-name')||e.getAttribute('data-company')||
        e.getAttribute('data-job-title')||e.getAttribute('data-position')||e.getAttribute('content')||text(e))
      if(s)found.add(s)
    }
    if(found.size===1)return found.values().next().value!
    if(found.size>1)break
  }
  return ''
}
const jobWord=/实习|工程师|开发|运营|产品|经理|测试|分析师|专员|研究员|助理|顾问|设计师|intern|engineer|developer/i
function fromTitle(){
  const title=document.title
  const parts=title.split(/\s*[|｜—–·_]+\s*|\s+-\s+|(?<=[\u3400-\u9fff])-(?=[\u3400-\u9fff])/).map(clean).filter(Boolean)
  const role=parts.find(p=>jobWord.test(p)&&!/(?:招聘|公司|careers?)$/i.test(p))
  const org=parts.find(p=>p!==role&&/(?:公司|企业|科技|集团|电子|招聘|校招|社招|careers?)$/i.test(p)&&company(p))
  return {company:company(org),position:position(role)}
}

const appLink=/(?:我的(?:申请|投递|应聘)|(?:申请|投递|招聘|应聘)(?:记录|进度|状态)|my\s*applications?|application\s*(?:status|history)|candidate\s*applications?|my\s*jobs|my\s*apply|mydeliver|applylist|mydelivery|myrecruit)/i
const centerLink=/(?:个人中心|用户中心|我的简历|个人主页|候选人中心|personal\s*(?:center|centre)|user\s*center|candidate\s*(?:center|home)|my\s*(?:profile|resume|account)|profile)/i
const detailLink=/(?:职位详情|岗位详情|job\s*details?|position\s*details?)/i
const danger=/login|logout|sign[-_]?in|sign[-_]?out|sso|oauth|callback|auth|access|token|passwd|password|nonce|session|secret|jwt|redirect|credential|ticket|verify|code=|invite|(?:^|\/)(?:submit|applynow|save|delete|cancel|withdraw|confirm|send|pay|action)(?:[/.]|$)|[\\@%?#]|\.{2}/i
function route(path:string,allowIdentity:boolean){
  // Reject opaque path components, redirects and encoded separators rather than persisting them.
  if(/%2f|%5c|%25/i.test(path))return ''
  const decoded=decodeURIComponent(path)
  if(decoded.length>190||!decoded.startsWith('/')||decoded.includes('//')||danger.test(decoded))return ''
  for(const segment of decoded.split('/')){
    if(!segment)continue
    if(!/^[\p{L}\p{N}._~-]{1,48}$/u.test(segment))return ''
    if(/(?:^[a-z0-9]{8}-[a-z0-9-]{20,}$|(?:^|[-_])(?:uid|sid|auth|token|key|cookie|jwt|session|code|pwd|user)[-_][a-z0-9]{4,})/i.test(segment))return ''
    if(/^[\da-f]{20,}$/i.test(segment)||/^(?:[A-Za-z\d_-]{24,}|\d+)$/.test(segment)&&!(allowIdentity&&/^\d{1,20}$/.test(segment)))return ''
  }
  return decoded
}

/** Keep paths only. The sole retained query keys are short numeric public job identifiers. */
function stableLink(href:string,label='',hint=0) {
  if(!href||href.startsWith('#')&&!href.startsWith('#/'))return
  try {
    const u=new URL(href,document.baseURI)
    if(!/^https?:$/.test(u.protocol)||u.origin!==location.origin||u.username||u.password)return
    const fragment=u.hash.startsWith('#/')?u.hash.slice(1).split('?')[0]:''
    const path=(fragment||u.pathname).toLowerCase()
    const jobRoute=/(?:^|\/)(?:job|jobs|position|positions|post|vacancy|jobdetail|positiondetail|job-detail|position-detail)(?:\/[^/]+|\.html?)\/?$/.test(path)
    const compact=path.replace(/[-_/]/g,'')
    const hasId=Array.from(u.searchParams).some(([k,v])=>/^(?:jobid|positionid|postid|recruitid)$/i.test(k)&&/^\d{1,20}$/.test(v))
    let rank=hint
    if(appLink.test(label)||appLink.test(compact)||/(?:^|\/)(?:applications|application-status|application-list|deliveries|my-applications)\/?$/i.test(path))rank=4
    else if(centerLink.test(label)||centerLink.test(compact))rank=3
    else if(detailLink.test(label)||jobRoute||hasId)rank=2
    if(!rank)return
    if(rank>=3&&!fragment&&u.pathname==='/'&&u.search)return
    if(rank===2&&/\/(?:success|result|apply|form|application)(?:\/|$|\.html?)/i.test(path))return
    if(!route(u.pathname,rank===2)||fragment&&!route(fragment,rank===2))return
    const out=new URL(u.origin+u.pathname)
    if(rank===2){
      for(const [k,v] of u.searchParams) {
        if((/^(?:jobid|positionid|postid|recruitid)$/i.test(k)||jobRoute&&k==='id')&&/^\d{1,20}$/.test(v))out.searchParams.set(k,v)
      }
    }
    out.hash=fragment
    return {url:out.href,rank}
  }catch{return}
}

export function jobInfo():Details & {rank:number} {
  const job=posting()
  const hints=fromTitle()
  const org=job?.company || first([
    '[data-company-name]','[data-company]','[itemprop=hiringOrganization] [itemprop=name]',
    '[itemprop=hiringOrganization]','.job-company-name,.company-name,.companyName,.company_name,.employer-name,.company-title',
    'meta[name=company]'],company) || hints.company || first(['meta[property="og:site_name"]'],company)
  const role=job?.position || first([
    '[data-job-title]','[data-position]','[itemtype*="JobPosting"] [itemprop=title]',
    '.job-title,.position-title,.job-name,.position-name,.jobTitle,.jobName,.positionName,.post-name,.job_name',
    'meta[name=position]'],position) || hints.position || first(['h1'],s=>jobWord.test(clean(s))?position(s):'')
  let best={url:location.origin+'/',rank:1}
  const consider=(href:string,label='',rank=0)=>{
    const result=stableLink(href,label,rank)
    if(result&&result.rank>best.rank)best=result
  }
  for(const el of document.querySelectorAll<HTMLAnchorElement>('a[href]')){
    const label=text(el)||clean(el.getAttribute('aria-label'))||clean(el.getAttribute('title'))
    if(label.length<=48&&!/删除|清除|撤销|取消|退出|注销|修改密码|退出登录|unsubscribe|remove|cancel|delete/i.test(label)&&
       (appLink.test(label)||centerLink.test(label)||detailLink.test(label))&&visible(el))consider(el.getAttribute('href')||'',label)
  }
  if(job?.url)consider(job.url,'',2)
  consider(document.querySelector<HTMLLinkElement>('link[rel=canonical]')?.href||'')
  consider(location.href)
  return {company:org,position:role,...best}
}
