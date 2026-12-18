import type { Bundle } from '../model'
import type { ProfileProps } from './types'

export class EditConflict extends Error {
  constructor() { super('同一份资料已在其他页面更改。请先保留当前修改，再取消编辑并核对最新资料。') }
}

function same(a:unknown,b:unknown) {
  return a===b||JSON.stringify(a)===JSON.stringify(b)
}
type Dict=Record<string,unknown>
function isDict(v:unknown):v is Dict {
  return !!v && typeof v==='object' && !Array.isArray(v)
}
type Identified=Dict&{id:string}
function keyed(v:unknown):v is Identified[] {
  return Array.isArray(v)&&v.every(e=>isDict(e)&&typeof e.id==='string')
}

// Three-way edit: preserve unrelated writes made in the side panel while an
// editor was open. Reordering, deleting or changing the same value in another
// tab requires a new review instead of silently accepting last writer wins.
function merge(base:unknown,next:unknown,live:unknown):unknown {
  if(same(next,base)||same(live,next))return live
  if(same(live,base))return next
  if(isDict(next)&&isDict(live)&&(base===undefined||isDict(base))) {
    const out={...live}
    for(const k of new Set([...Object.keys(base??{}),...Object.keys(next)])) {
      const val=merge(base?.[k],next[k],live[k])
      if(val===undefined)delete out[k]
      else out[k]=val
    }
    return out
  }
  if(keyed(base)&&keyed(next)&&keyed(live)) {
    const ids=(rows:Identified[])=>rows.map(e=>e.id)
    const order=merge(ids(base),ids(next),ids(live)) as string[]
    const map=(rows:Identified[])=>new Map(rows.map(e=>[e.id,e]))
    const before=map(base), edited=map(next), stored=map(live)
    const result=new Map<string,unknown>()
    for(const id of new Set([...before.keys(),...edited.keys(),...stored.keys()])) {
      result.set(id,merge(before.get(id),edited.get(id),stored.get(id)))
    }
    return order.map(id=>result.get(id))
  }
  throw new EditConflict()
}

export function mergeBundle(base:Bundle,next:Bundle,live:Bundle):Bundle {
  // Reset or replacement with another backup invalidates old editors.
  if(!base.plans.some(p=>live.plans.some(n=>n.id===p.id)))throw new EditConflict()
  const data=merge(base,next,live) as Bundle
  if(!data.plans.some(p=>p.id===data.active))throw new EditConflict()
  for(const p of data.plans) {
    if(p.attachmentId&&!data.files.some(f=>f.id===p.attachmentId))throw new EditConflict()
    for(const [group,order] of Object.entries(p.order)) {
      if(order.some(id=>!data.profile[group]?.some(row=>row.id===id)))throw new EditConflict()
    }
  }
  return data
}

export function commit(props:ProfileProps,next:Bundle,done:()=>void,base=props.data) {
  const saving=props.onChange(next,base)
  if(saving) return saving.then(ok=>{if(ok)done()})
  done()
}
