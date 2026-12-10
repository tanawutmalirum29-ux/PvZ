import { TOTAL_ZOMBIES, BATCH_SIZE, GROUPS, MAX_ACTIVE, damageForShot, validateMod } from './simulation.mjs'

const $ = id => document.getElementById(id)
const canvas = $('arena')
const ctx = canvas.getContext('2d')
const W = canvas.width, H = canvas.height
const TOP = 82, LANE_HEIGHT = 91, LANES = 5, TURRET_X = 162
const formatter = new Intl.NumberFormat('en-US')
const installKey = 'pvz-content-lab-mod-v1'
const speedModes = [1, 2, 4]
let speedIndex = 0
let installed = null
let selectedLane = -1
let lastFrame = 0, lastStats = 0

function safeRead() {
  try { const raw = localStorage.getItem(installKey); return raw ? validateMod(JSON.parse(raw)) : null }
  catch { return null }
}
function safeSave(value) { try { localStorage.setItem(installKey, JSON.stringify(value)) } catch {} }
installed = safeRead()

function makeScene() {
  return {
    playing:false, paused:false, ended:false, elapsed:0, sinceGroup:0, groups:0,
    spawned:0, eliminated:0, escaped:0, bullets:[], zombies:[],
    shooters:Array.from({length:LANES}, (_,lane)=>({lane,shots:0,cooldown:0.2 + lane*0.12})),
    lastDamage:0,
  }
}
let scene = makeScene()

