import assert from 'node:assert/strict'
import { railGeometry, placement } from '../src/components/rackGeometry.ts'

for (const width of [320,390,430,767,768,820,1180,1440]) {
  const rail = railGeometry(width, 480)
  const [,left,y,,mid,cy,right,end] = rail.path.split(' ').map(Number)
  assert.equal(left, width-right)
  assert.equal(y,end)
  assert.ok(rail.delta>0 && rail.delta<=.021*rail.span)
  assert.equal(placement(rail,0).y,y+rail.delta)
  for(let n=-400;n<=400;n++){
    const p=placement(rail,n/100)
    const t=(p.x-left)/(right-left)
    const at=(a,b,c)=>a*(1-t)**2+2*b*(1-t)*t+c*t*t
    assert.ok(Math.hypot(at(left,mid,right)-p.x,at(y,cy,end)-p.y)<1e-8)
    if(n)assert.ok(p.scale<1)
  }
}
console.log('PASS 6408 projected anchors on fixed downward quadratics')
