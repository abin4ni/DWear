import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv } from 'vite'

export function readCloudflareHeaders(service) {
  const [pattern,...rules]=readFileSync('dist/_headers','utf8').trim().split(/\r?\n/)
  assert.equal(pattern,'/*')
  const headers={}
  for(const line of rules){
    const at=line.indexOf(': ')
    assert.ok(line.startsWith('  ') && at>2)
    const name=line.slice(0,at).trim()
    assert.ok(!Object.hasOwn(headers,name))
    headers[name]=line.slice(at+2)
  }
  assert.equal(headers['Referrer-Policy'],'no-referrer')
  assert.equal(headers['X-Frame-Options'],'DENY')
  assert.equal(headers['X-Content-Type-Options'],'nosniff')
  const csp=headers['Content-Security-Policy']
  const directives=csp.split('; ')
  const allowed=["'self'",service,'https://geocoding-api.open-meteo.com','https://api.open-meteo.com'].filter(Boolean)
  assert.ok(directives.includes('connect-src '+allowed.join(' ')))
  for(const rule of ["script-src 'self'","worker-src 'self'","frame-ancestors 'none'","object-src 'none'","base-uri 'none'"]){
    assert.ok(directives.includes(rule))
  }
  assert.doesNotMatch(csp,/unsafe-inline|unsafe-eval|sb_publishable_|sb_secret_|\*/)
  return headers
}

if(import.meta.main){
  const env=loadEnv('production','.','VITE_SUPABASE_')
  const url=env.VITE_SUPABASE_URL?.trim()
  const headers=readCloudflareHeaders(url&&env.VITE_SUPABASE_PUBLISHABLE_KEY?new URL(url).origin:null)
  console.log('PASS Cloudflare rule, headers, exact connection and script policy')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
  try{
    const page=await browser.newPage({serviceWorkers:'block'})
    let external=0
    await page.addInitScript(()=>{
      window.violations=[]
      document.addEventListener('securitypolicyviolation',e=>window.violations.push(e.effectiveDirective))
    })
    const base='https://dwear.pages.dev/'
    await page.route('**/*',route=>{
      if(route.request().url()===base)return route.fulfill({headers,contentType:'text/html',
        body:'<p style="margin:auto">DWear</p><script>window.unexpected=true</script><img src="https://fixture.invalid/image.png">'})
      external++
      return route.abort()
    })
    await page.goto(base)
    await page.evaluate(()=>fetch('https://fixture.invalid/').catch(()=>{}))
    await page.waitForFunction(()=>window.violations.length>=3,null,{timeout:5000})
    assert.deepEqual(await page.evaluate(()=>window.violations.sort()),['connect-src','img-src','script-src-elem'])
    assert.equal(await page.evaluate(()=>!!window.unexpected),false)
    assert.equal(external,0)
    console.log('PASS Chrome refused unapproved script, image and fetch before network')
  }finally{await browser.close()}
}
