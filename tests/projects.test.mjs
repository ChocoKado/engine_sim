import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {cars,factoryCount} from '../src/data.ts'
import {condition} from '../src/components.ts'
import {catalogue,current,displacementCc,install,litres,newMotor,profile,profiles,quote,setProfile} from '../src/game.ts'
import {Simulation} from '../src/sim.ts'
import {assemble,blueprint,buildPrice,design,displacementBounds,layouts,problem,rateDesign,validOrder} from '../src/projects.ts'
import {drawBay} from '../src/engineBay.ts'
import {MotorMixer} from '../public/audio/mixer.js'

const bank=readFileSync(new URL('../public/audio/motor-bank.wav',import.meta.url))
const samples=Float32Array.from(new Int16Array(bank.buffer,bank.byteOffset+44),v=>v/32768)

function cleanupProjects(){
  cars.length=factoryCount
  for(const p of profiles){
    p.garage.length=factoryCount
    if(p.model>=factoryCount)p.model=p.career?0:1
  }
  setProfile(false)
}

test('All 11 engine layouts design valid motors, align slider steps and report rotary badge displacement',t=>{
  t.after(cleanupProjects)
  setProfile(false)
  for(const [layout,order] of Object.entries(layouts)){
    const [min,max]=displacementBounds(layout)
    for(const cc of [min,Math.round((min+max)/20)*10,max]){
      const b={...blueprint(),layout,order:[...order],cc,induction:layout.endsWith('R')?'turbo':'na'}
      assert.equal(problem(b),'',layout+' '+cc)
      const car=design(b)
      assert.equal(Math.round(car.stock.bore*2),car.stock.bore*2)
      assert.equal(Math.round(car.stock.stroke*10),Math.round(car.stock.stroke*10))
      assert.ok(car.stock.bore>=75&&car.stock.bore<=105)
      assert.ok(car.stock.stroke>=38&&car.stock.stroke<=110)
    }
    const mid=order.length*(layout.endsWith('R')?650:500)
    const car=rateDesign(design({...blueprint(),layout,order:[...order],cc:mid,induction:'turbo'}))
    assert.ok(car.referenceHp>60&&car.referenceNm>80,layout+' output')
    if(layout.endsWith('R')){
      assert.equal(car.rotor,true)
      assert.equal(car.cylinders,order.length*2)
      cars.push(car)
      const shown=Number(litres(car.stock,car.id))
      cars.pop()
      assert.ok(Math.abs(shown-mid/1000)<=.02,layout+' litres '+shown)
    }
  }
  assert.ok(!validOrder([1,2,2,4],4)&&!validOrder([1,2,3],4)&&validOrder([1,3,2],3))
  assert.notEqual(problem({...blueprint(),brand:''}),'')
  assert.notEqual(problem({...blueprint(),order:[1,1,3,4]}),'')
  assert.notEqual(problem({...blueprint(),mass:400}),'')
})

