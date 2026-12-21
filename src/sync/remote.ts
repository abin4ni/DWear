import { cloudHeaders, sessionSignal } from '../auth/session'
import { assertActive, type Table } from './queue'

export type Row={
  owner_id:string; record_key:string; version:number; updated_at:string; deleted_at:string|null
  payload:Record<string,unknown>; [key:string]:unknown
}
export class SyncFault extends Error {
  constructor(public kind:'attention'|'retry'|'race'|'session'){super(kind)}
}
export function ensure(condition:unknown):asserts condition {
  if(!condition)throw new SyncFault('attention')
}

// The loopback harness and production transport are mutually exclusive.
export class Remote {
  constructor(readonly id:string){}
  private async send(path:string,method='GET',body?:object){
    assertActive(this.id)
    const controller=new AbortController()
    const cancel=()=>controller.abort()
    sessionSignal.addEventListener('abort',cancel,{once:true})
    const timer=setTimeout(cancel,path.startsWith('/storage/')?90000:15000)
    try {
      const image=body instanceof Blob
      const authorization=import.meta.env.MODE==='sync-test'?{}:await cloudHeaders(this.id)
      if(!authorization)throw new SyncFault('session')
      assertActive(this.id)
      const endpoint=import.meta.env.MODE==='sync-test'?'/__sync':import.meta.env.VITE_SUPABASE_URL
      const response=await fetch(endpoint+path,{
        referrerPolicy:'no-referrer',
        method,credentials:'omit',redirect:'error',signal:controller.signal,cache:'no-store',
        headers:{...authorization,...(image?{'Content-Type':body.type,'x-upsert':'false'}:
          body?{'Content-Type':'application/json',Prefer:'return=representation'}:{})},
        body:image?body:body?JSON.stringify(body):undefined
      })
      if(response.status===401)throw new SyncFault('session')
      if(response.status===409)throw new SyncFault('race')
      if(response.status===408||response.status===429||response.status>=500)throw new SyncFault('retry')
      if(image && response.status===400){
        const reason=await response.json()
        if(['Duplicate','ResourceAlreadyExists'].includes(reason?.error)||String(reason?.statusCode)==='409')
          throw new SyncFault('race')
      }
      ensure(response.ok)
      const data=path.startsWith('/storage/')?await response.blob():await response.json()
      assertActive(this.id)
      return data
    } catch(e){
      if(e instanceof SyncFault)throw e
      throw new SyncFault('retry')
    } finally {
      clearTimeout(timer)
      sessionSignal.removeEventListener('abort',cancel)
    }
  }
  private async rows(table:Table,query:string,method='GET',body?:object):Promise<Row[]>{
    const result=await this.send('/rest/v1/dwear_'+table+'?'+query,method,body)
    ensure(Array.isArray(result))
    for(const row of result){
      ensure(row.owner_id===this.id && typeof row.record_key==='string' && /^[a-zA-Z0-9_.-]{1,256}$/.test(row.record_key))
      ensure(Number.isSafeInteger(row.version)&&row.version>0&&typeof row.updated_at==='string'&&Number.isFinite(Date.parse(row.updated_at)))
      ensure(row.deleted_at===null || typeof row.deleted_at==='string'&&Number.isFinite(Date.parse(row.deleted_at)))
    }
    return result
  }
  private filter(key:string){
    return 'owner_id=eq.'+this.id+'&record_key=eq.'+encodeURIComponent(key)
  }
  async get(table:Table,key:string){
    const rows=await this.rows(table,this.filter(key))
    ensure(rows.length<=1 && (!rows.length||rows[0].record_key===key))
    return rows[0] as Row|undefined
  }
  // Indexed by (owner_id, updated_at, record_key). Include tombstones.
  async latestGarment(){
    const rows=await this.rows('garments','owner_id=eq.'+this.id+
      '&select=owner_id,record_key,version,updated_at,deleted_at&order=updated_at.desc,record_key.desc&limit=1')
    return rows[0] as Row|undefined
  }
  async manifest(table:Table){
    // Revisit the small version index every round. A timestamp watermark alone
    // loses late commits. Never advance durable heads on a partial page.
    const result=new Map<string,Row>()
    let after=''
    for(;;){
      const rows=await this.rows(table,'owner_id=eq.'+this.id+
        '&select=owner_id,record_key,version,updated_at,deleted_at&order=record_key.asc&limit=100'+
        (after?'&record_key=gt.'+encodeURIComponent(after):''))
      if(!rows.length)return result
      for(const row of rows){
        ensure(!result.has(row.record_key))
        result.set(row.record_key,row)
        after=row.record_key
      }
      // Ask for another page even if a server-side cap truncated the response.
    }
  }
  async write(table:Table,key:string,version:number,patch:object){
    const rows=version
      ? await this.rows(table,this.filter(key)+'&version=eq.'+version,'PATCH',{...patch,expected_version:version})
      : await this.rows(table,'','POST',{...patch,owner_id:this.id,record_key:key})
    if(!rows.length)throw new SyncFault('race')
    ensure(rows.length===1&&rows[0].record_key===key&&rows[0].version===version+1)
    return rows[0]
  }
  async image(hash:string,body?:Blob):Promise<Blob>{
    ensure(/^[0-9a-f]{64}$/.test(hash))
    return this.send('/storage/v1/object/'+(body?'':'authenticated/')+'dwear-private/'+this.id+'/sha256/'+hash,
      body?'POST':'GET',body)
  }
}
