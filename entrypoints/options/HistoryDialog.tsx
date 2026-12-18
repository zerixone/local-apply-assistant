import {useEffect,useRef,useState,type FormEvent} from 'react'
import {Globe,X} from 'lucide-react'
import {historyUrl} from '../../src/history'
import {insertHistory} from '../../src/store'

function localMinute(){
  const now=new Date()
  return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,16)
}

export function HistoryDialog({close}:{close:(saved:boolean)=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [started]=useState(localMinute)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    const node=dialog.current!
    node.showModal()
    node.querySelector('input')?.focus()
    return ()=>node.close()
  },[])

  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(busy)return
    const data=new FormData(e.currentTarget)
    const field=(key:string)=>String(data.get(key)||'').trim()
    let url=''
    try{url=historyUrl(field('url'))}
    catch(err){setError(err instanceof Error?err.message:'请输入有效的公司网址');return}
    const time=new Date(field('time')||started)
    if(!Number.isFinite(time.getTime())||time.getTime()>Date.now()){
      setError('请输入已投递的日期和时间')
      return
    }
    setBusy(true)
    try{
      const saved=await insertHistory({company:field('company'),position:field('position'),time:time.toISOString(),url},'manual')
      if(saved){close(true);return}
      setError('相同的投递已在 5 分钟内记录，请核对网址、岗位和时间。')
    }catch{setError('保存失败，请检查本机存储空间后重试。')}
    finally{setBusy(false)}
  }

  return <dialog ref={dialog} aria-labelledby="history-heading" className="history-dialog"
    onCancel={e=>{e.preventDefault();if(!busy)close(false)}}>
    <form autoComplete="off" onSubmit={submit} onChange={()=>setError('')}>
      <div className="spread">
        <h2 id="history-heading"><Globe size={22}/>手动添加投递</h2>
        <button type="button" aria-label="关闭" className="subtle" disabled={busy} onClick={()=>close(false)}><X size={20}/></button>
      </div>
      <p className="subtle">只填网址就能保存，之后可从投递历史返回官网。</p>
      <label>公司网址 <span className="red">*</span>
        <input aria-label="公司网址" name="url" className="ctrl" inputMode="url" required spellCheck={false} placeholder="粘贴招聘官网或投递进度页链接"/>
      </label>
      <div className="history-meta">
        <label>公司名称<input name="company" className="ctrl" placeholder="选填"/></label>
        <label>投递岗位<input name="position" className="ctrl" placeholder="选填"/></label>
      </div>
      <label>投递时间<input name="time" className="ctrl" type="datetime-local" defaultValue={started}/></label>
      {error&&<div className="red" role="alert">{error}</div>}
      <div className="wrap history-actions">
        <button className="btn" type="button" disabled={busy} onClick={()=>close(false)}>取消</button>
        <button className="btn main" disabled={busy} type="submit">{busy?'保存中…':'保存记录'}</button>
      </div>
    </form>
  </dialog>
}
