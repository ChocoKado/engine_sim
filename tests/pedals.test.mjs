import test from 'node:test'
import assert from 'node:assert/strict'
import {Pedal} from '../src/pedals.ts'

function pad(engage = () => true, cancelAmount = 0) {
  const held = new Set(), attrs = {}, number = {}
  const rail = {getBoundingClientRect: () => ({bottom: 230, height: 200})}
  const element = {
    querySelector: selector => ({'.rail': rail, b: number})[selector],
    setPointerCapture: id => held.add(id),
    hasPointerCapture: id => held.has(id),
    releasePointerCapture: id => held.delete(id),
    setAttribute: (key, value) => { attrs[key] = value },
    style: {setProperty: (key, value) => { attrs[key] = value }}
  }
  const pedal = new Pedal(element, engage, cancelAmount)
  const pointer = (type, pointerId, clientY = 230, clientX = 30) => {
    element['on'+type]({type, pointerId, clientX, clientY, button: 0, isPrimary: pointerId === 1, preventDefault(){}})
    if (!['pointerdown','pointermove'].includes(type)) held.delete(pointerId)
  }
  const key = (key, modifiers = {}) => element.onkeydown({key, ...modifiers, preventDefault(){}})
  return {pedal, pointer, key, attrs, number, held}
}

test('Two thumbs independently control accelerator and brake, ignoring stray pointers', () => {
  const gas = pad(), brake = pad()
  gas.pointer('pointerdown', 1, 80)
  brake.pointer('pointerdown', 2, 180)
  gas.pointer('pointerdown', 3, 210)
  gas.pointer('pointermove', 2, 130)
  brake.pointer('pointerup', 1)
  assert.deepEqual([gas.pedal.value, brake.pedal.value], [.75, .25])
  assert.deepEqual([...gas.held], [1])
  assert.deepEqual([...brake.held], [2])
  brake.pointer('pointermove', 2, 120)
  gas.pointer('pointermove', 1, -40)
  assert.deepEqual([gas.pedal.value, brake.pedal.value], [1, .55])
  assert.equal(brake.attrs['--amount'], '55%')
  assert.equal(brake.attrs['aria-valuenow'], '55')
  assert.equal(brake.number.textContent, '55%')
  gas.pointer('pointerup', 1)
  assert.deepEqual([gas.pedal.value, brake.pedal.value], [0, .55])
  brake.pointer('pointermove', 2, 270)
  assert.equal(brake.pedal.value, 0)
})

test('Pin survives normal lift but cancellation and unexpected capture loss release it', () => {
  const {pedal, pointer} = pad()
  pedal.fixed = true
  pointer('pointerdown', 1, 130)
  pointer('pointerup', 1)
  pointer('lostpointercapture', 1)
  assert.equal(pedal.value, .5)
  for (const type of ['pointercancel','lostpointercapture']) {
    pointer('pointerdown', 2, 110)
    assert.equal(pedal.value, .6)
    pointer(type, 2)
    pointer('pointermove', 2, 200)
    assert.equal(pedal.value, 0)
  }
})

test('Keyboard supports precise adjustment and overlapping full-throttle keys', () => {
  const {pedal, key, attrs} = pad()
  key('ArrowUp')
  key('ArrowRight', {shiftKey:true})
  key('PageUp')
  key('ArrowDown')
  key('ArrowLeft', {ctrlKey:true})
  assert.equal(pedal.value, .2)
  pedal.key('Space', true)
  pedal.key('KeyW', true)
  pedal.key('Space', false)
  assert.equal(pedal.value, 1)
  pedal.key('KeyW', false)
  assert.equal(pedal.value, .2)
  key('End')
  assert.equal(attrs['aria-valuetext'], '100%')
  key('Home')
  assert.equal(pedal.value, 0)
})

test('Disabling clears captures and keys; rejected engagement cannot actuate the pad', () => {
  let ready = true
  const {pedal, pointer, held, key} = pad(() => ready)
  pedal.fixed = true
  pointer('pointerdown', 7, 145)
  pedal.key('KeyW', true)
  pedal.enable(false)
  assert.equal(held.size, 0)
  for (const enabled of [false,true]) {
    ready = !enabled
    pedal.enable(enabled)
    pointer('pointerdown', 1, 230)
    key('End')
    pedal.key('Space', true)
    assert.equal(pedal.value, 0)
    assert.equal(held.size, 0)
  }
})

test('Only vertical travel changes opening, with full throttle at the top', () => {
  const {pointer, pedal} = pad()
  pointer('pointerdown', 1, 230)
  assert.equal(pedal.value, 0)
  pointer('pointermove', 1, 130, 15)
  pointer('pointermove', 1, 130, 980)
  assert.equal(pedal.value, .5)
  pointer('pointermove', 1, 30, 15)
  assert.equal(pedal.value, 1)
})

test('The analog clutch supports a bite point, intentional release and safe pointer cancellation',()=>{
  const {pedal,pointer,attrs}=pad(()=>true,100)
  pedal.clear(100)
  assert.equal(pedal.value,1)
  pointer('pointerdown',2,130)
  assert.equal(pedal.value,.5)
  pointer('pointermove',2,156)
  assert.equal(attrs['aria-valuetext'],'37%')
  pointer('pointercancel',2)
  assert.equal(pedal.value,1)
  pedal.key('KeyC',true)
  assert.equal(pedal.value,1)
  pedal.key('KeyC',false)
  assert.equal(pedal.value,0)
  pointer('pointerdown',2,80)
  pointer('pointerup',2)
  assert.equal(pedal.value,0)
})

test('Three captured pointers can independently operate gas, brake and clutch',()=>{
  const gas=pad(),brake=pad(),clutch=pad(()=>true,100)
  gas.pointer('pointerdown',1,30)
  brake.pointer('pointerdown',2,130)
  clutch.pointer('pointerdown',3,48)
  clutch.pointer('pointermove',1,60)
  gas.pointer('pointerup',2)
  assert.deepEqual([gas.pedal.value,brake.pedal.value,clutch.pedal.value],[1,.5,.91])
  clutch.pointer('lostpointercapture',3)
  assert.deepEqual([gas.pedal.value,brake.pedal.value,clutch.pedal.value],[1,.5,1])
})
