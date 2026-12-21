import { paused, expireSyncSession, owner, sessionSignal, syncEnabled } from '../auth/session'
import { mirror, openState, snapshot, unlockEmptyAccount } from './db'
import { synchronize } from './engine'
import { Remote, SyncFault } from './remote'
import { wake } from './queue'

type Phase='All changes synced'|'Syncing…'|'Offline · Saved locally'|'Changes pending'|'Sync needs attention'
type Status={phase:Phase; last?:number; reason?:string}
let view:Status={phase:'Changes pending'}
const listeners=new Set<()=>void>()
export const status=()=>view
export function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
let manual=()=>{}
export const syncNow=()=>manual()
const render=(next:Status)=>{
  view=next
  listeners.forEach(fn=>fn())
}
export const preferenceFailed=()=>render({phase:'Sync needs attention',reason:'Could not save preference'})

export function startSync(){
  if(!syncEnabled()||paused())return
  if(!navigator.locks||typeof BroadcastChannel==='undefined'){render({phase:'Sync needs attention',reason:'Browser support required'});return}
  const id=owner()
  let live=true, running=false, again=false
  let timer:number|undefined
  const name='dwear-sync:'+id
  const channel=new BroadcastChannel(name)
  const api=new Remote(id)
  const active=()=>live&&!sessionSignal.aborted&&syncEnabled()&&owner()===id
  const show=(phase:Phase,reason?:string,last=view.last)=>{
    if(active())render({phase,reason,last})
  }
  const schedule=(ms:number)=>{
    clearTimeout(timer)
    timer=window.setTimeout(()=>void run(),ms)
  }
  async function locked(force:boolean){
    if(!active())return
    const {state}=await snapshot(id)
    if(!active())return
    if(state.migration?.paused){show("Sync needs attention","Import paused");return}
    if(state.legacy||state.conflict){
      show('Sync needs attention',state.legacy?'Local data awaiting migration':'Conflicting versions saved',state.last)
      return
    }
    if(!navigator.onLine){show('Offline · Saved locally',undefined,state.last);return}
    if(!force && state.failures && state.failures>=4){show('Sync needs attention','Retry with Sync now',state.last);return}
    if(!force&&state.retryAt&&state.retryAt>Date.now()){
      show('Changes pending',undefined,state.last)
      schedule(state.retryAt-Date.now())
      return
    }
    show('Syncing…',undefined,state.last)
    try{
      await synchronize(api)
      const result=await snapshot(id)
      if(!active())return
      if(result.state.migration?.paused){show('Sync needs attention','Import paused');return}
      if(result.first){again=true;return}
      show('All changes synced',undefined,result.state.last)
      channel.postMessage('done')
    }catch(e){
      if(!active())return
      if(!navigator.onLine){show('Offline · Saved locally');return}
      if(e instanceof SyncFault && e.kind==='session'){expireSyncSession();return}
      const retry=e instanceof SyncFault && e.kind==='retry'
      let delay=0, reason='Check data and retry'
      await openState(id,'readwrite',meta=>{
        if(meta.conflict)reason='Conflicting versions saved'
        else if(meta.legacy)reason='Local data awaiting migration'
        if(meta.migration&&!meta.migration.finished)meta.migration.failure=reason
        meta.failures=retry?(force?1:(meta.failures??0)+1):4
        delay=meta.failures<4 ? 1000 * 2**(meta.failures-1) : 0
        meta.retryAt=Date.now()+delay
      })
      if(delay){show('Changes pending');schedule(delay)}
      else {show('Sync needs attention',reason);channel.postMessage('attention')}
    }
  }
  async function run(force=false){
    if(!active())return
    if(running){again=true;return}
    running=true
    clearTimeout(timer)
    try{
      if(!navigator.locks)throw new Error('Web Locks unavailable')
      await navigator.locks.request(name,{signal:sessionSignal},()=>locked(force))
    }catch{show('Sync needs attention','Local storage or lock unavailable')}
    finally{
      running=false
      if(active()&&again){again=false;schedule(250)}
    }
  }
  const queued=()=>{
    if(!active())return
    channel.postMessage('pending')
    if(!navigator.onLine){show('Offline · Saved locally');return}
    show('Changes pending')
    schedule(300)
  }
  const online=()=>void run()
  const foreground=()=>{
    if(document.visibilityState==='visible' && navigator.onLine && !running &&
       Date.now()-(view.last??0)>30000)schedule(350)
  }
  const offline=()=>{clearTimeout(timer);show('Offline · Saved locally')}
  const stop=()=>{
    live=false
    clearTimeout(timer)
    channel.close()
    window.removeEventListener(wake,queued)
    document.removeEventListener('visibilitychange',foreground)
    window.removeEventListener('online',online)
    window.removeEventListener('offline',offline)
    sessionSignal.removeEventListener('abort',stop)
    manual=()=>{}
  }
  channel.onmessage=async event=>{
    if(!active())return
    if(event.data==='pending'){
      show(navigator.onLine?'Changes pending':'Offline · Saved locally')
      if(navigator.onLine&&!running)schedule(1500)
      return
    }
    if(event.data==='attention'){show('Sync needs attention');return}
    clearTimeout(timer)
    try{
      const {state,first}=await snapshot(id)
      if(!active())return
      if(state.legacy||state.conflict){show('Sync needs attention');return}
      if(first&&!running)schedule(300)
      mirror(state.prefs,true)
      if(!running&&!first&&state.last&&navigator.onLine)show('All changes synced',undefined,state.last)
    }catch{show('Sync needs attention')}
  }
  manual=()=>void run(true)
  window.addEventListener(wake,queued)
  if(import.meta.env.DWEAR_CLOUD_SYNC)document.addEventListener('visibilitychange',foreground)
  window.addEventListener('online',online)
  window.addEventListener('offline',offline)
  sessionSignal.addEventListener('abort',stop,{once:true})
  const ready=import.meta.env.DWEAR_CLOUD_SYNC?unlockEmptyAccount(id):Promise.resolve()
  void ready.then(()=>snapshot(id)).then(({state})=>{
    if(!active())return
    if(!state.legacy && Object.keys(state.prefs).length)mirror(state.prefs,true)
    void run()
  }).catch(()=>show('Sync needs attention'))
  return stop
}
