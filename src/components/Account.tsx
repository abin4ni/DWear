import { useState } from 'react'
import { account, login, loginHelp, logout, canLogin } from '../auth/session'
import { Dialog } from './Dialog'
import { Icon } from './Icon'
import panel from './Panel.module.css'
import css from './Account.module.css'

export function Account({open}:{open:()=>void}) {
  const user=account()
  if(!user)return <button className={panel.entry} onClick={open}>Sign in <Icon name="right" size={16}/></button>
  return <>
    <div className={css.account}>
      <span aria-hidden="true">{Array.from(user.name)[0].toUpperCase()}</span>
      <div>{user.name}<small>Cloud Sync · Not enabled</small></div>
    </div>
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
      <p>Cloud Sync · Not enabled<br/>{hasData?'Guest data stays separate on this device. Nothing will be moved or uploaded.':'Your wardrobe stays on this device.'}</p>
      <button disabled={busy||!canLogin()} onClick={async()=>{
        setBusy(true)
        try{await login(hasData)}catch{setError('Cannot sign in. Check your connection and retry.');setBusy(false)}
      }}>{busy?'Connecting…':'Continue with Google'}</button>
      <button disabled={busy} onClick={close}>Continue as guest</button>
      {(error||loginHelp())&&<p role="status">{error||loginHelp()}</p>}
    </div>
  </Dialog>
}
