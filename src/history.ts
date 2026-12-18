// Manually added links may point at another employer or a hash-routed recruitment site.
// Never open a page or fetch its metadata while parsing a pasted address.
function cleanParams(params:URLSearchParams){
  for(const key of new Set(params.keys())){
    const name=key.toLowerCase().replace(/[^a-z0-9]/g,'')
    const privateKey=/token|password|passwd|secret|session|cookie|credential|authorization|signature|apikey|accesskey|nonce|ticket|captcha|verifycode|authcode|openid|unionid/.test(name) ||
      /^(?:code|auth|oauth|state|key|pwd|jwt|sso|sign|sid|uid|userid|candidateid|applicantid|email|phone|mobile|tel|otp|smscode)$/.test(name)
    const tracking=/^(?:utm|tracking|trackid|traceid|clickid|gclid|fbclid|msclkid|spm|bdvid|campaign)/.test(name) ||
      /^(?:ref|referrer|referer|source|from|channel|via)$/.test(name)
    const redirect=/^(?:redirect|callback|returnurl|returnto|nexturl|targeturl|continueurl|goto)/.test(name)
    if(privateKey||tracking||redirect||params.getAll(key).some(v=>
      /^\s*(?:javascript|data|file|vbscript):/i.test(v) ||
      /[?&#](?:[\w-]*token|password|secret|session|ticket|code)=/i.test(v)
    ))params.delete(key)
  }
}

export function historyUrl(raw:string):string{
  const invalid=()=>new Error('请输入有效的招聘网址，例如 jobs.example.com')
  const text=raw.trim().replaceAll('\\&','&')
  if(!text||/[\s\\<>"\u0000-\u001f\u007f]/.test(text))throw invalid()
  const address=/^https?:\/\//i.test(text)?text:text.startsWith('//')?'https:'+text:'https://'+text
  const authority=address.slice(address.indexOf('://')+3).split(/[/?#]/,1)[0]
  if(!authority||authority.includes('@')||authority.endsWith(':'))throw invalid()
  let url:URL
  try{url=new URL(address)}catch{throw invalid()}
  if(!/^https?:$/.test(url.protocol)||url.username||url.password)throw invalid()
  const host=url.hostname.replace(/\.$/,'')
  const labels=host.split('.')
  if(host.length>253||labels.length<2||labels.some(part=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))||
    !/^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(labels.at(-1)!))throw invalid()
  url.hostname=host
  cleanParams(url.searchParams)
  const fragment=url.hash.slice(1)
  const index=fragment.indexOf('?')
  if(index>=0){
    const route=fragment.slice(0,index)
    const query=new URLSearchParams(fragment.slice(index+1))
    cleanParams(query)
    url.hash=route+(query.size?'?'+query.toString():'')
  }else if(fragment.includes('=')){
    // OAuth callbacks may carry credentials directly in the fragment.
    url.hash=''
  }
  return url.href
}
