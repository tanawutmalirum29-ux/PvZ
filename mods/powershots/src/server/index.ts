/** Power Shots: per-plant projectile damage and bounded 10,000-zombie challenge. */
interface Context { host: { get(id: string): any; around(target: object, key: string, wrapper: (...args: any[]) => any): () => void }; assets: { id: string } }
const EXTENSION = 'powershots:shot-count'
const CHALLENGE = 'powershots:bucket-gauntlet'
const RULE = 'powershots:batch-gauntlet-rule'
const MAX_EXACT_EXPONENT = 52

export function register({ host, assets }: Context): void {
    const registry = host.get('gameplay/registry')
    const { Shooter } = host.get('server/plants/Shooter')
    const { Projectile } = host.get('server/projectiles/Projectile')
    const { LevelStateResource, WaveResource } = host.get('server/state/resources')
    registry.extensions.register(EXTENSION, (value: any) => {
        if (!value || typeof value !== 'object' || Object.keys(value).length !== 1 ||
            !Number.isSafeInteger(value.count) || value.count < 1) {
            throw new Error('Invalid Power Shots projectile counter')
        }
    })

    // The original Shooter.attack calls launchProjectile synchronously; capturing the
    // active shooter here lets the projectile's own launch receive the next number.
    // This avoids mutating the (deep-frozen) shared gameplay definitions.
    let firingPlant: any = null
    host.around(Shooter.prototype, 'attack', function (this: any, next: (...args: any[]) => any, ...args: any[]) {
        const previous = firingPlant
        firingPlant = this
        try { return next(...args) }
        finally { firingPlant = previous }
    })
    host.around(Projectile.prototype, 'launch', function (this: any, next: (...args: any[]) => any, ...args: any[]) {
        const result = next(...args)
        const plant = firingPlant
        if (!plant || typeof this.definition?.damage !== 'number') return result
        const count = plant.extensions?.[EXTENSION]?.count ?? 0
        const nextCount = Math.min(Number.MAX_SAFE_INTEGER, count + 1)
        // JS game state stores numeric damage. 2^n is exact until n=52; cap
        // thereafter rather than allowing overflow or invalid saved numbers.
        this.definition = { ...this.definition, damage: 2 ** Math.min(nextCount, MAX_EXACT_EXPONENT) }
        plant.extensions = { ...plant.extensions, [EXTENSION]: { count: nextCount } }
        return result
    })

    // parseLevelRule converts the source JSON's extra fields into rules.settings.
    // Run the pacer in tutorial phase BEFORE the built-in spawn system,
    // or a full batch could already have exceeded the active-zombie cap.
    registry.levelRules.register(assets.id, RULE, {
        validate(rule: any, level: any, _definitions: any, name: string) {
            const s = rule.settings
            if (rule.kind !== RULE || rule.count !== 200 || s.total !== 10000 || s.batchSize !== 50 ||
                !Number.isSafeInteger(s.intervalTicks) || s.intervalTicks < 50 ||
                !Number.isSafeInteger(s.activeLimit) || s.activeLimit < 100 || s.activeLimit > 500 ||
                Object.keys(s).some(key => !['total', 'batchSize', 'intervalTicks', 'activeLimit'].includes(key)) ||
                level.waveCapacity !== 50) {
                throw new Error(`${name} needs 200 groups of 50 (10,000), a valid interval, and a bounded active cap`)
            }
        },
        draft(rule: any) {
            return Array.from({ length: rule.count }, () => ({
                zombies: Array.from({ length: rule.settings.batchSize }, () => 'pvz:buckethead'),
                points: 0,
            }))
        },
        systems() {
            return [{
                phase: 'tutorial',
                system: {
                    id: 'powershots:wave-pacer',
                    run({ world, tick }: any) {
                        const level = world.resources.get(LevelStateResource)
                        if (level.id !== CHALLENGE || level.paused || level.result !== 'playing') return
                        const waves = world.resources.get(WaveResource)
                        if (waves.index >= waves.plan.length || waves.nextWaveAtTick === undefined) return
                        let living = 0
                        for (const zombie of world.zombies) {
                            if (zombie.health > 0 && ['walking', 'eating', 'airborne'].includes(zombie.state)) living++
                        }
                        const { intervalTicks, activeLimit, batchSize } = level.definition.rules.settings
                        if (living + batchSize > activeLimit) {
                            // A full lawn delays the next group; never materialize 10k at once.
                            waves.nextWaveAtTick = Math.max(waves.nextWaveAtTick, tick + 60)
                        } else if (!waves.hugeWaveAnnounced) {
                            waves.nextWaveAtTick = Math.min(waves.nextWaveAtTick, tick + intervalTicks)
                        }
                    },
                },
            }]
        },
    })
}
