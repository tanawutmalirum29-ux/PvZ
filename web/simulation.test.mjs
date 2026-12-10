import test from 'node:test'
import assert from 'node:assert/strict'
import {damageForShot,validateMod,batchPlan,TOTAL_ZOMBIES,BATCH_SIZE,GROUPS,MAX_EXPONENT} from './simulation.mjs'

test('2^n counts every projectile beginning at n=1; each plant can track its own n',()=>{
  assert.deepEqual([1,2,3,4,5,10,20].map(n=>damageForShot(n)),[2,4,8,16,32,1024,1048576])
  assert.equal(damageForShot(52),2**52)
  assert.equal(damageForShot(53),2**52)
  assert.equal(damageForShot(1000),2**MAX_EXPONENT)
  assert.equal(damageForShot(1,false),20)
})
test('exactly 10k zombies arrive in 200 distinct groups of 50',()=>{
  const batches=batchPlan()
  assert.equal(batches.length,GROUPS)
  assert.equal(batches.reduce((a,b)=>a+b,0),TOTAL_ZOMBIES)
  assert.ok(batches.every(x=>x===BATCH_SIZE))
})
test('only recognized safe JSON configuration is installable',()=>{
  const base={id:'powershots',damageFormula:'pow2-per-shooter',targetZombies:10000,batchSize:50,maxActive:160,maxExponent:52,name:'Power Shots',version:'0.1.0'}
  assert.equal(validateMod(base).name,'Power Shots')
  assert.throws(()=>validateMod({...base,damageFormula:'eval'}))
  assert.throws(()=>validateMod({...base,maxActive:10000}))
  assert.throws(()=>validateMod(null))
})
