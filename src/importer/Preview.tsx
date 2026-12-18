import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, FileText, ZoomIn, ZoomOut } from 'lucide-react'
import type { DocumentSource } from './source'

export function Preview({source, name, refs, onPick}:{
  source:DocumentSource; name:string; refs:number[]; onPick:(line:number)=>void
}) {
  const {pdf, lines}=source
  const scroll=useRef<HTMLDivElement>(null)
  const raster=useRef<HTMLCanvasElement>(null)
  const [zoom,setZoom]=useState(100)
  const [page,setPage]=useState(1)
  const [failed,setFailed]=useState(false)
  const target=refs[0]
  const maxPage=pdf?.numPages??1
  useEffect(()=>{
    setPage(lines[target]?.page||1)
  },[target,lines])
  useEffect(()=>{
    const panel=scroll.current
    const canvas=raster.current
    if(!pdf||!canvas||!panel)return
    let cancelled=false
    let cancel:(()=>void)|undefined
    setFailed(false)
    pdf.getPage(page).then(async p=>{
      if(cancelled)return
      const viewport=p.getViewport({scale:1})
      const scale=Math.min(1900/viewport.width,2600/viewport.height)
      const view=p.getViewport({scale})
      canvas.width=Math.ceil(view.width)
      canvas.height=Math.ceil(view.height)
      const task=p.render({canvas,viewport:view})
      cancel=()=>task.cancel()
      await task.promise
    }).catch(()=>{if(!cancelled)setFailed(true)})
    return ()=>{cancelled=true;cancel?.()}
  },[page,pdf])
  useEffect(()=>{
    const panel=scroll.current
    if(!panel)return
    const line=lines[target]
    if(!line||line.page!==page){panel.scrollTop=0;return}
    const el=panel.querySelector<HTMLElement>('[data-row="'+target+'"]')
    if(el)el.scrollIntoView({block:'nearest',inline:'nearest'})
  },[target,page,lines,failed])
  const graphical=pdf&&!failed
  return <section className="imp-card imp-left">
    <header className="imp-toolbar">
      <FileText color={pdf?'#e45152':'#0866ff'} size={23}/>
      <b title={name}>{name}</b>
      {pdf&&<>
        <button type="button" aria-label="上一页" disabled={page===1} onClick={()=>setPage(page-1)}><ChevronLeft size={17}/></button>
        <small>{page} / {maxPage}</small>
        <button type="button" aria-label="下一页" disabled={page===maxPage} onClick={()=>setPage(page+1)}><ChevronRight size={17}/></button>
      </>}
      <button type="button" title="放大" disabled={zoom>=200} onClick={()=>setZoom(zoom+20)}><ZoomIn size={19}/></button>
      <button type="button" title="缩小" disabled={zoom<=60} onClick={()=>setZoom(zoom-20)}><ZoomOut size={19}/></button>
    </header>
    <div ref={scroll} className="imp-paper-holder">
      <div className={'imp-paper'+(graphical?'':' imp-text')} style={graphical?{width:zoom+'%'}:{fontSize:zoom+'%'}}>
        {graphical&&<canvas ref={raster}/>}
        {lines.map((l,i)=>{
          if(l.page!==page)return null
          const box=graphical?l.box:null
          return <button key={i} type="button" className={'imp-line'+(refs.includes(i)?' selected':'')} data-row={i} title={l.text} onClick={()=>onPick(i)}
            style={box?{position:'absolute',top:100*box.y+'%',left:100*box.x+'%',height:100*box.h+'%',width:100*box.w+'%'}:{}}>
            {!box&&l.text}
          </button>
        })}
      </div>
    </div>
  </section>
}
