import { useState, useSyncExternalStore } from 'react'
import { account, login, loginHelp, logout, canLogin, paused, syncEnabled } from '../auth/session'
import { status, subscribe, syncNow } from '../sync/controller'
import { Dialog } from './Dialog'
import { Icon } from './Icon'
import panel from './Panel.module.css'
import css from './Account.module.css'

export function Account({open}:{open:()=>void}) {
  const user=account()
  const state=useSyncExternalStore(subscribe,status)
  if(!user)return <button className={panel.entry} onClick={open}>Sign in <Icon name="right" size={16}/></button>
  return <>
    <div className={css.account}>
      <span aria-hidden="true">{Array.from(user.name)[0].toUpperCase()}</span>
      <div>{user.name}
        {paused()?<small>Cloud Sync · Paused</small>:syncEnabled()?<small role="status">{state.phase}
          {state.reason&&<><br/>{state.reason}</>}
          {state.last&&<><br/>Last synced · {new Date(state.last).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}</>}
        </small>:<small>Cloud Sync · Not enabled</small>}
      </div>
    </div>
    {syncEnabled()&&!paused()&&<button className={panel.entry} disabled={state.phase==='Syncing…'||!navigator.onLine}
      onClick={syncNow}>Sync now <Icon name="right" size={16}/></button>}
    <button className={panel.entry} onClick={()=>void logout()}>Sign out <Icon name="right" size={16}/></button>
  </>
}

export function Login({close,hasData}:{close:()=>void;hasData:boolean}) {
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  return <Dialog title="Sign in" close={close} busy={busy}>
    <div className={css.login}>
      <img src={import.meta.env.BASE_URL+'brand/dwear.png'} alt="DWear"/>
      <h3>Your wardrobe.<br/><em>Everywhere.</em></h3>
      <p>{import.meta.env.DWEAR_CLOUD_SYNC?'Manage sync in Data & Storage':'Cloud Sync · Not enabled'}<br/>{hasData?'Guest data stays separate on this device. Nothing will be moved or uploaded.':'Your wardrobe stays on this device.'}</p>
      <button disabled={busy||!canLogin()} onClick={async()=>{
        setBusy(true)
        try{await login(hasData)}catch{setError('Cannot sign in. Check your connection and retry.');setBusy(false)}
      }}>{busy?'Connecting…':'Continue with Google'}</button>
      <button disabled={busy} onClick={close}>Continue as guest</button>
      {(error||loginHelp())&&<p role="status">{error||loginHelp()}</p>}
    </div>
  </Dialog>
}
