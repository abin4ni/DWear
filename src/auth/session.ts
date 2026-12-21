import { hashFor, matchPage, pageFor } from '../routes'
import { authKey, configured, createAuth, timed, trustedRedirect } from './client'

const pending=authKey+'.pending'
const base=new URL(import.meta.env.BASE_URL,location.origin).href
const allowed=['https://dwear.pages.dev/','https://abin4ni.github.io/DWear/',
  'http://127.0.0.1:5173/',
  'http://127.0.0.1:4173/DWear/','http://127.0.0.1:4204/DWear/']
const failed='Sign-in unavailable. Continue as guest or try again online.'
const cancelled='Sign-in cancelled. You can continue as guest.'
let auth:Awaited<ReturnType<typeof createAuth>>|undefined
let identity:{id:string;name:string}|undefined
let notice=''
let leaving=false
let unmount=()=>{}
const lifetime=new AbortController()
export const sessionSignal=lifetime.signal
export const syncBuild=import.meta.env.MODE==='sync-test'
const consentKey=()=>scoped('dwear.cloud.v1')
type Consent='enabled'|'paused'
let consent:Consent|undefined
const primarySite=()=>!!identity && !leaving &&
  base==='https://dwear.pages.dev/' && location.pathname==='/' && !window.frameElement && window.top===window.self
export const cloudAvailable=()=>import.meta.env.DWEAR_CLOUD_SYNC && primarySite()
export const syncEnabled=()=>(syncBuild || import.meta.env.DWEAR_CLOUD_SYNC) && !!identity && !leaving && (syncBuild || (cloudAvailable() && !!consent))
export const paused=()=>primarySite() && consent==='paused'
// A rollback keeps local edits in the same FIFO, without enabling transport.
export const queueEnabled=()=>syncEnabled() || paused()
export function setCloudConsent(next:Consent){
  if(!cloudAvailable() || (next==='paused'&&!consent))throw Error('Sign in again.')
  if(next==='enabled' && (!navigator.locks || typeof BroadcastChannel==='undefined'))throw Error('Sync is unavailable in this browser.')
  try{localStorage.setItem(consentKey(),next)}catch{throw Error('Unable to save this device setting.')}
  restart()
}

// Recheck owner and consent after SDK refresh, immediately before each request.
export async function cloudHeaders(id:string){
  if(!auth||!cloudAvailable()||consent!=='enabled'||id!==owner())return
  const {data,error}=await timed(auth.getSession())
  const session=data.session
  if(error||!session||session.user.id!==id||session.user.is_anonymous||session.user.role!=='authenticated'||
    !cloudAvailable()||localStorage.getItem(consentKey())!=='enabled'||id!==owner())return
  return {apikey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,Authorization:'Bearer '+session.access_token}
}
let isolatedLogout: (()=>void)|undefined
export const account=()=>identity
export const owner=()=>identity?.id??'guest'
export const scoped=(key:string)=>identity ? key+'.'+identity.id : key
export const initialNotice=()=>notice
export const canLogin=()=>!!auth && allowed.includes(base)
export function loginHelp(){
  if(!configured)return 'Google sign-in is not configured. Guest mode is available.'
  if(!allowed.includes(base))return 'Open an approved DWear address to sign in.'
  return auth?'':failed
}
export async function login(hasGuestData:boolean) {
  if(!auth || !canLogin() || !navigator.onLine)throw new Error(failed)
  try{
    const {data,error}=await timed(auth.signInWithOAuth({provider:'google',options:{redirectTo:base,skipBrowserRedirect:true}}))
    if(error) throw error
    const dest=trustedRedirect(data.url)
    sessionStorage.setItem(pending,JSON.stringify({route:hashFor(pageFor(location.hash)),time:Date.now(),hasGuestData}))
    location.assign(dest)
  }catch{throw new Error(failed)}
}
function shut(){
  leaving=true
  lifetime.abort()
  document.getElementById('root')!.style.visibility='hidden'
  unmount()
}
function restart(){
  if(leaving)return
  shut()
  location.reload()
}
export function expireSyncSession(){
  if(!syncEnabled())return
  // A persistent API 401 must not create a page reload loop.
  if(cloudAvailable()){
    consent='paused'
    try{localStorage.setItem(consentKey(),'paused')}catch{/* This document still stops. */}
  }
  try{isolatedLogout?.()}finally{restart()}
}
export async function logout(){
  shut()
  isolatedLogout?.()
  try{
    if(auth)await timed(auth.signOut({scope:'local'}),5000)
  }catch{ /* Local cleanup is required even offline. */ }
  try{
    localStorage.removeItem(authKey)
    localStorage.removeItem(authKey+'-code-verifier')
    localStorage.removeItem(authKey+'-user')
    sessionStorage.removeItem(pending)
  }finally{history.replaceState(null,'',base+'#/wardrobe');location.reload()}
}

