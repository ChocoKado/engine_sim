import test from 'node:test'
import assert from 'node:assert/strict'
import {cars,launchControl} from '../src/data.ts'
import {blueprint,design} from '../src/projects.ts'
import {Simulation} from '../src/sim.ts'

function launchFromCold(car,launchRpm,expected){
  const setup={...car.stock,ecu:2,twoStep:true,launchRpm}
  const motor=new Simulation(car,setup)
  motor.temp=25
  motor.step(4,1,'road',1,true)
  assert.equal(motor.speed,0)
  assert.ok(motor.launch&&motor.twoStep&&motor.pops>1,car.name+' should fire Two-Step')
  assert.ok(Math.abs(motor.rpm-expected)<2,car.name+' at '+motor.rpm)
  assert.equal(setup.launchRpm,launchRpm)
  motor.step(.5,1,'road',0,true)
  assert.ok(!motor.launch&&!motor.twoStep&&motor.speed>0)
}

test('A low-redline build keeps the launch slider and Two-Step inside the attainable range',()=>{
  const car=design({...blueprint(),redline:5000})
  const setup={...car.stock,ecu:2,launchRpm:7500}
  assert.deepEqual(launchControl(car,setup),{min:2500,max:5400,target:5400})
  launchFromCold(car,7500,5400)
  launchFromCold(car,car.stock.launchRpm,2500)
})

test('Formula launches clear cold idle while retaining era-specific defaults and 7500 rpm ceiling',()=>{
  for(const [id,min] of [[12,2800],[13,4200],[14,4000],[15,3600]]){
    const car=cars[id], setup={...car.stock,ecu:2}
    assert.deepEqual(launchControl(car,setup),{min,max:7500,target:car.stock.launchRpm})
    launchFromCold(car,2500,min)
    launchFromCold(car,car.stock.launchRpm,car.stock.launchRpm)
    launchFromCold(car,7500,7500)
  }
})
