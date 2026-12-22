import test from 'node:test'
import assert from 'node:assert/strict'
import {brands,cars,mods,modKeys,inductionPrice} from '../src/data.ts'
import {quote,install,profile,setProfile,current,newMotor} from '../src/game.ts'

test('Every model has a unique garage slot, a firing order and compatible stock parts',()=>{
  assert.equal(new Set(brands.map(b=>b.name)).size,brands.length)
  for(const brand of brands){
    assert.ok(brand.models.length>1)
    for(const car of brand.models){
      assert.equal(cars[car.id],car)
      assert.ok(car.name.startsWith(brand.name))
      assert.ok(car.mass>0&&car.cd>0&&car.area>0&&car.crr>0)
      assert.deepEqual([...car.order].sort((a,b)=>a-b),Array.from({length:car.cylinders},(_,i)=>i+1))
      assert.ok(car.ve.every(([rpm,ve],i)=>ve>0&&(!i||rpm>car.ve[i-1][0])))
      assert.ok(car.allowed.induction.includes(car.stock.induction))
      for(const key of modKeys){
        assert.ok(car.allowed[key].includes(car.stock[key]))
        assert.ok(car.allowed[key].every(i=>mods[key][i]))
      }
    }
  }
})

test('Career buys hardware once, rejects unaffordable packages and does not affect sandbox',()=>{
  setProfile(true)
  const balance=profile.cash
  const initial={...current().setup}
  const kit={...initial,pipe:2,ecu:2,clutch:1,flywheel:1}
  const large={...kit,induction:'turbo'}
  assert.equal(quote(large),quote(kit)+inductionPrice.turbo)
  assert.equal(install(large),false)
  assert.equal(profile.cash,balance)
  assert.deepEqual(current().setup,initial)
  const cost=modKeys.reduce((sum,key)=>sum+mods[key][kit[key]].price,0)
  assert.equal(quote(kit),cost)
  assert.ok(install(kit))
  assert.equal(newMotor().redline,cars[0].redline+600)
  assert.ok(install(initial))
  assert.equal(quote(kit),0)
  assert.ok(install(kit))
  assert.equal(profile.cash,balance-cost)
  setProfile(false)
  assert.equal(current().setup.ecu,0)
  assert.equal(quote(large),0)
})
