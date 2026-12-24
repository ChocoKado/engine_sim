import test from 'node:test'
import assert from 'node:assert/strict'
import {cars} from '../src/data.ts'
import {bodyDrop,bodyPalette,defaultLook,drawCar} from '../src/cars.ts'

// This renderer uses only integral rectangles and transparent blits. Replay
// them into a tiny buffer to exercise the actual geometry without browser APIs.
function surface(){
  const pixels=new Uint32Array(196*64)
  return {
    pixels,globalAlpha:1,save(){},restore(){},getContext(){return this},
    fillRect(x,y,w,h){
      assert.ok([x,y,w,h].every(Number.isInteger))
      assert.ok(x>=0&&y>=0&&x+w<=196&&y+h<=64)
      assert.match(this.fillStyle,/^#[\da-f]{6}$/i)
      const color=0xff000000|parseInt(this.fillStyle.slice(1),16)
      for(let row=y;row<y+h;row++)pixels.fill(color,196*row+x,196*row+x+w)
    },
    drawImage(src,x,y){
      src.pixels.forEach((color,i)=>{
        if(!color)return
        const index=i+x+y*196
        assert.ok(index>=0&&index<pixels.length)
        pixels[index]=color
      })
    }
  }
}

function render(car,look,squat=0,front=0,lights){
  const target=surface()
  drawCar(target,car.sprite,0,squat,car.paint,front,look,0,lights)
  return target.pixels
}

test('Each factory body retains its silhouette with matching paint and wheels',t=>{
  globalThis.document={createElement:surface}
  t.after(()=>{delete globalThis.document})
  const silhouettes=new Set()
  const look={...defaultLook(),color:'#1645ee',wheel:1}
  for(const car of cars){
    const pixels=render(car,look)
    assert.ok(pixels.filter(Boolean).length>5500)
    silhouettes.add(pixels.map(p=>p?1:0).join(''))
  }
  assert.equal(silhouettes.size,cars.length)
})

test('Paint, wheels, suspension and aero change independent layers without moving the contact patch',t=>{
  globalThis.document={createElement:surface}
  t.after(()=>{delete globalThis.document})
  const car=cars[0],original=render(car,defaultLook())
  for(const patch of [{color:'#372981'},{wheel:2},{ride:-40},{aero:1},{aero:2}]){
    const pixels=render(car,{...defaultLook(),...patch})
    assert.ok(pixels.some((c,i)=>c!==original[i]))
  }
  assert.deepEqual(render(car,defaultLook()),original)
  for(const model of cars)for(const ride of [-60,20])for(const aero of [0,1,2]){
    const look={...defaultLook(),ride,aero}
    const pixels=render(model,look,ride<0?2:-1)
    for(const x of [37,156])assert.equal(pixels[63*196+x],0xff0b0c18)
  }
  const turning=render(car,defaultLook(),0,Math.PI/4)
  assert.ok(turning.some((c,i)=>c!==original[i]))
  assert.ok(turning.every((c,i)=>c===original[i]||i%196>135))
})

test('Shared geometry and custom colors are safe across project cars',()=>{
  const spec=defaultLook()
  spec.ride=-60
  assert.equal(bodyDrop(0,spec),3)
  assert.equal(bodyDrop(0,defaultLook()),0)
  assert.equal(bodyPalette(0,'#020406')[3],'#020406')
  assert.deepEqual(bodyPalette(3,'invalid'),bodyPalette(3,''))
})

test('Body parts, rim diameter, tyre depth and custom numbers compose on every closed-wheel car',t=>{
  globalThis.document={createElement:surface}
  t.after(()=>{delete globalThis.document})
  const fleet=cars.filter(c=>!c.openWheel)
  assert.equal(fleet.filter(c=>c.id>=16).length,31)
  for(const c of fleet){
    const look=defaultLook(),original=render(c,look)
    for(const patch of [{hood:1},{hood:2},{wing:2},{wing:3},{stripe:1},{stripe:2},{stripe:3},{stripe:4},
      {number:'09'},{rimSize:15},{rimSize:21},{tireWidth:195},{tireWidth:245},{tireWidth:305}]){
      const pixels=render(c,{...look,...patch})
      assert.ok(pixels.some((v,i)=>v!==original[i]),c.name+' '+JSON.stringify(patch))
      for(const x of [37,156])assert.equal(pixels[63*196+x],0xff0b0c18)
    }
    assert.deepEqual(render(c,look),original)
    assert.notDeepEqual(render(c,{...look,number:'08'}),render(c,{...look,number:'09'}))
  }
})

test('Dynamic lighting is isolated from the cached body, including at ride height extremes',t=>{
  globalThis.document={createElement:surface}
  t.after(()=>{delete globalThis.document})
  for(const c of cars)for(const ride of [-60,20]){
    const look={...defaultLook(),ride}
    const draw=(lights,lightMode=0)=>render(c,{...look,lightMode},ride<0?2:-1,0,lights)
    const dark=draw({}),night=draw({headlights:true})
    assert.notDeepEqual(dark,night)
    assert.notDeepEqual(night,draw({headlights:true,brake:true}))
    assert.deepEqual(night,draw({},1))
    assert.deepEqual(dark,draw({headlights:true},2))
    if(!c.openWheel){
      assert.notDeepEqual(dark,draw({signal:true,now:0}))
      assert.deepEqual(dark,draw({signal:true,now:400}))
    }
    assert.deepEqual(dark,draw({}))
  }
})
