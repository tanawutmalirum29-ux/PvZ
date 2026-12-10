/**
 * Browser-only presentation adapter around the REAL game simulation.
 * Planting, waves, AI, damage, projectiles and mowers run in IntegratedGameServer.
 * Only the unavailable Cocos sprites/scene are replaced by original vector art.
 */
import { IntegratedGameServer } from '@/server/session/IntegratedGameServer'
import { GameplayRegistry } from '@/server/registry/GameplayRegistry'
import { parseGameplayDefinitions, parseGameplayLevels } from '@/shared/content/gameplay'
import type { GameCommand, WorldSnapshot } from '@/shared/protocol'
import { ModHost } from '@/shared/mod/ModHost'
import { Shooter } from '@/server/plants/Shooter'
import { Projectile } from '@/server/projectiles/Projectile'
import { LevelStateResource, WaveResource } from '@/server/state/resources'
import { register as registerPowerShots } from '../mods/powershots/src/server/index'
import settings from '../mods/pvz-base/gameplay/settings.json'
import boards from '../mods/pvz-base/gameplay/definitions/boards.json'
import seeds from '../mods/pvz-base/gameplay/definitions/seeds.json'
import plants from '../mods/pvz-base/gameplay/definitions/plants.json'
import zombies from '../mods/pvz-base/gameplay/definitions/zombies.json'
import projectiles from '../mods/pvz-base/gameplay/definitions/projectiles.json'
import items from '../mods/pvz-base/gameplay/definitions/items.json'
import achievements from '../mods/pvz-base/gameplay/definitions/achievements.json'
import tools from '../mods/pvz-base/gameplay/definitions/tools.json'
import store from '../mods/pvz-base/gameplay/definitions/store.json'
import storePages from '../mods/pvz-base/gameplay/definitions/store-pages.json'
import almanac from '../mods/pvz-base/gameplay/definitions/almanac.json'
import originalLevels from '../mods/pvz-base/gameplay/levels.json'

export const definitions = parseGameplayDefinitions({ ...settings, boards, seeds, plants, zombies,
    projectiles, items, achievements, tools, store, storePages, almanac })
const packets = ['pvz:sunflower','pvz:peashooter','pvz:wallnut','pvz:repeater','pvz:snowpea','pvz:cherrybomb']
export const stages = [
    { id: 'pvz:web-garden', title: '1 · First Light', subtitle: 'Learn the basics' },
    { id: 'pvz:web-nightfall', title: '2 · The Long Walk', subtitle: 'Coneheads and buckets' },
    { id: 'pvz:web-laststand', title: '3 · Last Stand', subtitle: 'Armored rush' },
] as const

/** Original adventure wave rule, original plant/zombie definitions, source maps. */
function practiceLevel(count: number, sun: number, pool: string[], start: number) {
    return {
        persistent: false, achievements: false, board: 'pvz:frontyard', time: 'day',
        lawnMower: 'pvz:lawnmower', activeRows: [0,1,2,3,4], startingSun: sun,
        seedPackets: packets, firstWaveTicks: start, zombiePool: pool, waveCapacity: 16,
        rules: { kind: 'pvz:adventure', count },
        award: { kind: 'seed', id: 'pvz:repeater' },
    }
}
export const levels = parseGameplayLevels({ schemaVersion: settings.schemaVersion, levels: {
    ...originalLevels,
    'pvz:web-garden': practiceLevel(5, 250, ['pvz:normal'], 700),
    'pvz:web-nightfall': practiceLevel(8, 225, ['pvz:normal','pvz:conehead','pvz:buckethead'], 650),
    'pvz:web-laststand': practiceLevel(12, 300, ['pvz:normal','pvz:conehead','pvz:buckethead','pvz:football'], 500),
} }, definitions)

export class BrowserGame {
    readonly server: IntegratedGameServer
    private sequence = 1
    private host?: ModHost
    constructor(readonly id: string, readonly powerShots: boolean) {
        if (!stages.some(stage => stage.id === id)) throw new Error('Unknown web stage: ' + id)
        const gameplay = new GameplayRegistry()
        if (powerShots) {
            this.host = new ModHost('powershots', {
                'gameplay/registry': gameplay,
                'server/plants/Shooter': { Shooter },
                'server/projectiles/Projectile': { Projectile },
                'server/state/resources': { LevelStateResource, WaveResource },
            })
            registerPowerShots({ host: this.host, assets: { id: 'powershots' } })
        }
        try {
            this.server = new IntegratedGameServer(definitions, levels, gameplay)
            this.server.start({ protocolVersion: 1, sequence: 1, type: 'startSession',
                levelId: id, randomSeed: 20261210, initialMoney: 0,
                firstAdventure: false, earnedAchievements: [], ownedSeeds: packets, mods: [] })
            const error = this.command({ type: 'completeIntro' })
            if (error) throw new Error('Intro could not finish: ' + error)
        } catch (error) { this.host?.dispose(); throw error }
    }
    command(command: GameCommand): string | undefined {
        const sequence = ++this.sequence
        this.server.enqueueCommand(sequence, command)
        this.server.processBoundaryCommands(true)
        this.server.processCommandPhase()
        return this.server.drainCommandResults().find(result => result.sequence === sequence)?.rejection
    }
    step(ticks = 1): void { for (let i = 0; i < ticks; i++) this.server.step() }
    snapshot(): WorldSnapshot { return this.server.snapshot() }
    dispose(): void { this.host?.dispose() }
}