test('Assembling custom and swapped cars preserves donor & host cars, keeps host gearing and isolates profiles',t=>{
  const careerCash=profiles[1].cash
  const hostBefore=structuredClone(profiles[0].garage[0].setup)
  const donorBefore=structuredClone(profiles[0].garage[7].setup)
  t.after(()=>{
    profiles[0].garage[0].setup=hostBefore
    profiles[0].garage[7].setup=donorBefore
    profiles[0].garage[7].wear=0
    profiles[0].garage[7].health.piston=1
    profiles[1].cash=careerCash
    profiles[1].garage[1].owned=false
    cleanupProjects()
  })

  // Sandbox swap: tuned & worn RX-7 13B-REW swapped into custom-geared S2000 chassis.
  setProfile(false)
  profile.model=0
  const customRatios=[3.3,2.15,1.55,1.2,0.98,0.8]
  assert.ok(install({...current().setup,ratios:customRatios,finalDrive:4.44}))
  current().look={color:'#12b4a8',wheel:2,ride:-40,aero:1}

  profile.model=7
  assert.ok(install({...current().setup,ecu:2,pipe:2,hardware:{piston:1,turbo:1}}))
  current().wear=.45
  current().health.piston=.55

  const swap={...blueprint(),brand:'KADO',name:'AP-13B',chassis:0,donor:7,drive:'RWD',mass:1190}
  const built=assemble(swap)
  assert.equal(built.project,true)
  assert.equal(built.rotor,true)
  assert.equal(built.donor,'Mazda RX-7')
  assert.deepEqual(built.gears,customRatios)
  assert.equal(built.final,4.44)
  assert.equal(current().setup.ecu,2)
  assert.equal(current().setup.hardware?.piston,1)
  assert.equal(current().wear,0)
  assert.equal(condition(current().health),1)
  assert.deepEqual(current().look,{color:'#12b4a8',wheel:2,ride:-40,aero:1})
  // Both source cars remain intact in their own slots.
  assert.equal(profile.garage[7].wear,.45)
  assert.equal(profile.garage[0].setup.induction,'na')
  // Career profile does not see the sandbox project car.
  setProfile(true)
  assert.ok(!catalogue().some(c=>c.id===built.id))

  // Career custom build: checks pricing, deducts cash and allows free re-application of stock parts.
  profiles[1].cash=3000
  const expensive={...blueprint(),chassis:0,layout:'V8',order:[...layouts.V8],cc:5000,induction:'twin'}
  assert.ok(buildPrice(expensive)>3000)
  assert.throws(()=>assemble(expensive),/資金不足/)
  profiles[1].cash=8000
  const affordable={...blueprint(),brand:'REV',name:'S1',chassis:0,layout:'I3',order:[3,1,2],cc:1500,induction:'turbo'}
  const cost=buildPrice(affordable)
  const careerCar=assemble(affordable)
  assert.equal(profile.cash,8000-cost)
  assert.equal(profile.model,careerCar.id)
  assert.equal(quote(current().setup),0)
  const motor=newMotor()
  motor.step(1.5,1,'road')
  assert.ok(motor.running&&motor.speed>15)
})

test('Audio mixer renders all 12 factory voices, all 11 project layouts and custom firing orders',()=>{
  const runVoice=(state)=>{
    const mix=new MotorMixer(48000)
    mix.control({samples})
    mix.control({running:true,rpm:5200,throttle:1,load:1,boost:.8,boostTarget:.8,spool:1,exhaust:.4,detail:true,...state})
    const out=Array.from({length:4},()=>[new Float32Array(128),new Float32Array(128)])
    const left=new Float32Array(128*12),right=new Float32Array(128*12)
    for(let b=0;b<12;b++){
      mix.process(out)
      left.set(out[0][0],b*128)
      right.set(out[0][1],b*128)
    }
    assert.ok(left.every(v=>Number.isFinite(v)&&Math.abs(v)<1))
    return [left,right]
  }
  for(const [a,b,cylinders] of [[6,9,6],[7,10,4],[8,11,4],[12,15,6],[13,14,8]]){
    const [la]=runVoice({model:a,cylinders,induction:'turbo',ers:a===15?120:0})
    const [lb]=runVoice({model:b,cylinders,induction:'turbo'})
    const diff=Math.sqrt(la.reduce((s,v,i)=>s+(v-lb[i])**2,0)/la.length)
    assert.ok(diff>.001,a+' vs '+b)
  }
  Object.keys(layouts).forEach((layout,idx)=>{
    const order=layouts[layout]
    const rotor=layout.endsWith('R')
    const cylinders=rotor?order.length*2:order.length
    const fullOrder=rotor?[...order,...order.map(n=>n+order.length)]:order
    const [left]=runVoice({model:factoryCount+idx,cylinders,layout,order:fullOrder,induction:'turbo'})
    const energy=Math.sqrt(left.reduce((s,v)=>s+v*v,0)/left.length)
    assert.ok(energy>.02,layout+' energy '+energy)
  })
  const h4Voice=factoryCount+Object.keys(layouts).indexOf('H4')
  const [boxerL,boxerR]=runVoice({model:h4Voice,cylinders:4,layout:'H4',order:[1,3,2,4],induction:'na'})
  const [evenL,evenR]=runVoice({model:h4Voice,cylinders:4,layout:'H4',order:[1,2,3,4],induction:'na'})
  const stereoDiff=Math.sqrt(boxerL.reduce((s,_,i)=>s+((boxerL[i]-boxerR[i])-(evenL[i]-evenR[i]))**2,0)/boxerL.length)
  assert.ok(stereoDiff>.0005,'firing order changes bank stereo pulse')
})

