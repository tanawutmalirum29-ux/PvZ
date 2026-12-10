/**
 * Paint actual sprites and animation tracks from the ORIGINAL converted PvZ
 * Cocos base.zip. These images never enter this repository or Cloudflare.
 *
 * Reuses the original presentation mapping: pvz:peashooter -> peashooter
 * reanim tracks, pvz:normal -> zombie_walk, pvz:frontyard -> background1.
 * Only Canvas paint/caching is new; the game server remains unchanged.
 */
import { parseReanim, type Reanim, type ReanimKeyframe, type ReanimTrack } from '@/shared/content/reanim'
import { openLocalArtPack, type LocalZip, type ArtIndex } from './local-zip'
import plantViews from '../mods/pvz-base/presentation/definitions/plants.json'
import zombieViews from '../mods/pvz-base/presentation/definitions/zombies.json'
import projectileViews from '../mods/pvz-base/presentation/definitions/projectiles.json'
import boardViews from '../mods/pvz-base/presentation/definitions/boards.json'
import type { PlantSnapshot, ZombieSnapshot, ProjectileSnapshot } from '@/shared/protocol'

interface ClipRef { reanimId: string; x?: number; y?: number; scale?: number }
interface View { clips?: Record<string, ClipRef>; sprite?: string; scale?: number }
const plants = plantViews as unknown as Record<string, View>
const zombies = zombieViews as unknown as Record<string, View>
const projectiles = projectileViews as unknown as Record<string, View>
const boards = boardViews as Record<string, { times?: Record<string, { background: string; backgroundX?: number }> }>

/** Canvas-only keyframe sampling, matching the original animation's step/linear data. */
export function sampleArtTrack(track: ReanimTrack, seconds: number): ReanimKeyframe | null {
    const frames = track.keyframes
    if (!frames.length || seconds < frames[0].timeSeconds) return null
    let lo = 0, hi = frames.length - 1
    while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2)
        if (frames[mid].timeSeconds <= seconds) lo = mid
        else hi = mid - 1
    }
    const a = frames[lo]
    if (a.alpha <= 0) return null
    const b = frames[lo + 1]
    if (!b || a.interpolation === 'step' || seconds <= a.timeSeconds) return a
    const f = Math.max(0, Math.min(1, (seconds - a.timeSeconds) / (b.timeSeconds - a.timeSeconds)))
    const lerp = (x: number, y: number) => x + (y - x) * f
    return { ...a, timeSeconds: seconds,
        x: lerp(a.x, b.x), y: lerp(a.y, b.y), scaleX: lerp(a.scaleX, b.scaleX),
        scaleY: lerp(a.scaleY, b.scaleY), skewX: lerp(a.skewX, b.skewX),
        skewY: lerp(a.skewY, b.skewY), alpha: lerp(a.alpha, b.alpha) }
}

type ImageSource = HTMLImageElement
export class OriginalArt {
    readonly spriteCount: number
    readonly reanimCount: number
    private imageCache = new Map<string, ImageSource>()
    private pendingImages = new Set<string>()
    private clips = new Map<string, Reanim>()
    private pendingClips = new Set<string>()
    private issueCount = 0
    private disposed = false

    private constructor(private zip: LocalZip, private index: ArtIndex, private prefix: string,
        private onReady: () => void) {
        this.spriteCount = Object.keys(index.sprites).length
        this.reanimCount = Object.keys(index.reanim).length
    }
    static async load(file: Blob, onReady: () => void): Promise<OriginalArt> {
        const { zip, index, prefix } = await openLocalArtPack(file)
        return new OriginalArt(zip, index, prefix, onReady)
    }
    dispose(): void {
        this.disposed = true
        this.clips.clear()
        this.imageCache.clear()
        this.pendingClips.clear()
        this.pendingImages.clear()
    }
    get errors(): number { return this.issueCount }