function updateModPanel() {
  $('mode').textContent = installed ? 'POWER SHOTS ENABLED' : 'STANDARD'
  $('mode').classList.toggle('installed',!!installed)
  $('mod-status').textContent = installed ? `Installed: ${installed.name} v${installed.version}` : 'Not installed · Default damage 20'
  $('install-default').textContent = installed ? 'Reinstall Power Shots' : 'Install Power Shots'
}
function tell(message, error=false) {
  $('progress').textContent = message
  $('progress').style.color = error ? '#ffbf98' : '#93bbaf'
}
function showOverlay(title,copy) {
  $('overlay').hidden=false
  $('overlay-title').textContent=title
  $('overlay-copy').textContent=copy
}
function hideOverlay(){ $('overlay').hidden=true }
function formatDamage(x) {
  if (!x) return '—'
  if(x >= 1e9) return x.toExponential(2)
  return formatter.format(x)
}
function refreshStats(){
  $('killed').textContent=formatter.format(scene.eliminated)
  $('spawned').textContent=formatter.format(scene.spawned)
  $('active').textContent=formatter.format(scene.zombies.length)
  $('groups').textContent=`${scene.groups} of ${GROUPS} groups`
  $('damage').textContent=formatDamage(scene.lastDamage)
  const high=Math.max(0,...scene.shooters.map(x=>x.shots))
  $('shots').textContent=installed ? `Latest shot #${high} · cap 2^52` : 'Base damage 20'
}
function setButtons() {
  $('pause').disabled=!scene.playing||scene.ended
  $('next').disabled=!scene.playing||scene.ended||scene.paused
  $('pause').textContent=scene.paused?'Resume':'Pause'
  $('start').textContent=scene.playing?'Restart Challenge':'▶ Start Challenge'
  $('speed').textContent=`Speed ×${speedModes[speedIndex]}`
}
function reset() {
  scene=makeScene()
  showOverlay('READY TO EXPERIMENT?', 'Install Power Shots for damage 2, 4, 8, 16… per turret, then start the 10,000-unit challenge.')
  tell('Ready. Groups arrive in 50-unit batches, not 10,000 at once.')
  setButtons();refreshStats()
}
function begin() {
  scene=makeScene()
  scene.playing=true
  scene.sinceGroup=100
  hideOverlay()
  setButtons()
  tell(installed ? 'Power Shots enabled. Each turret begins at shot 1 = 2 damage.' : 'Standard damage mode. Install Power Shots for exponential firepower.')
  refreshStats()
}
function spawnGroup() {
  if (scene.groups>=GROUPS || scene.zombies.length+BATCH_SIZE>MAX_ACTIVE) return false
  for(let i=0;i<BATCH_SIZE;i++){
    const lane=i%LANES
    const indexInLane=Math.floor(i/LANES)
    scene.zombies.push({
      lane,x:1060+indexInLane*18+Math.random()*12,
      hp:280,armor:1200,speed:14+Math.random()*13,
      walk:Math.random()*Math.PI*2,flash:0,
    })
  }
  scene.groups++
  scene.spawned+=BATCH_SIZE
  scene.sinceGroup=0
  return true
}
function fire(shooter) {
  shooter.shots++
  const damage=damageForShot(shooter.shots,!!installed)
  scene.lastDamage=damage
  scene.bullets.push({lane:shooter.lane,x:TURRET_X+36,damage})
}
function step(dt) {
  scene.elapsed+=dt
  scene.sinceGroup+=dt
  if (scene.groups<GROUPS && scene.sinceGroup>=2.2) spawnGroup()
  for(const shooter of scene.shooters){
    shooter.cooldown-=dt
    if(shooter.cooldown>0)continue
    const target=scene.zombies.some(z=>z.lane===shooter.lane && z.x>TURRET_X+45 && z.x<1050)
    if(target){
      fire(shooter)
      shooter.cooldown+=0.42
      if(shooter.cooldown<0)shooter.cooldown=0.42
    } else shooter.cooldown=0.07
  }
  for(let i=scene.bullets.length-1;i>=0;i--){
    const b=scene.bullets[i]
    b.x+=660*dt
    let victim=null
    for(const zombie of scene.zombies){
      if(zombie.lane===b.lane && Math.abs(zombie.x-b.x)<25 && (!victim || zombie.x<victim.x))victim=zombie
    }
    if(victim){
      const absorbed=Math.min(victim.armor,b.damage)
      victim.armor-=absorbed
      victim.hp-=b.damage-absorbed
      victim.flash=0.12
      scene.bullets.splice(i,1)
      if(victim.hp<=0){
        const index=scene.zombies.indexOf(victim)
        if(index>=0){scene.zombies.splice(index,1);scene.eliminated++}
      }
    } else if(b.x>W+25)scene.bullets.splice(i,1)
  }
  for(let i=scene.zombies.length-1;i>=0;i--){
    const z=scene.zombies[i]
    z.x-=z.speed*dt
    z.walk+=dt*3.4
    if(z.flash>0)z.flash=Math.max(0,z.flash-dt)
    if(z.x<68){scene.zombies.splice(i,1);scene.escaped++}
  }
  if(scene.spawned===TOTAL_ZOMBIES && scene.zombies.length===0){
    scene.ended=true;scene.playing=false
    if(scene.escaped===0)showOverlay('ALL 10,000 ELIMINATED!', 'You cleared every armored invader. Try recording the experiment with different speed modes.')
    else showOverlay('EXPERIMENT COMPLETE', `${formatter.format(scene.eliminated)} eliminated · ${formatter.format(scene.escaped)} breached the lawn. Reset to try again.`)
    tell('All 200 groups processed. Review the results and try again.')
    setButtons();refreshStats()
  }
}
function roundedRect(x,y,w,h,r,fill,stroke){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r)
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}
}
function drawBackdrop(){
  const back=ctx.createLinearGradient(0,0,0,H)
  back.addColorStop(0,'#143c35');back.addColorStop(1,'#173b35')
  ctx.fillStyle=back;ctx.fillRect(0,0,W,H)
  ctx.fillStyle='#12352c';ctx.fillRect(0,0,W,TOP)
  ctx.fillStyle='#c7efd7';ctx.font='bold 20px system-ui';ctx.fillText('FIVE-LANE DEFENSE TEST',26,35)
  ctx.fillStyle='#78b8a0';ctx.font='13px system-ui';ctx.fillText('200 × 50 armored units   •   one counter per turret   •   no original game assets',27,58)
  for(let lane=0;lane<LANES;lane++){
    const y=TOP+lane*LANE_HEIGHT
    ctx.fillStyle=lane%2===0?'#224f41':'#265443';ctx.fillRect(0,y,W,LANE_HEIGHT)
    for(let j=0;j<11;j++){ctx.strokeStyle='#81c69c25';ctx.beginPath();ctx.moveTo(j*100,y);ctx.lineTo(j*100,y+LANE_HEIGHT);ctx.stroke()}
    ctx.strokeStyle='#6d9d7c55';ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()
    ctx.fillStyle='#9ac1ab';ctx.font='bold 12px system-ui';ctx.fillText(`LANE ${lane+1}`,18,y+20)
  }
  ctx.fillStyle='#112923';ctx.fillRect(78,TOP,9,LANES*LANE_HEIGHT)
  ctx.fillStyle='#e1ad6c';ctx.fillRect(88,TOP,3,LANES*LANE_HEIGHT)
  roundedRect(18,TOP+LANES*LANE_HEIGHT+13,W-36,35,8,'#112b2b')
  ctx.fillStyle='#a4e8c5';ctx.font='bold 13px system-ui'
  ctx.fillText(`WAVES  ${scene.groups} / ${GROUPS}`,33,TOP+LANES*LANE_HEIGHT+36)
  ctx.fillText(`LIVE  ${scene.zombies.length} / ${MAX_ACTIVE}`,265,TOP+LANES*LANE_HEIGHT+36)
  ctx.fillText(`TIME  ${Math.floor(scene.elapsed)}s`,480,TOP+LANES*LANE_HEIGHT+36)
  ctx.fillText(installed ? 'POWER SHOTS  2^n' : 'STANDARD  20 DMG',700,TOP+LANES*LANE_HEIGHT+36)
}
function drawTurret(s){
  const y=TOP+s.lane*LANE_HEIGHT+52
  ctx.save()
  if(selectedLane===s.lane){ctx.strokeStyle='#abffb6';ctx.lineWidth=3;ctx.strokeRect(104,y-39,120,78)}
  ctx.fillStyle='#0c302a';ctx.beginPath();ctx.ellipse(TURRET_X,y+29,36,10,0,0,Math.PI*2);ctx.fill()
  ctx.fillStyle='#6ce7a1';ctx.beginPath();ctx.arc(TURRET_X,y,24,0,Math.PI*2);ctx.fill()
  ctx.fillStyle='#236e50';ctx.beginPath();ctx.arc(TURRET_X-6,y+7,12,0,Math.PI*2);ctx.fill()
  roundedRect(TURRET_X+10,y-9,35,18,7,'#b3ffd4','#237c5e')
  ctx.fillStyle='#193c38';ctx.beginPath();ctx.arc(TURRET_X-3,y-6,5,0,Math.PI*2);ctx.fill()
  ctx.fillStyle='#baffda';ctx.beginPath();ctx.arc(TURRET_X-1,y-8,2,0,Math.PI*2);ctx.fill()
  roundedRect(TURRET_X-24,y+29,62,20,6,'#123a35','#438771')
  ctx.fillStyle='#b2fdd6';ctx.textAlign='center';ctx.font='bold 12px system-ui';ctx.fillText(`#${s.shots}`,TURRET_X+6,y+43)
  ctx.textAlign='left';ctx.restore()
}
function drawRobot(z){
  const y=TOP+z.lane*LANE_HEIGHT+51+Math.sin(z.walk)*2
  ctx.save();ctx.translate(z.x,y)
  ctx.strokeStyle='#132c32';ctx.lineWidth=6
  ctx.beginPath();ctx.moveTo(-10,16);ctx.lineTo(-12,30);ctx.moveTo(11,16);ctx.lineTo(14,30);ctx.stroke()
  roundedRect(-19,-7,38,31,7,z.flash>0?'#e9ffff':'#a7b6c5','#1c4953')
  roundedRect(-16,-40,32,34,6,'#617e8c','#b9d0d4')
  ctx.fillStyle='#0a3035';ctx.fillRect(-9,-30,18,6)
  ctx.fillStyle='#70e9cc';ctx.fillRect(-8,-29,6,4);ctx.fillRect(3,-29,6,4)
  if(z.armor>0){roundedRect(-24,-53,48,20,4,'#798da5','#c0d4de');ctx.fillStyle='#e4f3fa';ctx.fillRect(-18,-50,36,4);ctx.fillStyle='#cba463';ctx.fillRect(-12,-39,24,5)}
  ctx.fillStyle='#21464a';ctx.fillRect(-20,27,16,7);ctx.fillRect(8,27,16,7)
  ctx.restore()
}
function draw(){
  if(!ctx)return
  ctx.clearRect(0,0,W,H);drawBackdrop()
  for(const s of scene.shooters) drawTurret(s)
  for(let i=scene.zombies.length-1;i>=0;i--) drawRobot(scene.zombies[i])
  for(const b of scene.bullets){
    const y=TOP+b.lane*LANE_HEIGHT+48
    ctx.save();ctx.shadowBlur=10;ctx.shadowColor=installed?'#a7ffdc':'#ffe0a1'
    ctx.fillStyle=installed?'#9affca':'#f7db81';ctx.beginPath();ctx.arc(b.x,y,8,0,Math.PI*2);ctx.fill();ctx.restore()
  }
  if(!scene.playing && !scene.ended && scene.groups===0){
    ctx.fillStyle='#b4e6c3';ctx.font='bold 14px system-ui';ctx.fillText('TURRETS AUTOMATICALLY FIRE WHEN INVADERS ENTER THEIR LANE',270,TOP+LANE_HEIGHT*2+12)
  }
}
function frame(now){
  if(!lastFrame)lastFrame=now
  const dt=Math.min(0.05,(now-lastFrame)/1000)
  lastFrame=now
  if(scene.playing && !scene.paused){
    const scaled=Math.min(0.16,dt*speedModes[speedIndex])
    const n=Math.max(1,Math.ceil(scaled/0.017))
    for(let i=0;i<n;i++)step(scaled/n)
  }
  draw()
  if(now-lastStats>180){refreshStats();lastStats=now}
  requestAnimationFrame(frame)
}

