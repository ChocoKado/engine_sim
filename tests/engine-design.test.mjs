import test from 'node:test'
import assert from 'node:assert/strict'
import {cars,Simulation} from '../src/sim.ts'
import {blueprint,buildEstimate,buildPrice,design,designReport,rateDesign,problem} from '../src/projects.ts'
import {engineeringCost,engineMass,rotatingMass,strength,compressorEfficiency} from '../src/engineering.ts'
import {previewPull} from '../src/dyno.ts'

test('Engine mass, estimated production cost, chamber volume and ratings track the selected parts',()=>{
  const designA={...blueprint(),bore:86,stroke:86,compression:10,engineering:{block:1,crankWeight:10}}
  const designB={...designA,compression:13,boost:1.65,engineering:{block:2,crankWeight:25,rodWeight:760,pistonWeight:460}}
  const a=rateDesign(design(designA)),b=rateDesign(design(designB))
  const reportA=designReport(a),reportB=designReport(b)
  assert.ok(reportA.mass<reportB.mass&&a.mass<b.mass)
  assert.equal(b.mass-a.mass,engineMass(b)-engineMass(a))
  assert.ok(Math.abs(reportA.chamberCc-55.51)<.1)
  assert.ok(reportB.chamberCc<reportA.chamberCc&&reportB.reliability<reportA.reliability)
  assert.ok(reportA.score>0&&reportB.score<100&&reportA.score!==reportB.score)
  assert.ok(buildEstimate(designA)<buildEstimate(designB)&&buildPrice(designB)===0)
  assert.ok(rotatingMass(designA.engineering)<rotatingMass(designB.engineering))
  assert.ok(strength(designA.engineering).crank<strength(designB.engineering).crank)
  assert.ok(problem({...designA,boost:4})&&problem({...designA,engineering:{duration:321}}))
})

test('SOHC/DOHC and variable timing have different curves, high overlap roughens idle and VVT softens it',()=>{
  const stock=cars[0].stock
  const dyno=engineering=>previewPull(0,{...stock,engineering})
  const plain=dyno({})
  assert.equal(plain.hp,dyno({head:1,lift:10,duration:256,unequalHeader:false}).hp)
  assert.ok(dyno({head:0}).hp<plain.hp)
  assert.ok(dyno({head:2}).nm>plain.nm)
  assert.ok(dyno({unequalHeader:true}).hp<plain.hp)
  assert.ok(dyno({chamber:1}).hp<dyno({chamber:2}).hp)
  assert.ok(dyno({lift:12}).hp>plain.hp)
  const roughness=engineering=>{
    const s=new Simulation(0,{...stock,engineering})
    const rpm=[]
    for(let i=0;i<240;i++){s.step(1/60,0,'road');rpm.push(s.rpm)}
    return Math.max(...rpm)-Math.min(...rpm)
  }
  const race=roughness({duration:316,head:1})
  assert.ok(race>roughness({})*2&&race>roughness({duration:316,head:2})*1.3)
})

test('Blueprint boost and compressor hardware affect actual output, invalid header and component values are rejected',()=>{
  const low={...blueprint(),boost:.4},high={...low,boost:1.1}
  assert.ok(rateDesign(design(high)).referenceHp>rateDesign(design(low)).referenceHp)
  assert.notEqual(compressorEfficiency({impeller:55},.8,1),compressorEfficiency({impeller:42},.8,1))
  const base=cars[1].stock
  for(const engineering of [{unequalHeader:'yes'},{head:3},{pistonWeight:90},{lift:10.15},{crankWeight:31}]){
    assert.equal(engineeringCost(base,{...base,engineering},base),Infinity)
  }
  assert.equal(engineeringCost(base,{...base,engineering:{unequalHeader:true}},base),180)
})