    /** Returns a decoded image if ready. Otherwise requests it in the background. */
    private image(id: string): ImageSource | undefined {
        const ready = this.imageCache.get(id)
        if (ready || this.pendingImages.has(id) || this.disposed) return ready
        const entry = this.index.sprites[id]
        if (!entry || !entry.file.endsWith('.png')) return undefined
        this.pendingImages.add(id)
        ;(async () => {
            const raw = await this.zip.read(this.prefix + entry.file)
            if (this.disposed) return
            const url = URL.createObjectURL(new Blob([raw.slice().buffer], { type: 'image/png' }))
            try {
                const image = new Image()
                image.src = url
                await image.decode()
                if (this.disposed) return
                if (image.naturalWidth !== entry.width * (entry.scale ?? 1) ||
                    image.naturalHeight !== entry.height * (entry.scale ?? 1)) {
                    throw new Error('Sprite dimensions differ from manifest: ' + id)
                }
                this.imageCache.set(id, image)
                this.onReady()
            } finally { URL.revokeObjectURL(url) }
        })().catch(error => {
            this.issueCount++
            if (this.issueCount < 4) console.warn('[PvZ] Original art image unavailable', id, error)
        }).finally(() => this.pendingImages.delete(id))
        return undefined
    }
    private clip(id: string): Reanim | undefined {
        const ready = this.clips.get(id)
        if (ready || this.pendingClips.has(id) || this.disposed) return ready
        const file = this.index.reanim[id]
        if (!file) return undefined
        this.pendingClips.add(id)
        ;(async () => {
            const data = JSON.parse(new TextDecoder().decode(await this.zip.read(this.prefix + file, 8 * 1024 * 1024)))
            const clip = parseReanim(data)
            if (clip.id !== id) throw new Error('Wrong animation ID: ' + id)
            if (this.disposed) return
            this.clips.set(id, clip)
            // Begin fetching every texture the clip uses; the display draws as
            // images arrive, rather than waiting for all 2,387 resources.
            const images = new Set(clip.tracks.flatMap(track => track.keyframes.flatMap(frame => frame.sprite ? [frame.sprite] : [])))
            for (const image of images) this.image(image)
            this.onReady()
        })().catch(error => {
            this.issueCount++
            if (this.issueCount < 4) console.warn('[PvZ] Original animation unavailable', id, error)
        }).finally(() => this.pendingClips.delete(id))
        return undefined
    }

    private drawClip(ctx: CanvasRenderingContext2D, ref: ClipRef | undefined,
        x: number, y: number, time: number, scale: number, hidden: ReadonlySet<string> = new Set()): boolean {
        if (!ref) return false
        const animation = this.clip(ref.reanimId)
        if (!animation) return false
        const frame = ((time % animation.durationSeconds) + animation.durationSeconds) % animation.durationSeconds
        let drew = false
        ctx.save()
        ctx.translate(x + (ref.x ?? 0) * scale, y + (ref.y ?? 0) * scale)
        ctx.scale(scale * (ref.scale ?? 1), scale * (ref.scale ?? 1))
        for (const track of animation.tracks) {
            if (hidden.has(track.id)) continue
            const pose = sampleArtTrack(track, frame)
            if (!pose?.sprite) continue
            const img = this.image(pose.sprite)
            const entry = this.index.sprites[pose.sprite]
            if (!img || !entry) continue
            const radX = -pose.skewX * Math.PI / 180
            const radY = -pose.skewY * Math.PI / 180
            ctx.save()
            ctx.transform(pose.scaleX * Math.cos(radX), pose.scaleX * Math.sin(radX),
                -pose.scaleY * Math.sin(radY), pose.scaleY * Math.cos(radY), pose.x, -pose.y)
            ctx.globalAlpha *= pose.alpha
            // Original character image parts have centered sprite pivots.
            const w = entry.width, h = entry.height
            ctx.drawImage(img, -w / 2, -h / 2, w, h)
            ctx.restore()
            drew = true
        }
        ctx.restore()
        return drew
    }

    drawBackground(ctx: CanvasRenderingContext2D, board = 'pvz:frontyard', time = 'day'): boolean {
        const source = boards[board]?.times?.[time]
        if (!source) return false
        const image = this.image(source.background)
        if (!image) return false
        const cropX = source.backgroundX ?? 80
        const width = Math.min(800, image.width - cropX)
        const height = Math.min(600, image.height)
        if (width <= 0 || height <= 0) return false
        ctx.drawImage(image, cropX, 0, width, height, 0, 0, 800, 600)
        return true
    }