test('Engine bay inspector renders overhead and cross-section views across inline, V/H and rotary cars',t=>{
  const prevDoc=globalThis.document
  t.after(()=>{
    if(prevDoc)globalThis.document=prevDoc
    else delete globalThis.document
    setProfile(false)
    profile.model=1
  })
  function mockCanvas(w=244,h=154){
    let draws=0
    const ctx={
      imageSmoothingEnabled:true,fillStyle:'#000',
      save(){},restore(){},translate(){},scale(){},
      fillRect(x,y,rw,rh){
        assert.ok([x,y,rw,rh].every(Number.isFinite))
        draws++
      },
      drawImage(){draws++}
    }
    return {width:w,height:h,getContext:()=>ctx,get count(){return draws}}
  }
  globalThis.document={createElement:()=>mockCanvas(64,48)}
  setProfile(false)
  for(const id of [0,2,6,7,8,13,15]){
    profile.model=id
    const draft={...structuredClone(cars[id].stock),hardware:{piston:1,turbo:1,intercooler:1,radiator:1}}
    for(const slot of ['intake','turbo','piston','valves','crank']){
      const canvas=mockCanvas()
      const spots=drawBay(canvas,draft,slot)
      assert.ok(canvas.count>120)
      assert.ok(spots.has('intake')&&spots.has('radiator')&&spots.has('injectors'))
      if(slot==='piston')assert.ok(spots.has('piston')&&spots.has('rod')&&spots.has('crank'))
      for(const [,bounds] of spots)assert.ok(bounds[2]>0&&bounds[3]>0)
    }
  }
})

test('Four Formula eras match regulation displacements and ERS deploys and recharges via braking and charge mode',t=>{
  t.after(cleanupProjects)
  assert.equal(displacementCc(cars[12].stock,12),1494)
  assert.equal(displacementCc(cars[13].stock,13),2997)
  assert.equal(displacementCc(cars[14].stock,14),2396)
  assert.equal(displacementCc(cars[15].stock,15),1598)

  for(const id of [14,15]){
    const full=new Simulation(id,{...cars[id].stock,damage:false})
    const empty=new Simulation(id,{...cars[id].stock,damage:false})
    empty.battery=0
    full.step(4,1,'road')
    empty.step(4,1,'road')
    assert.ok(full.battery<1&&full.ersPower>0,cars[id].name+' deploys battery')
    assert.ok(full.speed>empty.speed+6,cars[id].name+' ERS adds acceleration')

    const drained=full.battery
    full.step(1.1,0,'road',.9)
    assert.ok(full.ersPower<0&&full.battery>drained+.12,cars[id].name+' braking regenerates battery')

    full.battery=.35
    full.ersMode='charge'
    full.step(2,.55,'free')
    assert.ok(full.ersPower<0&&full.battery>.4,cars[id].name+' forced charge harvests crank power')
  }

  // Built high-boost street turbo holds 2.0 bar cleanly without overheating.
  const built=new Simulation(1,{...cars[1].stock,boost:2,size:1,
    hardware:{piston:1,rod:1,crank:1,valves:1,turbo:1,intercooler:1,radiator:1,injectors:1,pump:1}})
  built.step(20,1,'road')
  assert.ok(!built.fault&&built.temp<100&&condition(built.health)>.95)

  // Custom 1.6L 15,000 rpm ERS hybrid project car.
  setProfile(false)
  const customF1=assemble({...blueprint(),brand:'APEX',name:'GP-25',chassis:15,mass:780,cd:.72,area:1.48,
    layout:'V6',order:[...layouts.V6],cc:1600,compression:8.5,redline:15000,induction:'turbo',ers:120})
  assert.equal(customF1.ersKw,120)
  const sim=newMotor()
  sim.step(1.5,1,'road')
  assert.ok(sim.battery<1&&sim.speed>60)
})
