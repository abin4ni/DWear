// Official UMD distribution. No third-party requests for unconfigured builds.
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const configured = Boolean(url && key)
export const authKey = 'dwear.auth.' + (url ? new URL(url).hostname : 'disabled')
type User = { id:string; user_metadata?: {full_name?:string} }
type Session = {user:User; expires_at:number}
type Result<T> = Promise<{data:T; error:unknown}>
type Auth = {
  getSession():Result<{session:Session|null}>
  getUser():Result<{user:User|null}>
  signInWithOAuth(options:{provider:'google';options:{redirectTo:string;skipBrowserRedirect:true}}):Result<{url:string}>
  exchangeCodeForSession(code:string):Result<{session:Session|null}>
  signOut(options:{scope:'local'}):Promise<{error:unknown}>
  onAuthStateChange(fn:(event:string, session:Session|null)=>void):unknown
}
type Library={createClient:(url:string,key:string,options:object)=>{auth:Auth}}

export async function timed<T>(operation:Promise<T>,ms=12000) {
  let timer:number|undefined
  try {
    return await Promise.race([operation,new Promise<never>((_,reject)=>{
      timer=window.setTimeout(()=>reject(new Error('Timeout')),ms)
    })])
  } finally { clearTimeout(timer) }
}
export async function createAuth():Promise<Auth> {
  const sdk=await timed(new Promise<Library>((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1'
    script.referrerPolicy='no-referrer'
    script.onload=()=>resolve((window as Window & {supabase?:Library}).supabase!)
    script.onerror=()=>reject(new Error('SDK unavailable'))
    document.head.append(script)
  }))
  return sdk.createClient(url,key,{
    auth:{storageKey:authKey,flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,debug:false},
    global:{fetch:async(input:RequestInfo|URL,init?:RequestInit)=>{
      const controller=new AbortController()
      const timer=setTimeout(()=>controller.abort(),9000)
      try { return await fetch(input,{...init,signal:controller.signal,referrerPolicy:'no-referrer'}) }
      finally { clearTimeout(timer) }
    }}
  }).auth
}
export function trustedRedirect(value:string) {
  const target=new URL(value)
  if(target.origin!==url || target.pathname!=='/auth/v1/authorize') throw new Error('Unexpected redirect')
  return target.href
}
