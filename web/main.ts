import { BrowserGame, definitions, stages } from './game-core'
import type { WorldSnapshot, PlantSnapshot, ZombieSnapshot } from '@/shared/protocol'
import { OriginalArt } from './original-art'
import { saveLocalArt, restoreLocalArt, forgetLocalArt } from './art-storage'

const canvas = document.querySelector<HTMLCanvasElement>('#lawn')!
const ctx = canvas.getContext('2d')!
const stageSelect = document.querySelector<HTMLSelectElement>('#stage')!
const deck = document.querySelector<HTMLDivElement>('#deck')!
const toggle = document.querySelector<HTMLInputElement>('#power')!
const overlay = document.querySelector<HTMLDivElement>('#overlay')!
const overlayTitle = document.querySelector<HTMLHeadingElement>('#overlay-title')!
const overlayDesc = document.querySelector<HTMLParagraphElement>('#overlay-desc')!
const overlayAction = document.querySelector<HTMLButtonElement>('#overlay-action')!
const notice = document.querySelector<HTMLDivElement>('#toast')!
const pauseButton = document.querySelector<HTMLButtonElement>('#pause')!
const speedButton = document.querySelector<HTMLButtonElement>('#speed')!
const sun = document.querySelector<HTMLDivElement>('#sun')!
const waves = document.querySelector<HTMLDivElement>('#waves')!
const enemies = document.querySelector<HTMLDivElement>('#enemies')!
const artPicker = document.querySelector<HTMLInputElement>('#art-file')!
const artStatus = document.querySelector<HTMLElement>('#art-status')!
const artClear = document.querySelector<HTMLButtonElement>('#art-clear')!

let game: BrowserGame
let snapshot: WorldSnapshot
let active = false
let speed = 1
let lastTime = 0
let accumulator = 0
let lastHud = 0
let pointer = { x: -100, y: -100 }
let overlayHandler: () => void = () => { active = true; overlay.hidden = true }
let sound: AudioContext | undefined
let art: OriginalArt | undefined
let scheduledRedraw = false
function redrawWhenAssetsArrive(): void {
    if (scheduledRedraw) return
    scheduledRedraw = true
    requestAnimationFrame(() => { scheduledRedraw = false; if (snapshot) draw() })
}
/** Only opens local files; never fetches assets from an unauthorized server. */
async function installArt(file: Blob, remember: boolean): Promise<void> {
    artStatus.textContent = 'Reading original map, sprites and animation index locally…'
    const loaded = await OriginalArt.load(file, redrawWhenAssetsArrive)
    if (remember) {
        try { await saveLocalArt(file) }
        catch (error) { msg('Original art loaded for this session, but local browser storage is unavailable.', true); console.warn(error) }
    }
    art?.dispose()
    art = loaded
    artClear.disabled = false
    artStatus.textContent = 'Original PvZ art loaded · ' + loaded.spriteCount.toLocaleString() +
        ' sprites · ' + loaded.reanimCount.toLocaleString() + ' animations'
    msg('Original lawn and character artwork enabled. Game logic and Mods remain ours.')
    redrawWhenAssetsArrive()
}
artPicker.addEventListener('change', async () => {
    const file = artPicker.files?.[0]
    if (!file) return
    try { await installArt(file, true) }
    catch (error) {
        artStatus.textContent = art ? 'Original game art still loaded' : 'Original graphics not installed'
        msg('Could not open this game resource ZIP: ' + (error instanceof Error ? error.message : String(error)), true)
        console.error(error)
    } finally { artPicker.value = '' }
})
artClear.addEventListener('click', async () => {
    art?.dispose(); art = undefined
    artClear.disabled = true
    artStatus.textContent = 'Original graphics removed from this browser'
    try { await forgetLocalArt() }
    catch (error) { msg('Graphics cleared from this session, but local storage could not be cleared.', true); console.error(error) }
    redrawWhenAssetsArrive()
})
void restoreLocalArt().then(saved => saved && installArt(saved, false)).catch(error => {
    console.warn('[PvZ] No saved private artwork available', error)
    artStatus.textContent = 'Original artwork not installed — choose a local ZIP to load'
})

