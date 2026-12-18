import { SCHEMA, uid, type Entry, type Plan, type Profile } from '../model'

export const fresh = (): Entry => ({ id: uid(), fields: {} })
export function labelOf({fields}: Entry, group:string) {
  if (group === '竞赛与获奖') {
    const contest = fields.比赛名称?.trim() || ''
    const award = fields.奖项名称?.trim() || fields.奖项等级?.trim() || ''
    // An imported award may already include the competition's full name.
    if (contest && award.startsWith(contest)) return award
    return [contest, award].filter(Boolean).join(' · ') || '未命名'
  }
  return ['姓名','学校','公司名称','项目名称','科研名称','活动名称','奖项名称','比赛名称','考试名称','技能名称','证书名称','问题','意向岗位'].map(key => fields[key]).find(Boolean) ||
    Object.values(fields).find(Boolean) || '未命名'
}
export const hasContent = (entry: Entry) =>
  Object.keys(entry.fields).length > 0 || !!entry.tasks?.some(task => task.title || task.detail) || !!entry.tags?.length

export function groupNames(profile: Profile) {
  return [...new Set([...Object.keys(SCHEMA), ...Object.keys(profile)])]
}

export function entriesOf(profile: Profile, plan: Plan, group: string) {
  const entries = profile[group] || []
  const order = plan.order[group]
  return order ? order.flatMap(id => entries.filter(item => item.id === id)) : entries
}

export function validName(value: string) {
  return value.trim() && !Object.hasOwn(Object.prototype, value) && value !== 'prototype' && !/[.\r\n]/.test(value)
}

export const dates = ({fields:f}: Entry) => [f.开始时间 || f.入学时间 || f.获奖时间 || f.获得时间 || f.考试时间, f.结束时间 || f.毕业时间].filter(Boolean).join(' – ')
