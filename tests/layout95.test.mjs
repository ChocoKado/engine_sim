import test from 'node:test'
import assert from 'node:assert/strict'
import {controlGeometry,defaultLayout,layoutLimits} from '../src/controlGeometry.ts'

const defaults=defaultLayout()
test('Mobile controls keep accessible thumb targets, safe areas and HUD separation at all slider extremes',()=>{
  // width, height, safe side, bottom and top inset in CSS pixels
  const screens=[[667,375,16,12,10],[844,390,47,21,10],[844,300,44,21,8],
    [932,430,59,21,11],[568,256,14,11,8],[1280,720,30,22,18],[390,844,12,34,47]]
  for(const [w,h,x,b,t] of screens){
    for(let mask=0;mask<2**layoutLimits.length;mask++){
      const layout=defaultLayout()
      layoutLimits.forEach(([key,,min,max],i)=>layout[key]=mask&(1<<i)?max:min)
      const {inset,bank,bottom,travel,button,gap,top}=controlGeometry(layout,w,h,x,b,t)
      assert.ok(inset>=x&&bottom>=b)
      assert.ok((bank-gap)/2>=44-1e-6,'MT brake and clutch must both fit')
      assert.ok(button>=38&&travel>=80)
      assert.ok(h-bottom-travel-button-gap>=top-1e-6,'controls should stay below the road HUD')
      if(w>h)assert.ok(inset+bank<=w*.25-4+1e-6,'Formula wheel uses the central half')
      else assert.ok(2*(inset+bank)+gap<=w+1e-6,'two banks must not overlap')
    }
  }
})

test('Layout sliders affect real hit areas and mirroring does not resize them',()=>{
  const bounds=changes=>controlGeometry({...defaults,...changes},932,430,23,13,12)
  const base=bounds({})
  assert.equal(defaults.gas,'right')
  assert.equal(defaults.shifts,'left')
  assert.ok(bounds({width:120}).bank>base.bank)
  assert.ok(bounds({travel:80}).travel<base.travel)
  assert.ok(bounds({buttons:115}).button>base.button)
  assert.ok(bounds({inset:4}).inset>base.inset)
  assert.ok(bounds({rise:5}).bottom>base.bottom)
  for(const shifts of ['left','split','right'])assert.deepEqual(bounds({gas:'left',shifts}),base)
})