const faces: Record<string, string> = {
    sunflower: '🌻', peashooter: '🌿', repeater: '🌱',
    wallnut: '🥜', snowpea: '❄️', cherrybomb: '🍒', potatomine: '💥',
    puffshroom: '🍄', sunshroom: '🍄', chomper: '🌺',
}
function label(id: string): string { return id.split(':').pop()!.replace(/-/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2') }
function icon(id: string): string { return faces[id.split(':').pop()!] || '🌱' }
function msg(text: string, warn = false) { notice.textContent = text; notice.classList.toggle('warn', warn) }
function soundTick(freq = 330) {
    try {
        sound ??= new AudioContext()
        const o = sound.createOscillator(), g = sound.createGain()
        o.type = 'sine'; o.frequency.setValueAtTime(freq, sound.currentTime)
        o.frequency.exponentialRampToValueAtTime(Math.max(80, freq / 2), sound.currentTime + .08)
        g.gain.setValueAtTime(.025, sound.currentTime)
        g.gain.exponentialRampToValueAtTime(.0001, sound.currentTime + .09)
        o.connect(g).connect(sound.destination); o.start(); o.stop(sound.currentTime + .09)
    } catch { /* optional audio */ }
}
function show(title: string, description: string, actionText: string, action: () => void) {
    overlayTitle.textContent = title; overlayDesc.textContent = description
    overlayAction.textContent = actionText; overlayHandler = action
    overlay.hidden = false
}
function restart(id = stageSelect.value) {
    game?.dispose()
    try {
        game = new BrowserGame(id, toggle.checked)
        snapshot = game.snapshot()
        active = false; accumulator = 0; lastTime = 0
        pauseButton.textContent = 'Pause'
        show(stages.find(s => s.id === id)?.title ?? 'Garden Defense',
            'Defend all five rows with the original PvZ simulation. For the original map and animated characters, load your own licensed Cocos resource ZIP above. Without the ZIP, this is a simplified preview.',
            'Play this stage', () => { active = true; overlay.hidden = true; msg('Collect suns and defend the garden.'); soundTick(440) })
        updateHud()
        draw()
    } catch (error) {
        active = false
        const description = error instanceof Error ? error.message : String(error)
        show('Game could not load', description, 'Retry', () => restart())
        msg(description, true)
        console.error(error)
    }
}
for (const stage of stages) {
    const option = document.createElement('option')
    option.value = stage.id; option.textContent = stage.title; stageSelect.append(option)
}
stageSelect.addEventListener('change', () => restart())
toggle.addEventListener('change', () => restart())
document.querySelector<HTMLButtonElement>('#restart')!.addEventListener('click', () => restart())
overlayAction.addEventListener('click', () => overlayHandler())
speedButton.addEventListener('click', () => {
    speed = speed === 1 ? 2 : speed === 2 ? 3 : 1
    speedButton.textContent = 'Speed ' + speed + '×'
})
pauseButton.addEventListener('click', () => {
    if (!game || snapshot.result !== 'playing' || !overlay.hidden) return
    const error = game.command({ type: snapshot.paused ? 'resume' : 'pause' })
    if (error) msg(error, true)
    snapshot = game.snapshot()
    pauseButton.textContent = snapshot.paused ? 'Resume' : 'Pause'
    updateHud()
})
canvas.addEventListener('pointermove', event => {
    pointer = boardPoint(event)
})
canvas.addEventListener('pointerleave', () => { pointer = { x: -100, y: -100 } })
function boardPoint(event: PointerEvent) {
    const r = canvas.getBoundingClientRect()
    return { x: (event.clientX - r.left) * canvas.width / r.width, y: (event.clientY - r.top) * canvas.height / r.height }
}
canvas.addEventListener('pointerdown', event => {
    if (!active || snapshot.paused || snapshot.result !== 'playing') return
    event.preventDefault()
    const { x, y } = boardPoint(event)
    const landed = [...snapshot.items].reverse().find(item => {
        const size = definitions.items[item.typeId] ?? { width: 50, height: 70 }
        return x >= item.x - 15 && x <= item.x + size.width + 15 &&
            y >= item.y - 15 && y <= item.y + size.height + 15
    })
    let err: string | undefined
    if (landed) err = game.command({ type: 'collectItemAt', x, y })
    else if (snapshot.cursor.mode === 'seed') {
        const row = Math.floor((y - 80) / 100), column = Math.floor((x - 40) / 80)
        if (row >= 0 && row < 5 && column >= 0 && column < 9) {
            err = game.command({ type: 'placePlant', row, column })
        }
    } else msg('Choose a plant card first, or tap a falling sun.')
    if (err) msg(err.replaceAll('-', ' '), true)
    else if (landed) soundTick(550)
    else soundTick(240)
    snapshot = game.snapshot(); updateHud()
})
window.addEventListener('keydown', event => {
    if (!game || !active || !overlay.hidden || event.target instanceof HTMLSelectElement) return
    if (event.code === 'Space') { event.preventDefault(); pauseButton.click(); return }
    if (event.code === 'Escape') { game.command({ type: 'clearCursor' }); snapshot = game.snapshot(); updateHud(); return }
    const index = Number(event.key) - 1
    if (index >= 0 && index < snapshot.seedPackets.length) {
        const packet = snapshot.seedPackets[index]
        if (packet) { choose(packet.seedId, index); event.preventDefault() }
    }
})
function choose(seedId: string, slot: number) {
    if (!active || snapshot.paused || snapshot.result !== 'playing') return
    const isSelected = snapshot.cursor.mode === 'seed' && snapshot.cursor.seedId === seedId
    const err = game.command(isSelected ? { type: 'clearCursor' } : { type: 'selectSeed', seedId, slot })
    if (err) msg(err.replaceAll('-', ' '), true)
    else { msg(isSelected ? 'Selection canceled.' : 'Tap a free tile to plant ' + label(seedId) + '.'); soundTick(330) }
    snapshot = game.snapshot(); updateHud()
}
function updateHud() {
    if (!snapshot) return
    sun.textContent = String(snapshot.sun)
    waves.textContent = snapshot.wave.index + ' / ' + snapshot.wave.total
    enemies.textContent = String(snapshot.zombies.filter(z => z.health > 0 && z.state !== 'dying').length)
    deck.replaceChildren()
    snapshot.seedPackets.forEach((packet, index) => {
        if (!packet) return
        const button = document.createElement('button')
        button.type = 'button'; button.className = 'seed' + (packet.selected ? ' selected' : '')
        button.setAttribute('aria-label', label(packet.seedId) + ', cost ' + (definitions.seeds[packet.seedId]?.sunCost ?? 0))
        button.disabled = snapshot.paused || snapshot.result !== 'playing' || !active && !overlay.hidden || !!packet.availability.reason && !packet.selected
        const charge = packet.cooldownTotal ? 100 * packet.cooldownRemaining / packet.cooldownTotal : 0
        button.style.setProperty('--charge', charge.toFixed(0) + '%')
        const symbol = document.createElement('span'); symbol.className = 'icon'; symbol.textContent = icon(packet.seedId)
        const contents = document.createElement('span')
        const name = document.createElement('div'); name.className = 'name'; name.textContent = label(packet.seedId)
        const cost = document.createElement('div'); cost.className = 'cost'; cost.textContent = '☀ ' + (definitions.seeds[packet.seedId]?.sunCost ?? 0)
        contents.append(name, cost); button.append(symbol, contents)
        const key = document.createElement('span'); key.className = 'keys'; key.textContent = String(index + 1)
        button.append(key)
        if (charge > 0) { const shade = document.createElement('span'); shade.className = 'shade'; button.append(shade) }
        button.addEventListener('click', () => choose(packet.seedId, index))
        deck.append(button)
    })
}
function rectangle(x: number, y: number, w: number, h: number, fill: string | CanvasGradient | CanvasPattern, round = 0) {
    ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, round); ctx.fill()
}
function ellipse(x: number, y: number, rx: number, ry: number, color: string, rot = 0) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2); ctx.fill()
}
function stroke(x1: number, y1: number, x2: number, y2: number, color: string, width = 3) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke()
}
function eyes(x: number, y: number, gap = 12, size = 5) {
    ellipse(x - gap / 2, y, size, size + 1, '#fafbf1')
    ellipse(x + gap / 2, y, size, size + 1, '#fafbf1')
    ellipse(x - gap / 2 + 1, y, size * .38, size * .45, '#112626')
    ellipse(x + gap / 2 + 1, y, size * .38, size * .45, '#112626')
}
function drawGarden() {
    if (art?.drawBackground(ctx)) {
        rectangle(0, 600, 800, 40, '#173b31')
        return
    }
    const bg = ctx.createLinearGradient(0, 0, 800, 640)
    bg.addColorStop(0, '#9cce76'); bg.addColorStop(1, '#346c43')
    rectangle(0, 0, 800, 640, '#3a6041')
    rectangle(0, 0, 800, 79, '#283c30')
    rectangle(0, 78, 800, 505, bg)
    for (let r = 0; r < 5; r++) {
        rectangle(40, 80 + r * 100, 720, 100, r % 2 ? '#294e2540' : '#caef8a0c')
        for (let c = 0; c < 9; c++) {
            ctx.strokeStyle = '#f4ffc422'; ctx.lineWidth = 1
            ctx.strokeRect(40 + c * 80, 80 + r * 100, 80, 100)
            const n = ((r * 17 + c * 13) % 7) / 7
            ellipse(80 + c * 80 + n * 23, 114 + r * 100 + n * 39, 2.5, 7, '#d3f59b28', -.3)
        }
    }
    rectangle(0, 80, 40, 500, '#726958')
    for (let i = 0; i < 5; i++) {
        rectangle(0, 80 + i * 100, 35, 95, i % 2 ? '#867766' : '#998977')
        rectangle(10, 98 + i * 100, 12, 52, '#b5a39255', 5)
    }
    rectangle(760, 80, 40, 500, '#688b55')
    for (let i = 0; i < 5; i++) ellipse(775, 120 + i * 100, 6, 23, '#b8da7777', -.4)
    rectangle(0, 583, 800, 57, '#173b31')
    ctx.fillStyle = '#d8f2cb99'; ctx.font = '700 15px system-ui'; ctx.fillText('GARDEN DEFENSE  ·  HOLD THE LANES', 28, 618)
    const t = snapshot ? snapshot.gameplayTick / 100 : 0
    ellipse(738, 42, 23, 23, '#ffc96f')
    for (let a = 0; a < 12; a++) {
        const angle = a * Math.PI / 6 + .1 * t
        stroke(738 + 28 * Math.cos(angle), 42 + 28 * Math.sin(angle), 738 + 33 * Math.cos(angle), 42 + 33 * Math.sin(angle), '#ffe6a6', 2)
    }
    ctx.font = '900 27px system-ui'; ctx.fillStyle = '#edfbd6'; ctx.fillText('☘ GARDEN DEFENSE', 25, 48)
}
function drawPlant(plant: PlantSnapshot, time: number) {
    if (art?.drawPlant(ctx, plant, time)) return
    const x = plant.x + 40, y = plant.y + 57, kind = label(plant.typeId)
    const sway = Math.sin(time * 1.7 + plant.entityId * .7) * 2
    ellipse(x, y + 19, 29, 8, '#18352177')
    if (plant.state !== 'mowered') {
        stroke(x, y + 17, x + sway, y - 18, '#2e762f', 8)
        ellipse(x - 13, y + 4, 18, 8, '#4ea74c', -.5)
        ellipse(x + 13, y + 9, 18, 8, '#63bb50', .5)
    }
    if (kind.includes('sunflower')) {
        for (let i = 0; i < 10; i++) {
            const a = i * Math.PI / 5 + time * .045
            ellipse(x + sway + 24 * Math.cos(a), y - 27 + 24 * Math.sin(a), 12, 17, '#ffc94d', a)
        }
        ellipse(x + sway, y - 27, 23, 23, '#8e532b'); ellipse(x + sway, y - 30, 17, 16, '#b67b3f')
        eyes(x + sway, y - 34, 13, 4)
        ctx.strokeStyle = '#442b1c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x + sway, y - 24, 7, .12, Math.PI - .12); ctx.stroke()
    } else if (kind.includes('wallnut')) {
        ellipse(x, y - 17, 28, 39, '#986631'); ellipse(x, y - 19, 23, 33, '#c38d4e')
        eyes(x, y - 19, 15, 4)
        if (plant.health < plant.maxHealth * .65) stroke(x - 10, y - 5, x + 12, y + 2, '#674322', 2)
    } else if (kind.includes('cherrybomb')) {
        ellipse(x - 14, y - 16, 19, 19, '#e94946');ellipse(x + 14, y - 16, 19, 19, '#f46b4c')
        eyes(x - 14, y - 19, 10, 3);eyes(x + 14, y - 19, 10, 3)
        stroke(x - 10, y - 31, x + 3, y - 52, '#406631', 3);stroke(x + 11, y - 31, x + 3, y - 52, '#406631', 3)
    } else if (kind.includes('potato')) {
        ellipse(x, y + 10, 25, 15, '#8f693c'); eyes(x, y + 6, 12, 3)
    } else if (kind.includes('shroom')) {
        stroke(x, y + 10, x, y - 12, '#e3cfba', 13)
        ellipse(x, y - 19, 31, 24, '#8977b8')
        ellipse(x, y - 24, 23, 15, '#aa92d2')
        eyes(x, y - 7, 12, 3)
    } else {
        const ice = kind.includes('snow')
        ellipse(x + sway, y - 22, 28, 29, ice ? '#8ccfe5' : '#5ab85a')
        ellipse(x + sway + 24, y - 19, 20, kind.includes('repeater') ? 16 : 14, ice ? '#6fb6d2' : '#399145')
        ellipse(x + sway + 29, y - 19, 10, 8, '#244f32')
        eyes(x + sway - 5, y - 27, 14, 4.5)
        if (kind.includes('repeater')) ellipse(x + sway + 13, y - 30, 17, 10, '#65c269', -.4)
    }
    if (plant.asleep) { ctx.font = '19px system-ui'; ctx.fillText('Zz', x + 15, y - 48) }
    if (plant.health < plant.maxHealth) {
        rectangle(x - 22, y + 33, 44, 4, '#143524')
        rectangle(x - 22, y + 33, 44 * Math.max(0, plant.health / plant.maxHealth), 4, '#d9e879')
    }
}
function drawZombie(z: ZombieSnapshot, time: number) {
    if (art?.drawZombie(ctx, z, time)) return
    const x = z.x + 46, y = z.y + 70
    if (z.state === 'dying' || z.state === 'burned') ctx.globalAlpha *= .5
    else ctx.globalAlpha *= z.alpha
    const wobble = Math.sin(time * (z.state === 'eating' ? 8 : 5) + z.entityId) * 3
    ellipse(x, y + 45, 25, 8, '#0c292e66')
    stroke(x - 10, y + 14, x - 13 + wobble, y + 40, '#3f4548', 11)
    stroke(x + 9, y + 14, x + 13 - wobble, y + 40, '#3f4548', 11)
    rectangle(x - 24, y - 20, 47, 43, z.mindControlled ? '#a86a9a' : '#5d6a71', 11)
    stroke(x - 22, y - 9, x - 39 + wobble, y + 5, '#93a8a2', 10)
    stroke(x + 20, y - 9, x + 34 + wobble, y + 3, '#93a8a2', 10)
    ellipse(x, y - 35, 24, 29, z.frozen ? '#9bcbdf' : '#b8c9aa')
    ellipse(x + 11, y - 15, 15, 8, '#91a396')
    eyes(x - 1, y - 39, 15, 6)
    const kind = label(z.typeId)
    if (z.helmHealth > 0) {
        if (kind.includes('bucket')) {
            rectangle(x - 23, y - 76, 48, 36, '#bac5cb', 7)
            rectangle(x - 28, y - 42, 58, 7, '#687f8a', 3)
        } else if (kind.includes('cone')) {
            ctx.fillStyle = '#ff994d'; ctx.beginPath(); ctx.moveTo(x, y - 94); ctx.lineTo(x - 23, y - 40); ctx.lineTo(x + 24, y - 40); ctx.fill()
            rectangle(x - 26, y - 47, 53, 6, '#ffd090', 2)
        } else {
            rectangle(x - 26, y - 66, 54, 29, '#a13b36', 9)
            stroke(x - 30, y - 47, x + 30, y - 47, '#f5b1ac', 4)
        }
    }
    if (z.chilled || z.frozen) { ellipse(x, y - 30, 24, 28, '#89e8ff55') }
    if (z.health < z.maxHealth) {
        rectangle(x - 25, y + 51, 50, 4, '#1a2424')
        rectangle(x - 25, y + 51, 50 * Math.max(0, z.health / z.maxHealth), 4, '#f1a16c')
    }
    ctx.globalAlpha = 1
}
function draw() {
    if (!snapshot) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    drawGarden()
    const time = snapshot.gameplayTick / 100
    for (const mower of snapshot.mowers) {
        if (art?.drawMower(ctx, mower.x + 24, mower.y + 55, time)) continue
        rectangle(mower.x + 4, mower.y + 45, 40, 24, '#b94d4d', 6)
        rectangle(mower.x + 13, mower.y + 26, 29, 22, '#e06a5b', 5)
        ellipse(mower.x + 14, mower.y + 72, 9, 9, '#273631')
        ellipse(mower.x + 38, mower.y + 72, 9, 9, '#273631')
    }
    for (const plant of snapshot.plants) drawPlant(plant, time)
    for (const projectile of snapshot.projectiles) {
        if (art?.drawProjectile(ctx, projectile)) continue
        const snow = projectile.typeId.includes('snow')
        ellipse(projectile.x + 8, projectile.y + 8 - (projectile.height || 0), 11, 11, snow ? '#b0edff' : '#b2e66b')
        ellipse(projectile.x + 3, projectile.y + 3 - (projectile.height || 0), 3, 4, '#f6ffcd')
    }
    for (const zombie of snapshot.zombies) drawZombie(zombie, time)
    for (const item of snapshot.items) {
        if (item.state !== 'available') continue
        const x = item.x + 30, y = item.y + 30
        if (item.typeId === 'pvz:level-award') {
            ellipse(x, y, 26, 25, '#f0df8e')
            ctx.font = '30px system-ui';ctx.fillText('★', x - 16, y + 11)
        } else if (item.typeId.includes('sun')) {
            if (art?.drawSun(ctx, x, y, item.scale, time)) continue
            ellipse(x, y, 31 * item.scale, 31 * item.scale, '#ffe5a65c')
            for (let a = 0; a < 12; a++) {
                const angle = a * Math.PI / 6 + time
                stroke(x + 22 * Math.cos(angle), y + 22 * Math.sin(angle), x + 30 * Math.cos(angle), y + 30 * Math.sin(angle), '#ffc957', 3)
            }
            ellipse(x, y, 21 * item.scale, 21 * item.scale, '#ffd46b')
            ellipse(x - 6, y - 8, 7, 6, '#ffedb0')
        } else {
            ellipse(x, y, 21, 21, '#ffd582')
            ctx.font = '22px system-ui';ctx.fillText('$', x - 7, y + 7)
        }
    }
    if (snapshot.cursor.mode === 'seed') {
        const row = Math.floor((pointer.y - 80) / 100), column = Math.floor((pointer.x - 40) / 80)
        if (row >= 0 && row < 5 && column >= 0 && column < 9) {
            ctx.fillStyle = '#fae99a55';ctx.fillRect(40 + column * 80, 80 + row * 100, 80, 100)
            ctx.strokeStyle = '#ffe7ac';ctx.lineWidth = 3;ctx.strokeRect(41 + column * 80, 81 + row * 100, 78, 98)
        }
    }
}
function loop(time: number) {
    const dt = lastTime ? Math.min(.08, (time - lastTime) / 1000) : 0
    lastTime = time
    if (active && snapshot && !snapshot.paused && snapshot.result === 'playing') {
        accumulator = Math.min(.3, accumulator + dt * speed)
        const count = Math.min(32, Math.floor(accumulator / .01))
        if (count) {
            accumulator -= count * .01
            try { game.step(count); snapshot = game.snapshot() }
            catch (error) {
                active = false
                show('Simulation interrupted', error instanceof Error ? error.message : String(error), 'Restart', () => restart())
                console.error(error)
            }
        }
        if (snapshot.result === 'won') {
            active = false
            const n = stages.findIndex(stage => stage.id === stageSelect.value)
            show('Garden defended! ★', 'Every wave cleared! Play another original-engine challenge or replay to try another strategy.',
                n < stages.length - 1 ? 'Next stage' : 'Replay stage', () => {
                    if (n < stages.length - 1) stageSelect.value = stages[n + 1].id
                    restart()
                })
            soundTick(720)
        } else if (snapshot.result === 'lost') {
            active = false
            show('The garden fell', 'The zombies broke through. Plant earlier, collect more suns and use defensive nuts.',
                'Try again', () => restart())
            soundTick(150)
        }
    }
    if (time - lastHud > 140) { updateHud(); lastHud = time }
    draw()
    requestAnimationFrame(loop)
}
restart(stages[0].id)
requestAnimationFrame(loop)
