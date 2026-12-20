const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const configured = Boolean(url && key)
export const authKey = 'dwear.auth.' + (url ? new URL(url).hostname : 'disabled')

export async function timed<T>(operation:Promise<T>,ms=12000) {
  let timer:number|undefined
  try {
    return await Promise.race([operation,new Promise<never>((_,reject)=>{
      timer=window.setTimeout(()=>reject(new Error('Timeout')),ms)
    })])
  } finally { clearTimeout(timer) }
}
export async function createAuth() {
  const sdk=await timed(import('@supabase/supabase-js'))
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