$('start').addEventListener('click',begin)
$('reset').addEventListener('click',reset)
$('pause').addEventListener('click',()=>{
  if(!scene.playing||scene.ended)return
  scene.paused=!scene.paused
  if(scene.paused){showOverlay('PAUSED','Resume to continue the armored invasion.')}else hideOverlay()
  setButtons()
})
$('next').addEventListener('click',()=>{
  if(scene.playing&&!scene.paused){
    if(!spawnGroup())tell('The field is full. Eliminate more robots before sending another group.')
    else tell(`Manually sent group ${scene.groups}/${GROUPS}.`)
  }
})
$('speed').addEventListener('click',()=>{speedIndex=(speedIndex+1)%speedModes.length;setButtons()})
async function install(value) {
  installed=validateMod(value)
  safeSave(installed)
  updateModPanel()
  reset()
  tell(`Installed ${installed.name}. Each turret's next firing series starts 2, 4, 8, 16…`)
}
$('install-default').addEventListener('click',async()=>{
  try{
    const response=await fetch('./mods/powershots.json',{cache:'no-store'})
    if(!response.ok)throw new Error(`HTTP ${response.status}`)
    await install(await response.json())
  }catch(error){tell(`Could not install Power Shots: ${error.message}`,true)}
})
$('pick-file').addEventListener('click',()=>$('mod-file').click())
$('mod-file').addEventListener('change',async(event)=>{
  const file=event.target.files?.[0];event.target.value=''
  if(!file)return
  if(file.size>64000){tell('Mod JSON is too large (64 KB max).',true);return}
  try{await install(JSON.parse(await file.text()))}
  catch(error){tell(`Mod rejected: ${error.message}`,true)}
})
canvas.addEventListener('click',event=>{
  const bounds=canvas.getBoundingClientRect()
  const y=(event.clientY-bounds.top)*H/bounds.height
  if(y>=TOP&&y<TOP+LANES*LANE_HEIGHT){
    selectedLane=Math.floor((y-TOP)/LANE_HEIGHT)
    const shooter=scene.shooters[selectedLane]
    tell(`Lane ${selectedLane+1}: ${shooter.shots} projectiles fired · next damage ${formatDamage(damageForShot(shooter.shots+1,!!installed))}`)
  }
})
updateModPanel();setButtons();refreshStats()
requestAnimationFrame(frame)
