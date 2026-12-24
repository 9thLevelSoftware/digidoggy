import '@fontsource/bowlby-one/400.css'
import '@fontsource-variable/hanken-grotesk'
import './style.css'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createPetting } from './petting.js'
import { createTreat } from './treat.js'
import { createRoom } from './room.js'

document.querySelector('#app').innerHTML = `
  <main class="place">
    <h1 class="visually-hidden">Ganon's Place</h1>
    <canvas id="pet-canvas" aria-label="Ganon, a tan and white bulldog, standing on his sofa. Stroke him to pet him."></canvas>
    <p class="visually-hidden" id="model-status" role="status">Ganon is on his way</p>
    <div class="missing" id="model-placeholder">Ganon is on his way…</div>

    <div class="dock">
      <p class="hint" id="viewer-hint" hidden>Stroke him to pet him. Drag the room to look around.</p>
      <div class="actions" id="viewer-actions" hidden>
        <button class="action pet" id="pet-button" type="button">Pet Ganon</button>
        <button class="action treat" id="treat-button" type="button" hidden>Give a treat</button>
        <button class="action more" id="more-button" type="button" popovertarget="more-panel">Faces and moves</button>
      </div>
    </div>

    <section class="panel" id="more-panel" popover aria-label="Faces and moves">
      <button class="panel-close" type="button" popovertarget="more-panel" popovertargetaction="hide" aria-label="Close faces and moves">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg>
      </button>
      <h2>Faces</h2>
      <p class="panel-note" id="expression-help" hidden></p>
      <div class="choices" id="expression-controls">
        <button data-expression="neutral" type="button" disabled>Neutral</button>
        <button data-expression="happy" type="button" disabled>Happy</button>
        <button data-expression="curious" type="button" disabled>Curious</button>
        <button data-expression="surprised" type="button" disabled>Surprised</button>
      </div>
      <h2>Mouth</h2>
      <div class="choices">
        <button data-mouth="closed" type="button" disabled>Closed</button>
        <button data-mouth="open" type="button" disabled>Open</button>
        <button data-mouth="pant" type="button" disabled>Panting</button>
      </div>
      <h2><label for="animation-select">Moves</label></h2>
      <div class="moves">
        <select id="animation-select" disabled>
          <option>No moves loaded</option>
        </select>
        <button class="icon-button" id="play-button" type="button" disabled aria-label="Play animation">▶</button>
        <button class="icon-button" id="restart-button" type="button" disabled aria-label="Restart animation">↺</button>
      </div>
      <details class="morph-details" id="morph-details" hidden>
        <summary>Fine-tune his face</summary>
        <div class="morph-list" id="morph-list"></div>
      </details>
    </section>
  </main>
`

const status = document.querySelector('#model-status')
const placeholder = document.querySelector('#model-placeholder')
const canvas = document.querySelector('#pet-canvas')
const animationSelect = document.querySelector('#animation-select')
const playButton = document.querySelector('#play-button')
const restartButton = document.querySelector('#restart-button')
const viewerActions = document.querySelector('#viewer-actions')
const petButton = document.querySelector('#pet-button')
const treatButton = document.querySelector('#treat-button')
const viewerHint = document.querySelector('#viewer-hint')
const expressionHelp = document.querySelector('#expression-help')
const expressionButtons = [...document.querySelectorAll('[data-expression]')]
const mouthButtons = [...document.querySelectorAll('[data-mouth]')]

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100)
camera.position.set(0, 1.4, 4)

let renderer
let controls
let mixer
let activeAction
let model
let modelHeight = 1
let room
let animationClips = []
let morphTargets = new Map()
const morphOverrides = new Map()
let lastFrame = 0
let panting = false
let petting
let treat
let eatClip
let eatAction
let reactionAction
const PANTS_PER_SECOND = 2.5
const mouthOpenPattern = /(mouth|jaw).*(open)|(open).*(mouth|jaw)/i
const tonguePattern = /tongue.*out/i
const squintPattern = /squint/i
const blinkPattern = /blink/i
const easedMorphs = new Map()
const BLINK_SECONDS = 0.22
let nextBlink = 2

