import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from '../mods/powershots/src/server/index'
import { readFileSync } from 'node:fs'
import { readGameplaySource } from '../tools/mod/content'
import { parseGameplayDefinitions, parseGameplayLevels } from '../assets/scripts/shared/content/gameplay'

const EXT = 'powershots:shot-count'
const ruleId = 'powershots:batch-gauntlet-rule'
function harness() {
  class Shooter {
    extensions: Record<string, unknown> = {}
    attack({ projectile }: any): void { projectile.launch() }
  }
  class Projectile {
    definition: any = Object.freeze({ damage: 20 })
    launch(): void {}
  }
  const extensions = new Map<string,(x:unknown)=>void>()
  const rules = new Map<string,any>()
  const registry = {
    extensions: { register(id:string,fn:(x:unknown)=>void) { extensions.set(id,fn) } },
    levelRules: { register(owner:string,id:string,rule:any) { assert.equal(owner,'powershots');rules.set(id,rule) } },
  }
  const LevelStateResource = Symbol('level')
  const WaveResource = Symbol('waves')
  const modules: Record<string,any> = {
    'gameplay/registry':registry,
    'server/plants/Shooter':{ Shooter },
    'server/projectiles/Projectile':{ Projectile },
    'server/state/resources':{ LevelStateResource, WaveResource },
  }
  const undo: Array<() => void> = []
  const host = {
    get(id: string) { assert.ok(id in modules,id);return modules[id] },
    around(target: object, key: string, wrapper: (...args:any[]) => any) {
      const original = (target as any)[key]
      ;(target as any)[key] = function (this:any,...args:any[]) {
        return wrapper.call(this,(...nextArgs:any[])=>original.apply(this,nextArgs),...args)
      }
      undo.push(()=>{(target as any)[key]=original})
      return undo[undo.length-1]
    },
  }
  register({ host, assets:{id:'powershots'} })
  return { Shooter,Projectile,extensions,rules,LevelStateResource,WaveResource }
}

test('actual mod applies 2^n per projectile and independent per-shooter persisted extensions',()=>{
  const { Shooter, Projectile, extensions }=harness()
  const a=new Shooter(), b=new Shooter()
  const projectile=()=>new Projectile()
  const one=projectile();a.attack({projectile:one});assert.equal(one.definition.damage,2)
  const two=projectile();a.attack({projectile:two});assert.equal(two.definition.damage,4)
  const other=projectile();b.attack({projectile:other});assert.equal(other.definition.damage,2)
  assert.deepEqual(a.extensions[EXT],{count:2})
  assert.deepEqual(b.extensions[EXT],{count:1})
  extensions.get(EXT)!({count:2})
  assert.throws(()=>extensions.get(EXT)!({count:-1}))
  ;(a.extensions[EXT] as {count:number}).count=52
  const cap=projectile();a.attack({projectile:cap});assert.equal(cap.definition.damage,2**52)
})
test('mod defines 200 batches of 50, and pausing spawn when capped',()=>{
  const {rules,LevelStateResource,WaveResource}=harness()
  const rule=rules.get(ruleId)
  assert.ok(rule)
  // Read the real level JSON and parse it using the engine, not a mock rule.
  // The source file has flat keys; parseLevelRule moves them into settings.
  const modLevels=JSON.parse(readFileSync('mods/powershots/assets/gameplay/levels.json','utf8'))
  const sourceLevel=modLevels['powershots:bucket-gauntlet']
  assert.equal(sourceLevel.rules.kind,ruleId)
  assert.equal(sourceLevel.rules.batchSize,50,'source JSON writes flat settings')
  const definitions=parseGameplayDefinitions(readGameplaySource('definitions'))
  const baseLevels=readGameplaySource('levels')
  Object.assign(baseLevels.levels,modLevels)
  const parsed=parseGameplayLevels(baseLevels,definitions)
  const level=parsed.levels['powershots:bucket-gauntlet']
  assert.ok(level)
  const configuration=level.rules!
  assert.equal(configuration.kind,ruleId)
  assert.equal(configuration.settings.batchSize,50,'the real level parser stores settings in rules.settings')
  rule.validate(configuration,level,definitions,'powershots:bucket-gauntlet.rules')
  const waves=rule.draft(configuration,level,definitions)
  assert.equal(waves.length,200)
  assert.equal(waves.reduce((sum:any,x:any)=>sum+x.zombies.length,0),10000)
  assert.ok(waves.every((wave:any)=>wave.zombies.length===50 && wave.zombies.every((id:string)=>id==='pvz:buckethead')))
  const state={id:'powershots:bucket-gauntlet',paused:false,result:'playing',definition:{rules:configuration}}
  const plan={index:1,plan:waves,nextWaveAtTick:3000,hugeWaveAnnounced:false}
  const world={
    resources:{get(id:symbol){return id===LevelStateResource?state:plan}},
    zombies:Array.from({length:145},()=>({health:100,state:'walking'})),
  }
  const [pacer]=rule.systems()
  assert.equal(pacer.phase,'tutorial','must delay groups BEFORE built-in wave spawn')
  const system=pacer.system
  system.run({world,tick:100})
  assert.equal(plan.nextWaveAtTick,3000)
  plan.nextWaveAtTick=120
  system.run({world,tick:100})
  assert.equal(plan.nextWaveAtTick,160)
  world.zombies.length=50
  system.run({world,tick:100})
  assert.equal(plan.nextWaveAtTick,160)
})
