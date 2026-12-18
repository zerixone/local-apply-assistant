import {createRoot} from 'react-dom/client'
import {useStore,useToast,Brand} from '../../src/ui'
import '../../src/common.css'
import './panel.css'
import {Assistant} from './Assistant'
function Panel(){
 const state=useStore(),{toast,notify}=useToast()
 return <><header className="panel-header spread"><Brand/><div className="wrap"><button className="settings" aria-label="设置" title="插件设置" onClick={()=>void chrome.tabs.create({url:chrome.runtime.getURL('options.html#settings')})}><Settings size={21}/></button><button className="settings" aria-label="关闭" onClick={()=>window.close()}><X size={22}/></button></div></header>
 {state?<Assistant state={state} notify={notify}/>:<div className="p-5">正在读取本地资料…</div>}{toast}</>
}
import {Settings,X} from 'lucide-react'
createRoot(document.getElementById('root')!).render(<Panel/>)
