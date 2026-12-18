export const SCHEMA:Record<string,string[]>={
  基本信息:['姓名','性别','出生日期','年龄','现居城市','民族','政治面貌','籍贯','身份证号','国籍','生源地'],
  联系方式:['手机号','邮箱','微信','通讯地址','紧急联系人','紧急联系人电话','个人主页','GitHub'],
  教育经历:['学校','学院','专业','学历','学位','入学时间','毕业时间','GPA','绩点满分','专业排名','专业人数','培养方式','主修课程'],
  实习经历:['公司名称','岗位','部门','开始时间','结束时间','工作地点','工作内容','工作成果'],
  项目经历:['项目名称','项目角色','开始时间','结束时间','项目描述','个人职责','项目成果','技术栈','项目链接'],
  科研经历:['科研名称','研究方向','实验室','导师','开始时间','结束时间','研究内容','论文','专利'],
  校园经历:['活动名称','组织名称','职务','开始时间','结束时间','活动描述'],
  竞赛与获奖:['比赛名称','奖项名称','奖项等级','获奖时间','颁发单位','奖项描述'],
  语言能力:['考试名称','成绩','考试时间','语言类型','掌握程度','听说','读写'],
  专业技能:['技能名称','熟练程度','使用年限','技能描述'],
  资格证书:['证书名称','证书编号','获得时间','颁发单位'],
  求职意向:['意向岗位','意向城市','期望薪资','是否接受调剂'],
  实习安排:['最早到岗日期','每周实习天数','可实习时长','期望日薪'],
  常用回答:['问题','回答','关键词'],
  自定义信息:[]
}
export type Entry={id:string;fields:Record<string,string>;tasks?:{title:string;detail:string}[];tags?:string[]}
export type Profile=Record<string,Entry[]>
export type Plan={id:string;name:string;order:Record<string,string[]>;attachmentId?:string;intro?:string}
export type Attachment={id:string;name:string;size:number;type:string;kind:string}
export type Policy='auto'|'ask'|'never'
export type Bundle={profile:Profile;plans:Plan[];active:string;files:Attachment[];policy:Record<string,Policy>;expiry:Record<string,string>;fieldTypes?:Record<string,string>}
export type Mode='smart'|'empty'|'overwrite'
export type Rule={id:string;site:string;label:string;group:string;field:string;context?:string}
export type EngineInput={profile:Profile;rules:Rule[];mode:Mode;policy:Record<string,Policy>;scope?:string;autoAdd:boolean}
export type FieldResult={id:string;label:string;group:string;field:string;entryId?:string;status:'filled'|'same'|'skipped'|'missing'|'conflict'|'review'|'failed'|'blocked';current?:string;value?:string;required?:boolean;reason?:string}
export type Application={company:string;position:string;time:string;url:string}
export type Settings={mode:Mode;advance:boolean;autoAdd:boolean;remember:boolean;siteOnly:boolean;record:boolean;duplicates:boolean}
export const defaults:Settings={mode:'smart',advance:true,autoAdd:true,remember:false,siteOnly:true,record:true,duplicates:true}
export const uid=()=>crypto.randomUUID() as string
export function emptyBundle():Bundle{
  const id=uid()
  return {profile:{},plans:[{id,name:'默认简历',order:{}}],active:id,files:[],policy:{'基本信息.身份证号':'ask','联系方式.紧急联系人电话':'ask'},expiry:{}}
}
