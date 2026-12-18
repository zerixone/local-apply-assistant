import { SCHEMA, type EngineInput } from '../model'
import {type Control, choiceText, isCombo, norm, visible} from './dom'

/** No fuzzy decision may overwrite data. Approximate matches only supply a review suggestion. */
export type Match = {
  group:string
  field:string
  score:number
  entryId?:string
  reason?:string
}
const sections:Record<string,string[]> = {
  基本信息:['基本资料','个人信息','个人资料','个人基本信息','个人基本资料','basicinfo','personalinformation'],
  联系方式:['联系信息','联系方式','contact','联系资料'],
  教育经历:['教育背景','教育信息','学习经历','学历信息','教育','学历教育','教育状况','院校信息','education','edu'],
  实习经历:['工作经历','工作经验','实习','工作实习经历','工作与实习经历','工作及实习经历','工作实习经验','实习经验','实践经历','internship','employment','workexperience'],
  项目经历:['项目经验','项目实践','项目','工程项目','project','projects','projectexperience'],
  科研经历:['科研','科研项目','研究经历','学术经历','research'],
  校园经历:['社团经历','校园实践','在校经历','校园活动','组织经历','校内经历','campus'],
  竞赛与获奖:['竞赛经历','获奖经历','比赛经历','获奖信息','获奖情况','荣誉奖项','奖项','奖励情况','荣誉奖励','awards','award'],
  语言能力:['语言水平','外语水平','外语能力','英语能力','语言成绩','languages','language'],
  专业技能:['个人技能','相关技能','技能','技能特长','技能专长','skills'],
  资格证书:['职业资格','专业证书','证书','证书信息','资格认证','certificates'],
  求职意向:['期望职位','应聘意向','求职信息','应聘信息','岗位意向','职位意向'],
  实习安排:['到岗信息','到岗安排','实习时间','可实习情况'],
}
export function groupFor(s:string) {
  const n=norm(s).replace(/^(?:第)?[一二三四五六七八九十\d]+[项段]?/,'').replace(/[一二三四五六七八九十\d+#]+$/,'')
  return Object.keys(sections).find(k=>k===n || sections[k].includes(n)) || ''
}
const aliases:Record<string,string> = {
  姓名:'名字|真实姓名|应聘者姓名|中文名|中文姓名|本人姓名|候选人姓名|姓名中文|name|fullname|usernamecn|realname|applicantname|candidatename|chinesename|cnname|user.name',
  性别:'gender|sex', 年龄:'age',出生日期:'出生年月|生日|出生时间|出生年月日|出生年份|出生年|出生月|出生日期年龄|birthday|dob|dateofbirth|bday|birthdate',
  现居城市:'现居地|现居住地|现居|现所在地|所在地|居住城市|当前所在城市|目前所在城市|所在城市|目前所在地|居住地|currentcity|residencecity',
  身份证号:'身份证号码|居民身份证号|公民身份号码|idcard|idcardnumber',
  民族:'ethnicity|nation',政治面貌:'politicalstatus|政治身份',国籍:'国籍地区|nationality',籍贯:'nativeplace',
  手机号:'联系电话|手机号码|电话|手机|移动电话|联系方式|联系手机|手机电话|联系电话手机|中国大陆手机号|本人电话|电话手机|常用手机号|电话号|手机联系方式|移动电话号码|手机号大陆|phone|tel|mobile|mobileno|mobilephone|cellphone|phonenumber|mobilenumber|telephone|telephoneNumber|telnational',
  邮箱:'邮件地址|电子邮箱|电子邮件|电子邮箱地址|电子邮件地址|联系邮箱|常用邮箱|个人邮箱|邮箱地址|email|emailaddress|mail|contactemail',
  微信:'微信号|wechat|weixin', 通讯地址:'通信地址|联系地址|邮寄地址|现居地址|现住址|详细地址|address|streetaddress',
  紧急联系人:'紧急联系人姓名|应急联系人|emergencycontact|emergencycontactname',
  紧急联系人电话:'紧急联系人手机号|紧急联系人联系方式|紧急联系人手机号码|紧急联系电话|紧急联系人联系电话|紧急联系人手机|emergencyphone|emergencycontactphone',
  个人主页:'个人网站|主页|博客|个人博客|homepage|website|personalwebsite',
  GitHub:'代码仓库|github地址|github主页|github链接|githuburl',
  学校:'院校|毕业学校|学校名称|毕业院校|院校名称|在读院校|在读学校|在读院校名称|预计毕业院校|就读院校|就读学校|毕业院校名称|院校学校|大学名称|学校全称|school|schoolname|university|universityname|institution|collegename',
  学院:'院系|院系名称|所在学院|学院名称|faculty|college',
  专业:'专业名称|所学专业|主修专业|专业全称|第一主修学科|专业方向|专业名|在读专业|就读专业|major|majorname|fieldofstudy',
  学历:'学历层次|学历级别|最高学历|学历类型|教育程度|学历名称|educationlevel|education|qualification',
  学位:'学位名称|最高学位|学位类型|degree',
  入学时间:'入学年月|入学日期|入学年份|入学年|入学月份|入学月|入校时间|入校日期|admissiondate|enrollmentdate|enrollmentyear|enrollmentmonth',
  毕业时间:'毕业日期|毕业年月|毕业年份|毕业届别|毕业年|毕业月份|毕业月|毕业届|毕业届次|离校时间|graduation|graduationdate|graduationyear|graduationmonth|gradyear',
  GPA:'绩点|平均绩点|平均学分绩点|学分绩点|平均绩点gpa|平均学分绩点gpa|gpa成绩|gpa平均绩点|gradepointaverage',
  绩点满分:'满分绩点|gpa满分|gpa总分', 专业排名:'排名|年级排名|ranking|rank', 专业人数:'专业总人数',培养方式:'学习形式|培养类型',
  公司名称:'实习单位|单位名称|工作单位|公司|最近公司|实习公司|实习公司名称|公司全称|企业名称|所在公司|单位|用人单位|company|companyname|employer|employername',
  岗位:'职位|职务名称|担任职位|担任职务|职位名称|实习岗位|实习职位|岗位名称|岗位职责名称|jobtitle|position|jobname',
  部门:'实习部门|所属部门|任职部门|所在部门|部门名称|department',
  开始时间:'开始|开始日期|开始年月|起始年月|起始日期|起始时间|实习开始时间|项目开始时间|入职时间|入职日期|从|startyear|startmonth|开始月份|开始年|开始月|开始年份|start|starttime|startdate|from|fromdate',
  结束时间:'结束|结束日期|结束年月|终止日期|实习结束时间|项目结束时间|离职时间|离职日期|终止时间|至|endyear|endmonth|结束月份|结束年|结束月|结束年份|end|endtime|enddate|to|todate',
  工作地点:'工作城市|实习地点|实习城市|工作所在地|实习所在地|worklocation|jobcity',
  工作内容:'实习内容|实习描述|实习职责|工作描述|主要工作内容|职责描述|工作职责|岗位职责|实习工作内容|jobdescription|responsibilities',
  工作成果:'工作业绩|实习成果|工作成就',
  项目名称:'项目名|项目标题|projectname|projecttitle',
  项目角色:'个人角色|项目职务|项目职位|担任角色|项目中担任的角色|项目中担任角色|projectrole',
  项目描述:'项目简介|项目介绍|项目内容|项目说明|项目详情|projectdescription',
  个人职责:'个人贡献|主要职责|本人职责|本人贡献|项目职责|负责内容|项目分工|项目中职责',
  项目成果:'项目结果|项目成绩|项目成就|项目业绩',项目链接:'项目地址|项目网址|projecturl',
  活动名称:'活动名|社团活动名称', 组织名称:'组织|社团名称|校园组织',职务:'担任职务|职位|所任职务',
  奖项名称:'获奖名称|荣誉名称|奖项|奖励名称|awardname',比赛名称:'竞赛名称|赛事名称',奖项等级:'获奖等级|获奖级别|奖项级别|奖励级别',
  获奖时间:'获奖日期|获奖年月|颁奖时间|奖励时间',获得时间:'获得日期|获证时间|证书获取时间|取得日期',
  颁发单位:'颁奖单位|授予单位|发证单位|颁发机构', 证书名称:'证书名', 证书编号:'证书号码',
  成绩:'分数|考试成绩|score',考试名称:'考试|考试类型|语言考试',
  技能名称:'技能名|技能',熟练程度:'技能熟练度|掌握程度|熟练度|技能水平',
  意向岗位:'期望岗位|求职岗位|意向职位|应聘职位|应聘岗位|期望职位|申请岗位|求职意向|desiredposition',
  意向城市:'期望城市|期望工作地点|期望工作城市|工作意向城市|意向工作地点|意向地点|意向工作城市|期望工作地|求职城市|preferredcity',
  期望薪资:'期望薪酬|期望工资|薪资期望|期望待遇|expectedsalary',
  是否接受调剂:'接受调剂|是否愿意接受调剂|是否接受岗位调剂|是否服从调剂',
  最早到岗日期:'入职日期|最早到岗时间|到岗日期|到岗时间|可到岗时间|可到岗日期|最快到岗时间|最早入职时间|可入职日期|可入职时间|入职时间|最早实习时间|最早可到岗时间|最早可到岗日期|到岗年月|到岗日|availabledate|earlieststartdate',
  每周实习天数:'每周出勤天数|每周到岗天数|可出勤天数|每周可出勤天数|每周可实习天数|每周可到岗天数|每周能实习几天|每周实习几天|每周可以实习几天|每周实习时间|一周可到岗天数|daysperweek',
  可实习时长:'实习时长|实习月数|可实习月数|可连续实习月数|连续实习时间|可实习时间|实习周期|可实习周期|可实习几个月|可实习多久|可实习月份|实习持续时间|实习期限|internshipduration',
  期望日薪:'期望实习日薪|日薪|期望薪资元天|期望薪酬元天|期望薪资元日',
}
const contextual:Record<string,Record<string,string>> = {
  实习经历:{名称:'公司名称',name:'公司名称',角色:'岗位',职务:'岗位',工作岗位:'岗位',个人职责:'工作内容',职责:'工作内容',描述:'工作内容',内容:'工作内容',description:'工作内容',成果:'工作成果',城市:'工作地点'},
  项目经历:{名称:'项目名称',name:'项目名称',项目:'项目名称',角色:'项目角色',职务:'项目角色',职责:'个人职责',担任职务:'项目角色',描述:'项目描述',内容:'项目描述',description:'项目描述',成果:'项目成果'},
  教育经历:{名称:'学校',name:'学校',开始时间:'入学时间',结束时间:'毕业时间'},
  校园经历:{名称:'活动名称',name:'活动名称',角色:'职务',描述:'活动描述'},
  科研经历:{名称:'科研名称',name:'科研名称',内容:'研究内容',描述:'研究内容'},
  竞赛与获奖:{名称:'奖项名称',name:'奖项名称',等级:'奖项等级',描述:'奖项描述'},
  专业技能:{名称:'技能名称',name:'技能名称',描述:'技能描述'},
  资格证书:{名称:'证书名称',name:'证书名称'},
  求职意向:{工作地点:'意向城市',城市:'意向城市',岗位:'意向岗位',职位:'意向岗位'},
  实习安排:{入职时间:'最早到岗日期',入职日期:'最早到岗日期'},
}
const dict = new Map<string,Match[]>()
for (const [group,fields] of Object.entries(SCHEMA)) {
  if(group==='常用回答')continue
  for(const field of fields) {
    for(const item of [field,...(aliases[field]?.split('|') || [])]) {
      const key=norm(item)
      dict.set(key,[...dict.get(key)||[],{group,field,score:item===field?100:97}])
    }
  }
}

function key(s:string) {
  return norm(s.replace(/\((?:必填|选填|非必填|[0-9]+字以内|天|月|个月|yyyy[-/.年]mm.*|请填写.*?)\)/ig,''))
    .replace(/^(?:请您?|麻烦您?)?(?:输入|填写|搜索|选择|键入|提供|补充|描述)?(?:您|你)(?:的)?/,'')
    .replace(/^(?:请)?(?:输入|填写|搜索|选择|键入|提供|补充|描述)/,'')
    .replace(/^(?:预计|预期|计划)(?=毕业|入学|到岗)/,'')
    .replace(/^(?:基本信息|个人信息|简历|profile|resume|applicant|candidate|user|contactinfo|basicinfo)(?=.{2})/,'')
    .replace(/(?:必填|选填|非必填|required|optional)$/,'')
}

function aliasesFor(word:string,cx:string) {
  const contextualField=contextual[cx]?.[word]
  if(typeof contextualField==='string') return [{group:cx,field:contextualField,score:98}]
  const matches=dict.get(word)||[]
  const relevant=matches.filter(m=>m.group===cx)
  if(relevant.length)return relevant
  if(cx==='教育经历'&&matches.some(m=>m.field==='开始时间'||m.field==='结束时间'))
    return [{group:cx,field:matches[0].field==='开始时间'?'入学时间':'毕业时间',score:96}]
  return matches
}

const examPatterns=[/四级|cet4/,/六级|cet6/,/雅思|ielts/,/托福|toefl/]
export function match(c:Control,input:EngineInput):Match {
  const n=key(c.label)
  const cx=groupFor(c.context)
  const blank={group:cx,field:'',score:0}
  if(!n)return blank
  const mapped=input.rules.filter(r=>norm(r.label)===norm(c.label)&&(!r.context||norm(r.context)===norm(c.context)) &&
    (!cx || r.group===cx || !['开始时间','结束时间','开始日期','结束日期','名称','描述','name'].includes(n)) &&
    (r.site==='*'||r.site===c.el.ownerDocument.location?.hostname))
    .sort((a,b)=>Number(a.site==='*')-Number(b.site==='*')||Number(!!b.context)-Number(!!a.context))
  if(mapped.length) {
    const {group,field}=mapped[0]
    return {group,field,score:100}
  }
  if (/紧急联系|应急联系|emergencycontact/.test(norm(c.context))) {
    if(aliasesFor(n,'').some(m=>m.field==='姓名'))return {group:'联系方式',field:'紧急联系人',score:94}
    if(aliasesFor(n,'').some(m=>m.field==='手机号'))return {group:'联系方式',field:'紧急联系人电话',score:94}
    return blank
  }
  for(const [group,entries] of Object.entries(input.profile)){
    for(const row of entries)for(const field of Object.keys(row.fields)){
      if((Object.hasOwn(SCHEMA,group)?SCHEMA[group]:[]).includes(field) || norm(field)!==n || cx && cx!==group && group!=='自定义信息')continue
      return {group,field,score:100}
    }
  }
  const quiz=input.profile['常用回答']||[]
  const answer=quiz.find(e=>norm(e.fields['问题']||'')===norm(c.label) || (e.fields['关键词']||'').split(/[,，;；|、\n]/).some(w=>norm(w)===n)) ||
    (n==='自我描述' && quiz.find(e=>e.fields['问题']==='自我评价'))
  if(answer)return {group:'常用回答',field:'回答',entryId:answer.id,score:100}
  if(cx==='项目经历' && n==='职责' && c.el.matches('input'))return {group:cx,field:'项目角色',score:98}
  if(/^(?:现居|现居地|现居住地|目前居住地|所在)(?:省|省份|省市|市|城市|区县|区|县)$/.test(n))return {group:'基本信息',field:'现居城市',score:94}
  const exam=examPatterns.find(re=>re.test(n))
  if(exam&&/^(大学|英语|外语|大学英语)?(四级|六级|cet4|cet6|雅思|ielts|托福|toefl)(英语|考试|总)?(成绩|分数|得分|分|总分|score)?$/.test(n.replace('六级cet6','六级').replace('四级cet4','四级'))){
    const e=input.profile['语言能力']?.find(e=>exam.test(norm(e.fields['考试名称']||'')))
    if(e) return {group:'语言能力',field:'成绩',entryId:e.id,score:98}
  }
  if(/每周.*(?:实习|到岗|工作|出勤).*(?:几天|多少天|天数|多少个工作日)/.test(n))
    return {group:'实习安排',field:'每周实习天数',score:94}
  if(/(?:持续|连续|保证|可以).*实习.*(?:个月|月数)/.test(n))
    return {group:'实习安排',field:'可实习时长',score:94}

  for(const [i,hint] of c.hints.entries()) {
    const word=key(hint)
    const keys=[word]
    const withSuffix=word.replace(/\d+$/,'')
    if(withSuffix!==word)keys.push(withSuffix)
    if(cx) {
      for(const alias of [cx,...(sections[cx]||[])]) {
        if(word.startsWith(alias))keys.push(word.slice(alias.length).replace(/^\d+/,''))
      }
    }
    for(const item of keys) {
      if(!item)continue
      const candidates=aliasesFor(item,cx)
      if(!candidates.length)continue
      const best=candidates[0]
      const ambiguous=candidates.some(m=>m.group!==best.group||m.field!==best.field)
      const conflict=!!cx&&best.group!==cx&&!['基本信息','联系方式'].includes(cx) && !['基本信息','联系方式'].includes(best.group) &&
        !(cx==='求职意向'&&best.group==='实习安排')
      if(ambiguous) return {...blank,field:best.field,score:55,reason:'请确认所属经历'}
      if(conflict || (i>0 && n && !/^(?:input|请输入|请选择|请填写|选择|请搜索|搜索|请输入关键词|请输入内容|请输入关键字)/.test(n))) {
        return {...best,score:78,reason:'请核对字段含义'}
      }
      return best
    }
  }
  const partial=quiz.find(e=>(e.fields['关键词']||'').split(/[,，;；|、\n]/).some(w=>norm(w).length>1&&n.includes(norm(w))))
  if(partial)return {group:'常用回答',field:'回答',entryId:partial.id,score:70}
  // Sørensen-Dice over adjacent characters. Never a reason for an automatic write.
  let guess=blank
  if(n.length>=3)for(const [word,items] of dict) {
    if(word.length<2||items.length>1) continue
    const m=items[0]
    if(cx&&m.group!==cx)continue
    const grams=new Set(Array.from({length:n.length-1},(_,i)=>n.slice(i,i+2)))
    let hits=0
    for(let i=0;i<word.length-1;i++)if(grams.delete(word.slice(i,i+2)))hits++
    const score=Math.min(79,Math.round(200*hits/(word.length+n.length-2)))
    if(score>=50 && score>guess.score)guess={...m,score}
  }
  return guess
}

export function guard(c:Control): string {
  const el=c.el
  // Moka sets autocomplete="new_password" on ordinary résumé inputs to suppress
  // browser suggestions. Drop only that autocomplete hint, never a password
  // name, label, type, or the "current-password" credential hint.
  const hints=c.hints.slice()
  const autocomplete=el.getAttribute('autocomplete')?.trim()||''
  if(/^new[-_]password$/i.test(autocomplete) &&
    el.matches('input,textarea') && (groupFor(c.context) || hints.some(h=>dict.has(key(h))))) {
    const hint=hints.lastIndexOf(autocomplete)
    if(hint>=0)hints.splice(hint,1)
  }
  const text=norm([c.label,...hints,...c.nodes.filter(n=>n.matches('input[type=checkbox],input[type=radio],[role=radio],[role=checkbox]')).map(choiceText)].join(' '))
  if(el.matches('input[type=file]'))return '附件请单独确认'
  const form=(el as HTMLInputElement).form || el.closest('form')
  if((form && Array.from(form.querySelectorAll<HTMLElement>('input[type=password]')).some(visible)) || el.matches('input[type=password],input[type=hidden]') ||
    (el.matches('input[type=search]')&&!isCombo(el)) ||
    hints.some(s=>/^(otp|pwd|newpwd|confirmpwd|smscode|安全码|认证码|口令|短信验证|vercode)$/i.test(norm(s))) ||
    /密码|口令|验证码|验证手机|验证代码|校验码|动态码|短信码|人机验证|图形验证|支付|银行卡|信用卡|password|passcode|otpcode|onetimecode|captcha|verificationcode|verifycode|ccnumber|ccname|ccsc|ccexp|creditcard/.test(text)) return '请在网页手动完成验证'
  if(/同意|已阅读|已读|隐私|承诺|声明|授权|协议|服务条款|用户条款|本人确认|我确认|我接受|真实性|订阅|确认提交|知晓|知悉|许可|consent|agree|acceptterms|termsandconditions|privacy|subscribe|authorized|declaration/.test(text) || /协议|声明|隐私|授权|consent|declaration/.test(norm(c.context))) return '请本人阅读并确认'
  if(/家属|亲属|监护人|父母|父亲|母亲|家庭成员|推荐人|证明人|referencecontact|guardian|familymember|referrer/.test(norm(c.context)+text)) return '第三方信息请手动填写'
  return ''
}

export function sensitive(c:Control) {
  return /身份证|护照|证件号码?|紧急联系|证件号|idcard|passport|identificationnumber|emergency|nationalid|socialsecurity/.test(norm(c.context+c.hints.join('')))
}
