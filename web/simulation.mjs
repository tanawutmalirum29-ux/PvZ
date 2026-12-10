export const TOTAL_ZOMBIES = 10000
export const BATCH_SIZE = 50
export const GROUPS = TOTAL_ZOMBIES / BATCH_SIZE
export const MAX_ACTIVE = 160
export const MAX_EXPONENT = 52

export function damageForShot(n, enabled = true) {
  if (!Number.isSafeInteger(n) || n < 1) throw new RangeError('Shot number must be a positive safe integer')
  return enabled ? 2 ** Math.min(n, MAX_EXPONENT) : 20
}

export function validateMod(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('A Mod must be a JSON object')
  if (value.id !== 'powershots' || value.damageFormula !== 'pow2-per-shooter') throw new Error('Only the safe Power Shots JSON Mod type is supported')
  if (value.targetZombies !== TOTAL_ZOMBIES || value.batchSize !== BATCH_SIZE ||
      value.maxActive !== MAX_ACTIVE || value.maxExponent !== MAX_EXPONENT) throw new Error('Mod limits must match the tested 10,000-unit preset')
  const name = typeof value.name === 'string' ? value.name.trim() : ''
  const version = typeof value.version === 'string' ? value.version.trim() : ''
  if (!name || name.length > 70 || !version || version.length > 24) throw new Error('Invalid Mod name or version')
  return {id:'powershots',damageFormula:'pow2-per-shooter',targetZombies:TOTAL_ZOMBIES,batchSize:BATCH_SIZE,maxActive:MAX_ACTIVE,maxExponent:MAX_EXPONENT,name,version}
}

export function batchPlan(total = TOTAL_ZOMBIES, batch = BATCH_SIZE) {
  if (!Number.isSafeInteger(total) || total < 1 || !Number.isSafeInteger(batch) || batch < 1) throw new RangeError('Invalid wave settings')
  const plan = []
  for (let remaining = total; remaining > 0; remaining -= batch) plan.push(Math.min(batch,remaining))
  return plan
}
