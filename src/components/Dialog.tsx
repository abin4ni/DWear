import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './Icon'
import panel from './Panel.module.css'
import css from './Records.module.css'

type Props = {
  wide?:boolean; title: string; close: () => void; busy: boolean; dirty?: boolean; children: ReactNode
}
export function Dialog({title,close,busy,dirty,children,wide}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [discard,setDiscard] = useState(false)
  useEffect(()=>{
    const node=dialog.current!
    node.showModal()
    node.querySelector('button')?.focus({preventScroll:true})
    return ()=>node.close()
  },[])
  function exit() {
    if (busy) return
    if (discard) setDiscard(false)
    else if (dirty) setDiscard(true)
    else close()
  }
  return <dialog ref={dialog} className={panel.dialog+' '+css.modal} style={{width:wide?'min(740px,94vw)':undefined,maxHeight:'calc(94dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom))'}} aria-labelledby="record-title"
    onClick={e=>{if(e.target===e.currentTarget)exit()}} onCancel={e=>{e.preventDefault();exit()}}>
    <div className={css.body}>
      <div className={panel.head}><h2 id="record-title">{discard?'Discard changes?':title}</h2>
        <button className="icon" aria-label="Close" onClick={exit} disabled={busy}><Icon name="close"/></button>
      </div>
      {discard ? <div className={css.actions}><button onClick={exit}>Keep editing</button>
        <button className={css.primary} onClick={close}>Discard</button></div> : children}
    </div>
  </dialog>
}