try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.localClippingEnabled = true
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.outputColorSpace = THREE.SRGBColorSpace
  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.enabled = false
} catch {
  status.textContent = 'This browser needs WebGL to show Ganon.'
  placeholder.textContent = status.textContent
}

// Slow devices get a softer picture instead of a jerky dog.
const SLOW_FRAME_MS = 30
const FRAMES_TO_JUDGE = 45
let judgedFrames = 0
let judgedMs = 0

function easeLoad(frameMs) {
  // Long gaps come from loading or a hidden tab, not from drawing.
  if (!modelHeight || frameMs > 500) return
  judgedFrames += 1
  judgedMs += frameMs
  if (judgedFrames < FRAMES_TO_JUDGE) return
  const slow = judgedMs / judgedFrames > SLOW_FRAME_MS
  judgedFrames = 0
  judgedMs = 0
  if (!slow || renderer.getPixelRatio() <= 1) return
  renderer.setPixelRatio(Math.max(renderer.getPixelRatio() * 0.75, 1))
  resizeRenderer()
}

function resizeRenderer() {
  if (!renderer) return
  const { width, height } = canvas.getBoundingClientRect()
  if (!width || !height) return
  renderer.setSize(width, height, false)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  fitLettering()
}

// 0 with the eyes open, rising to 1 and back during a blink every few seconds.
function blinkAmount(seconds) {
  if (seconds > nextBlink + BLINK_SECONDS) nextBlink = seconds + 2 + Math.random() * 4
  const progress = (seconds - nextBlink) / BLINK_SECONDS
  return progress > 0 && progress < 1 ? Math.sin(progress * Math.PI) : 0
}

function renderFrame(time) {
  requestAnimationFrame(renderFrame)
  if (!renderer) return
  const delta = lastFrame ? Math.min((time - lastFrame) / 1000, 0.1) : 0
  if (lastFrame) easeLoad(time - lastFrame)
  lastFrame = time
  const joy = petting?.update(delta) ?? 0
  updateReaction(joy)
  updateTreat(delta)
  mixer?.update(delta)
  const chew = treat?.chew(eatAction?.time) ?? 0
  const watching = treat?.falling ?? false
  const ease = 1 - Math.exp(-delta * 10)
  const pantOffset = panting || joy > PANT_JOY ? Math.sin((time / 1000) * Math.PI * 2 * PANTS_PER_SECOND) * 0.12 : 0
  const blink = blinkAmount(time / 1000)
  const lidsShut = Math.max(blink * 2 - 1, 0)
  const shape = new Map()
  morphTargets.forEach((_, name) => {
    let target = Math.max(morphOverrides.get(name) ?? 0, joyfulShape(name, joy))
    if (mouthOpenPattern.test(name) && target) target += pantOffset
    if (mouthOpenPattern.test(name)) target = Math.max(target, chew)
    if (watching && (earUpPattern.test(name) || browUpPattern.test(name))) target = 1
    const current = easedMorphs.get(name) ?? 0
    const eased = current + (target - current) * ease
    easedMorphs.set(name, eased)
    shape.set(name, blinkPattern.test(name) ? Math.max(eased, lidsShut) : eased)
  })
  // The lids travel through the squint on their way shut, so squint gives way as blink takes over.
  const shut = Math.max(0, ...[...shape].filter(([name]) => blinkPattern.test(name)).map(([, value]) => value))
  morphTargets.forEach((instances, name) => {
    let value = shape.get(name)
    if (squintPattern.test(name)) value = Math.max(value, Math.min(blink * 2, 1)) * (1 - shut)
    instances.forEach(({ mesh, index }) => {
      mesh.morphTargetInfluences[index] = value
    })
  })
  controls?.update()
  room?.update(camera)
  renderer.render(scene, camera)
}

