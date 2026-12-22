import { useLayoutEffect, useRef } from 'react'
import { createScope, createTimeline } from 'animejs'
import type { Look } from '../data/wardrobe'
import { parts } from '../data/history'
import type { Part } from '../data/useStyling'
import { Photo } from './Photo'
import { Icon } from './Icon'
import css from './Gallery.module.css'

type Props = {
  look:Look
  locks:Part[]
  swap?: {from:Look;to:Look}
  finish:(next?:Look)=>void
  focus:(slot:Part)=>void
  toggle:(slot:Part)=>void
}

// Photo installs private Blob URLs after mount. Wait for load before asking for decode.
async function ready(img:HTMLImageElement, signal:AbortSignal) {
  if (!img.src || !img.complete) await new Promise<void>((resolve,reject)=>{
    img.addEventListener('load',()=>resolve(),{once:true,signal})
    img.addEventListener('error',()=>reject(),{once:true,signal})
    signal.addEventListener('abort',()=>reject(),{once:true})
  })
  await img.decode()
}

export function Gallery({look,locks,swap,finish,focus,toggle}:Props) {
  const gallery = useRef<HTMLDivElement>(null)
  const done = useRef(finish)
  useLayoutEffect(()=>{done.current=finish})
  useLayoutEffect(()=>{
    if (!swap) return
    const root=gallery.current!
    const scope=createScope({root})
    const controller=new AbortController()
    const {signal}=controller
    const incoming=Array.from(root.querySelectorAll<HTMLElement>('[data-change=in]'))
    const outgoing=Array.from(root.querySelectorAll<HTMLElement>('[data-change=out]'))
    const complete=()=>{if(!signal.aborted) done.current(swap.to)}
    // A stalled image must not disable Wear/Favorite indefinitely.
    const timeout=window.setTimeout(()=>{
      controller.abort()
      done.current()
    },12000)
    Promise.all(incoming.map(n=>ready(n.querySelector('img')!,signal))).then(()=>{
      clearTimeout(timeout)
      if(signal.aborted) return
      if(matchMedia('(prefers-reduced-motion: reduce)').matches) return complete()
      scope.execute(()=>{
        const timeline=createTimeline({autoplay:false,onComplete:complete})
        if(outgoing.length)timeline.add(outgoing,{opacity:[1,0],y:[0,-10],duration:160,ease:'outQuad'},0)
        if(incoming.length)timeline.add(incoming,{opacity:[0,1],y:[12,0],duration:350,ease:'outCubic'},90)
        timeline.play()
      })
    }).catch(()=>{if(!signal.aborted)done.current()})
    return ()=>{clearTimeout(timeout);controller.abort();scope.revert()}
  },[swap])

  return <div className={css.gallery} ref={gallery} aria-label="Current outfit" aria-live="polite" aria-busy={!!swap}>
    {parts.map(slot=>{
      const current=look[slot]
      const next=swap?.to[slot]
      const changed=swap && current?.id!==next?.id
      const pinned=locks.includes(slot)
      if (!current && !next) return null
      return <div className={css.slot} data-slot={slot} key={slot}>
        {[current,changed?next:undefined].map((piece,i)=>piece &&
          <button key={piece.id} className={css.piece} data-part={slot}
            data-change={changed?(i?'in':'out'):undefined} aria-hidden={i===1 || undefined}
            tabIndex={i===1?-1:0} onClick={()=>{if(!swap)focus(slot)}}>
            <Photo piece={piece}/>
          </button>)}
        {current && <button className={css.pin} aria-label={'Lock '+slot} aria-pressed={pinned}
          onClick={()=>{if(!swap)toggle(slot)}}><Icon name={pinned?'lock':'unlock'} size={16}/></button>}
      </div>
    })}
  </div>
}