// One owner per document. A switch never rebinds an old async task to a new DB.
export async function bootstrap(dispose:()=>void){
  unmount=dispose
  if(syncBuild){
    // The launcher keeps both passwords and bearer tokens out of browser storage.
    const test=(window as Window & {__dwearTrial?:{owner:string;expires:number;label:string;run:string}}).__dwearTrial
    if(location.hostname!=='127.0.0.1'||!test||!/^([a-f0-9-]{36})$/.test(test.owner))return
    const stopKey='dwear.trial.stop.'+test.run
    if(localStorage.getItem(stopKey)||!(test.expires>Date.now()))return
    identity={id:test.owner,name:test.label}
    isolatedLogout=()=>localStorage.setItem(stopKey,'1')
    window.addEventListener('storage',e=>{if(e.key===stopKey || e.key===null)restart()})
    window.setTimeout(restart,Math.min(2147483647,test.expires-Date.now()))
    window.addEventListener('pagehide',()=>lifetime.abort())
    window.addEventListener('pageshow',e=>{if(e.persisted)restart()})
    return
  }
  const query=new URLSearchParams(location.search)
  const hash=new URLSearchParams(location.hash.slice(1))
  const code=query.get('code')
  const error=query.get('error')||hash.get('error')
  const callback=query.has('code')||!!error||hash.has('access_token')||hash.has('refresh_token')||query.has('error_description')
  if(callback || location.search || !matchPage(location.hash) && location.hash){
    history.replaceState(null,'',base+(matchPage(location.hash)?location.hash:''))
  }
  if(!configured){if(callback)notice=failed;return}
  try{
    const raw=sessionStorage.getItem(pending)
    sessionStorage.removeItem(pending)
    const state=raw && JSON.parse(raw)
    if(state && matchPage(state.route))history.replaceState(null,'',base+state.route)
    const expired=state && Date.now()-state.time>10*60000
    if(error || (state&&!code))notice=error && error!=='access_denied'?failed:cancelled
    else if(callback && (!state||expired||!code))notice='Sign-in expired or already used. Please try again.'
    if(!navigator.onLine)throw new Error()
    auth=await createAuth()
    if(code && state && !expired && !error && allowed.includes(base)){
      const result=await timed(auth.exchangeCodeForSession(code))
      if(result.error || !result.data.session)throw new Error()
    }
    const {data,error:sessionError}=await timed(auth.getSession())
    if(sessionError)throw sessionError
    if(data.session){
      const verified=await timed(auth.getUser())
      const user=verified.data.user
      if(verified.error||!user||user.id!==data.session.user.id||
        !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(user.id))throw new Error()
      if(user.is_anonymous)throw new Error()
      const name=user.user_metadata?.full_name
      identity={id:user.id,name:typeof name==='string'&&name.trim()?name.slice(0,80):'Google account'}
      if(primarySite()){
        const saved=localStorage.getItem(consentKey())
        if(saved==='enabled'||saved==='paused'){
          consent=cloudAvailable()?saved:'paused'
          if(saved!==consent)localStorage.setItem(consentKey(),consent)
        }
      }
      if(state?.hasGuestData && code)notice='Your guest wardrobe stays on this device. Sign out to use it. Nothing was uploaded.'
    }
    let expiry:number|undefined
    function schedule(seconds?:number){
      clearTimeout(expiry)
      if(seconds)expiry=window.setTimeout(restart,Math.max(1000,seconds*1000-Date.now()+1000))
    }
    schedule(data.session?.expires_at)
    auth.onAuthStateChange((_event,session)=>{
      if(leaving)return
      if(session?.user.id!==identity?.id)restart()
      else schedule(session?.expires_at)
    })
    window.addEventListener('storage',e=>{
      if(primarySite() && (e.key===consentKey()||e.key===null)){restart();return}
      if(e.key!==authKey && e.key!==null)return
      try{
        const id=JSON.parse(localStorage.getItem(authKey)||'null')?.user?.id
        if(id!==identity?.id)restart()
      }catch{restart()}
    })

  }catch{identity=undefined;notice=failed}
  // A change between verification and subscription must never expose an old owner.
  if(identity){
    try{
      if(JSON.parse(localStorage.getItem(authKey)||'null')?.user?.id!==identity.id)restart()
    }catch{restart()}
  }
  window.addEventListener('pagehide',()=>{document.getElementById('root')!.style.visibility='hidden'})
  window.addEventListener('pageshow',e=>{if(e.persisted)restart()})
}
