import test from 'node:test'
import assert from 'node:assert/strict'
import {cars,mods} from '../src/data.ts'
import {previewPull} from '../src/dyno.ts'
import {Simulation} from '../src/sim.ts'

for (const car of cars) {
  test(car.name+' '+car.code+' preview matches the stock dyno and reference ratings',()=>{
    const setup=Object.freeze({...car.stock})
    const pull=previewPull(car.id,setup)
    assert.ok(Math.abs(pull.hp/car.referenceHp-1)<.02,'hp '+pull.hp)
    assert.ok(Math.abs(pull.nm/car.referenceNm-1)<.02,'Nm '+pull.nm)
    // Low-revving classics have fewer 45–70 rpm intervals in a sweep.
    assert.ok(pull.points.length>Math.min(85,Math.floor((car.redline-car.idle-150)/60)))
    assert.ok(pull.points.at(-1)[0]>car.redline-130)
    assert.ok(pull.points.every(([rpm,hp,nm],i,pts)=>
      Number.isFinite(rpm+hp+nm) && hp>=0 && nm>=0 &&
      (!i || (rpm-pts[i-1][0]>45 && rpm-pts[i-1][0]<70))))

    const s=new Simulation(car.id,{...setup,damage:false})
    const readings=[]
    for(let i=0;i<480 && s.rpm<s.redline-60;i++){
      s.step(1/60,1,'dyno')
      readings.push([s.rpm,s.hp,s.torque])
    }
    assert.equal(pull.hp,Math.max(...readings.map(row=>row[1])))
    assert.equal(pull.rpm,readings.find(row=>row[1]===pull.hp)[0])
    assert.equal(pull.nm,Math.max(...readings.map(row=>row[2])))
  })
}

test('preview cache isolates callers and tuning never mutates the supplied setup',()=>{
  const {stock,redline}=cars[0]
  const original=previewPull(0,stock)
  const copy=previewPull(0,{...stock})
  copy.points[0][0]=-1
  original.hp=-1
  const restored=previewPull(0,stock)
  assert.ok(restored.hp>0 && restored.points[0][0]>0)
  const tune=Object.freeze({...stock,ecu:2,pipe:2,induction:'turbo',boost:1.3,damage:true})
  const upgraded=previewPull(0,tune)
  assert.ok(upgraded.points.at(-1)[0]>redline+mods.ecu[2].rpm-130)
  assert.ok(upgraded.hp>restored.hp)
  assert.deepEqual(upgraded,previewPull(0,{...tune,damage:false}))
  assert.deepEqual(restored,previewPull(0,stock))
})