if (renderer) {
  new ResizeObserver(resizeRenderer).observe(canvas)
  resizeRenderer()
  requestAnimationFrame(renderFrame)
}

const expressionPatterns = {
  happy: /smil|happy|grin/i,
  curious: /curious|brow.*(up|rais)|ear.*(up|rais)/i,
  surprised: /surpris|eye.*(wide|open)/i,
}
const mouthClosedPattern = /(mouth|jaw).*(clos|shut)|(clos|shut).*(mouth|jaw)/i

const browUpPattern = /brow.*(up|rais)/i
const earUpPattern = /ear.*(up|rais)/i
const earBackPattern = /ear.*back/i

// Used when the model has no single shape for an expression. Optional shapes are skipped when missing.
const builtFaces = {
  happy: {
    panting: true,
    shapes: [[mouthOpenPattern, 0.8], [tonguePattern, 1], [squintPattern, 1]],
    optional: [[earBackPattern, 0.6]],
  },
  surprised: {
    panting: false,
    shapes: [[browUpPattern, 1], [mouthOpenPattern, 0.45]],
    optional: [[earUpPattern, 1]],
  },
}

// How much joy from petting it takes before he starts each reaction.
const PANT_JOY = 0.35
const WIGGLE_JOY = 0.7
const WIGGLE_STOPS_AT = 0.4
const TREAT_JOY = 0.95
const joyfulShapes = [
  // [shape, joy where it starts, joy where it is complete, amount]
  [squintPattern, 0.02, 0.25, 1],
  [earBackPattern, 0.02, 0.3, 1],
  [mouthOpenPattern, PANT_JOY, 0.6, 0.8],
  [tonguePattern, PANT_JOY, 0.6, 1],
]

function joyfulShape(name, joy) {
  const shape = joyfulShapes.find(([pattern]) => pattern.test(name))
  if (!shape) return 0
  const [, start, complete, amount] = shape
  return THREE.MathUtils.smoothstep(joy, start, complete) * amount
}

function startReaction(clip) {
  reactionAction = mixer.clipAction(clip).reset().setEffectiveWeight(1).fadeIn(0.35).play()
  activeAction.fadeOut(0.35)
  return reactionAction
}

// Goes back to the movement chosen in the menu.
function endReaction() {
  reactionAction.fadeOut(0.5)
  activeAction.enabled = true
  activeAction.setEffectiveWeight(1).fadeIn(0.5)
  reactionAction = undefined
}

// Enough petting sets off the wigglebutt; the chosen movement resumes once he calms down.
function updateReaction(joy) {
  if (!mixer || !activeAction || treatButton.disabled) return
  if (!reactionAction && joy >= WIGGLE_JOY) {
    const clip = animationClips.find(({ name }) => /wiggle/i.test(name))
    if (clip && clip !== activeAction.getClip()) startReaction(clip)
  } else if (reactionAction && joy < WIGGLE_STOPS_AT) {
    endReaction()
  }
}

// The biscuit drops, he eats it, and he is very happy about it. The button is disabled throughout.
function giveTreat() {
  if (!treat || treatButton.disabled) return
  treatButton.disabled = true
  if (reactionAction) endReaction()
  treat.drop()
}

function updateTreat(delta) {
  if (!treat) return
  if (treatButton.disabled && !treat.falling && !eatAction) {
    eatAction = startReaction(eatClip)
    eatAction.setLoop(THREE.LoopOnce)
    eatAction.clampWhenFinished = true
  }
  treat.update(delta, eatAction?.time)
  if (eatAction && eatAction.time >= eatClip.duration) {
    endReaction()
    finishTreat()
    petting.addJoy(TREAT_JOY)
  }
}

function finishTreat() {
  eatAction = undefined
  treat?.clear()
  treatButton.disabled = false
}

function matchingTargets(pattern) {
  return [...morphTargets.entries()].filter(([name]) => pattern.test(name))
}

