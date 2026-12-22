import assert from 'node:assert/strict'
import {createServer} from 'vite'

const vite=await createServer({server:{middlewareMode:true,watch:null,hmr:false},optimizeDeps:{noDiscovery:true,include:[]}})
try {
  const {journalReport}=await vite.ssrLoadModule('/src/data/journalReport.ts')
  const piece=(id,color,status='Available',demo=false)=>({id,color,status,demo})
  const a=piece('A','Blue'), b=piece('B','Ivory','Laundry'), c=piece('C','Unmapped')
  const d=piece('D',''), e=piece('E','Red'), f=piece('F','Black')
  const lost=piece('X','White'), demo=piece('demo','Pink','Available',true)
  const items=[{...a,color:'Green'},b,c,d,e,f,demo]
  const entry=(date,top,bottom,shoes,outerwear)=>({
    date,source:top.demo?'demo':'personal',updatedAt:1,outfit:{top,bottom,shoes,outerwear}
  })
  const entries=[
    entry('2024-01-31',e,b),
    entry('2024-02-01',a,b,c,lost),
    entry('2024-02-02',a,b,a),
    entry('2024-02-02',a,b,a),
    entry('2024-02-29',a,d),
    entry('2024-02-30',e,f),
    entry('2024-02-04',demo,demo),
    entry('2024-03-01',e,b)
  ]
  const expected={days:3,pieces:5,used:4,total:6,usage:67,last:'2024-02-29',
    order:[['A',3,false],['B',2,false],['D',1,false],['C',1,false],['X',1,true]],
    colours:[['blue',3],['ivory',2],['unknown',2],['white',1]],totalColours:8,
    never:['F'],skipped:['E'],less:['C','D']}
  console.log('Synthetic fixture',JSON.stringify({items,entries}))
  console.log('Expected February',JSON.stringify(expected))
  const summary=r=>({
    days:r.recorded,pieces:r.ranked.length,used:r.used,total:r.total,usage:r.usage,last:r.last,
    order:r.ranked.map(x=>[x.piece.id,x.count,x.historical]),colours:r.colours,totalColours:r.totalColours,
    never:r.never.map(p=>p.id),skipped:r.skipped.map(p=>p.id),less:r.less.map(x=>x.piece.id)
  })
  assert.deepEqual(summary(journalReport(items,entries,'2024-02')),expected)
  console.log('PASS leap month, valid dates, unique days and IDs, laundry denominator, deleted, demo excluded, snapshot colours, rediscovery')
  assert.deepEqual(summary(journalReport(items,[...entries].reverse(),'2024-02')),expected)
  console.log('PASS stable ranking by days / last date / ID, independent of input order')
  const zero=journalReport([demo],entries,'2024-02')
  assert.equal(zero.usage,null)
  assert.equal(zero.ranked.length,5)
  assert.equal(journalReport(items,entries,'2023-02').recorded,0)
  assert.equal(journalReport(items,entries,'2023-02').usage,0)
  console.log('PASS empty denominator vs empty month')
  const all=journalReport(items,entries)
  assert.equal(all.recorded,5)
  assert.equal(all.usage,83)
  assert.equal(all.last,'2024-03-01')
  assert(!all.never.some(p=>p.status==='Laundry'))
  console.log('PASS all-time totals and other months')
} finally {await vite.close()}