    drawPlant(ctx: CanvasRenderingContext2D, plant: PlantSnapshot, time: number): boolean {
        const view = plants[plant.typeId]
        if (!view?.clips) return false
        const x = plant.x + 40, y = plant.y + 55
        const bodyState = plant.animations?.body
        const primary = view.clips[bodyState?.clip ?? 'body'] ?? view.clips.body ?? view.clips.idle ??
            view.clips.armed ?? view.clips.buried ?? Object.values(view.clips)[0]
        const playedTime = bodyState?.rate ? bodyState.time / bodyState.rate : time
        const scale = view.scale ?? 1
        const drawn = this.drawClip(ctx, primary, x, y, playedTime, scale)
        // Peashooters have a separately attached head animation. Its original
        // source is loaded from the same Reanim bundle (never re-drawn).
        const head = view.clips.idleHead
        if (head) {
            const base = primary ? this.clip(primary.reanimId) : undefined
            const track = base?.tracks.find(t => t.id === 'anim_stem')
            const anchor = track ? sampleArtTrack(track,
                ((playedTime % base!.durationSeconds) + base!.durationSeconds) % base!.durationSeconds) : null
            const hx = x + (anchor?.x ?? 0) * scale
            const hy = y - (anchor?.y ?? 0) * scale
            const headState = plant.animations?.idleHead
            const headTime = headState?.rate ? headState.time / headState.rate : time
            return this.drawClip(ctx, head, hx, hy, headTime, scale) || drawn
        }
        return drawn
    }

    drawZombie(ctx: CanvasRenderingContext2D, zombie: ZombieSnapshot, time: number): boolean {
        const view = zombies[zombie.typeId]
        if (!view?.clips) return false
        const bodyState = zombie.animations?.body
        const primary = view.clips[bodyState?.clip ?? ''] ??
            (zombie.state === 'eating' ? view.clips.eat : undefined) ??
            (zombie.state === 'dying' ? view.clips.death : undefined) ??
            view.clips.walk ?? view.clips.idle ?? Object.values(view.clips)[0]
        if (!primary) return false
        const playedTime = bodyState?.rate ? bodyState.time / bodyState.rate : time
        const hide = new Set<string>()
        if (zombie.helmHealth <= 0) { hide.add('anim_cone'); hide.add('anim_bucket') }
        else if (zombie.typeId === 'pvz:buckethead') hide.add('anim_cone')
        else if (zombie.typeId === 'pvz:conehead') hide.add('anim_bucket')
        else { hide.add('anim_cone'); hide.add('anim_bucket') }
        ctx.save()
        ctx.globalAlpha *= zombie.alpha
        if (zombie.chilled) ctx.filter = 'saturate(.7) hue-rotate(175deg)'
        const drawn = this.drawClip(ctx, primary, zombie.x + 46, zombie.y + 70, playedTime, 1, hide)
        ctx.restore()
        return drawn
    }

    drawProjectile(ctx: CanvasRenderingContext2D, shot: ProjectileSnapshot): boolean {
        const def = projectiles[shot.typeId]
        if (!def) return false
        if (def.sprite) {
            const image = this.image(def.sprite)
            if (!image) return false
            const s = this.index.sprites[def.sprite]
            if (!s) return false
            ctx.drawImage(image, shot.x, shot.y - (shot.height ?? 0), s.width, s.height)
            return true
        }
        if (def.clips?.fly) return this.drawClip(ctx, def.clips.fly, shot.x, shot.y, (shot.age ?? 0) / 100, 1)
        return false
    }

    drawSun(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, time: number): boolean {
        const id = 'pvz:sun' + (1 + Math.floor(time * 7) % 3)
        const img = this.image(id)
        if (!img) return false
        const res = this.index.sprites[id]
        const w = res.width * scale, h = res.height * scale
        ctx.drawImage(img, x - w / 2, y - h / 2, w, h)
        return true
    }

    drawMower(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): boolean {
        return this.drawClip(ctx, { reanimId: 'pvz:lawnmower' }, x, y, time, .85)
    }
}