function setMorphValue(name, value) {
  // renderFrame eases each face shape toward its value.
  morphOverrides.set(name, value)
}

function setExpression(expression) {
  panting = false
  morphTargets.forEach((_, name) => setMorphValue(name, 0))
  if (expression === 'neutral') return
  const targets = matchingTargets(expressionPatterns[expression])
  if (!targets.length && canBuildFace(expression)) {
    const face = builtFaces[expression]
    face.shapes.concat(face.optional).forEach(([pattern, amount]) => {
      matchingTargets(pattern).forEach(([name]) => setMorphValue(name, amount))
    })
    panting = face.panting
    return
  }
  targets.forEach(([name]) => setMorphValue(name, 1))
  if (!targets.length) status.textContent = `No ${expression} facial controls found in this model.`
}

function canBuildFace(expression) {
  return Boolean(builtFaces[expression]?.shapes.every(([pattern]) => matchingTargets(pattern).length))
}

function setMouth(state) {
  panting = state === 'pant'
  const openAmount = { closed: 0, open: 1, pant: 0.75 }[state]
  matchingTargets(mouthOpenPattern).forEach(([name]) => setMorphValue(name, openAmount))
  matchingTargets(mouthClosedPattern).forEach(([name]) => setMorphValue(name, openAmount ? 0 : 1))
  matchingTargets(tonguePattern).forEach(([name]) => setMorphValue(name, state === 'pant' ? 1 : 0))
}

function showMorphControls() {
  const hasMorphs = morphTargets.size > 0
  expressionButtons.forEach((button) => {
    const pattern = expressionPatterns[button.dataset.expression]
    const { expression } = button.dataset
    button.disabled = expression !== 'neutral'
      && !matchingTargets(pattern).length
      && !canBuildFace(expression)
  })
  mouthButtons.forEach((button) => {
    const canOpen = matchingTargets(mouthOpenPattern).length
    const supported = {
      open: canOpen,
      closed: canOpen || matchingTargets(mouthClosedPattern).length,
      pant: canOpen && matchingTargets(tonguePattern).length,
    }[button.dataset.mouth]
    button.disabled = !supported
  })
  expressionHelp.textContent = hasMorphs
    ? ''
    : 'This model has no facial morph targets yet. Add them in a 3D editor to enable expressions.'
  expressionHelp.hidden = hasMorphs

  if (!hasMorphs) return
  const list = document.querySelector('#morph-list')
  morphTargets.forEach((instances, name) => {
    const row = document.createElement('label')
    row.className = 'morph-row'
    row.innerHTML = `<span></span><input type="range" min="0" max="1" step="0.01"><output>0%</output>`
    row.querySelector('span').textContent = name
    const slider = row.querySelector('input')
    const output = row.querySelector('output')
    slider.setAttribute('aria-label', `${name} morph target`)
    slider.addEventListener('input', () => {
      panting = false
      const value = Number(slider.value)
      setMorphValue(name, value)
      output.value = `${Math.round(value * 100)}%`
    })
    list.append(row)
  })
  document.querySelector('#morph-details').hidden = false
}

function setAnimation(index) {
  if (!mixer || !model) return
  mixer.stopAllAction()
  finishTreat()
  reactionAction = undefined
  activeAction = mixer.clipAction(animationClips[index])
  activeAction.reset().setEffectiveWeight(1).play()
  playButton.textContent = 'Ⅱ'
  playButton.setAttribute('aria-label', 'Pause animation')
}

// Frames all of him with room for the wall behind and the buttons below, on any screen shape.
const CAMERA_SIDE = 0.35
const cameraDistance = () => THREE.MathUtils.lerp(3.35, 2.75, THREE.MathUtils.smoothstep(camera.aspect, 0.5, 1.3))

function fitLettering() {
  room?.fitLettering(camera.aspect, Math.atan2(CAMERA_SIDE, cameraDistance()))
}

