import {useEffect,useRef,useState} from 'react'
import {liveQuery} from 'dexie'
import {type Store,db, read} from './store'
export function useStore(){
 const [value,setValue]=useState<Store>()
 useEffect(()=>{
  const onReset=(m:any)=>{if(m.event==='resetDone')location.reload()}
  chrome.runtime.onMessage.addListener(onReset)
  let active=true,sub:{unsubscribe:()=>void}|undefined
  void read().then(()=>{
   if(!active)return
   sub=liveQuery(()=>db.state.get('main')).subscribe(row=>{if(active&&row)setValue(row.value as Store)})
  })
  return ()=>{active=false;sub?.unsubscribe();chrome.runtime.onMessage.removeListener(onReset)}
 },[])
 return value
}
export function useToast(){
 const [message,show]=useState('')
 const timer=useRef<number>(0)
 const notify=(s:string)=>{window.clearTimeout(timer.current);show(s);timer.current=window.setTimeout(()=>show(''),3600)}
 return {notify,toast:message?<div role="status" className="toast">{message}</div>:null}
}
export function Brand(){return <div className="brand flex items-center"><img src="/icon/plane.svg" width="35" alt=""/>网申助手</div>}