function placeCamera() {
  const height = modelHeight
  camera.position.set(height * CAMERA_SIDE, height * 0.72, height * cameraDistance())
  camera.near = Math.max(height / 100, 0.01)
  camera.far = height * 20
  camera.updateProjectionMatrix()
  controls.target.set(0, height * 0.48, 0)
  controls.minDistance = height * 1.1
  // Keep the camera inside the room and above the floor.
  controls.maxDistance = height * 4
  controls.maxPolarAngle = Math.PI * 0.52
  controls.enablePan = false
  controls.enabled = true
  controls.update()
}

function loadModel() {
  if (!renderer) return
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(
    `${import.meta.env.BASE_URL}models/ganon.glb`,
    (gltf) => {
      model = gltf.scene
      scene.add(model)
      const bounds = new THREE.Box3().setFromObject(model)
      const size = bounds.getSize(new THREE.Vector3())
      const center = bounds.getCenter(new THREE.Vector3())
      const height = Math.max(size.y, 0.1)
      model.position.x -= center.x
      model.position.y -= bounds.min.y
      model.position.z -= center.z
      modelHeight = height
      placeCamera()
      createRoom({ scene, height }).then((built) => {
        room = built
        fitLettering()
      })

      model.traverse((object) => {
        if (object.isMesh) object.castShadow = true
        if (!object.isMesh || !object.morphTargetDictionary) return
        Object.entries(object.morphTargetDictionary).forEach(([name, index]) => {
          if (!morphTargets.has(name)) morphTargets.set(name, [])
          morphTargets.get(name).push({ mesh: object, index })
        })
      })
      showMorphControls()
      petting = createPetting({ canvas, camera, model })
      viewerActions.hidden = false

      if (gltf.animations.length) {
        animationClips = gltf.animations
        // A copy, so feeding him doesn't disturb the Eat movement in the menu.
        eatClip = animationClips.find((clip) => /^eat/i.test(clip.name))?.clone()
        if (eatClip) {
          treat = createTreat({ scene, height })
          treatButton.hidden = false
        }
        mixer = new THREE.AnimationMixer(model)
        animationSelect.replaceChildren(...gltf.animations.map((clip, index) => {
          const option = document.createElement('option')
          option.value = index
          option.textContent = clip.name || `Animation ${index + 1}`
          return option
        }))
        animationSelect.disabled = false
        playButton.disabled = false
        restartButton.disabled = false
        const idleIndex = Math.max(animationClips.findIndex((clip) => /^idle$/i.test(clip.name)), 0)
        animationSelect.value = idleIndex
        setAnimation(idleIndex)
      }

      placeholder.hidden = true
      viewerHint.hidden = false
      status.textContent = 'Ganon is here'
    },
    undefined,
    () => {
      status.textContent = 'Ganon’s model didn’t load. Check that public/models/ganon.glb exists.'
      placeholder.textContent = status.textContent
    },
  )
}

animationSelect.addEventListener('change', () => setAnimation(Number(animationSelect.value)))
playButton.addEventListener('click', () => {
  if (!activeAction) return
  if (activeAction.paused) {
    activeAction.paused = false
    playButton.textContent = 'Ⅱ'
    playButton.setAttribute('aria-label', 'Pause animation')
  } else {
    activeAction.paused = true
    playButton.textContent = '▶'
    playButton.setAttribute('aria-label', 'Play animation')
  }
})
petButton.addEventListener('click', () => petting?.petFor(3))
treatButton.addEventListener('click', giveTreat)
restartButton.addEventListener('click', () => setAnimation(Number(animationSelect.value)))
expressionButtons.forEach((button) => {
  button.addEventListener('click', () => setExpression(button.dataset.expression))
})
mouthButtons.forEach((button) => {
  button.addEventListener('click', () => setMouth(button.dataset.mouth))
})

// The hint has done its job once someone touches the room.
canvas.addEventListener('pointerdown', () => { viewerHint.hidden = true }, { once: true, capture: true })

loadModel()
