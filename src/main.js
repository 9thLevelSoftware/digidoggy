import './style.css'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createPetting } from './petting.js'
import { createTreat } from './treat.js'

document.querySelector('#app').innerHTML = `
  <main class="page">
    <header class="topbar">
      <a class="brand" href="/" aria-label="Ganon's Place home">
        <span class="brand-mark" aria-hidden="true">✳</span>
        <span>Ganon's Place</span>
      </a>
      <span class="topbar-note">A little corner of the internet for our best friend</span>
    </header>

    <section class="welcome" aria-labelledby="welcome-title">
      <div class="welcome-copy">
        <p class="eyebrow">OUR VERY GOOD DOG</p>
        <h1 id="welcome-title">Hi, Ganon <span aria-hidden="true">🐾</span></h1>
        <p class="intro">Come say hello, pick an expression, and spend a little time with our favorite face.</p>
      </div>
      <div class="status-pill"><span class="status-dot"></span><span id="model-status" role="status">Ready when you are</span></div>
    </section>

    <section class="studio" aria-label="Ganon's interactive model">
      <div class="viewer-panel">
        <div class="viewer-stage" id="viewer-stage">
          <canvas id="pet-canvas" aria-label="Interactive 3D model of Ganon"></canvas>
          <div class="model-placeholder" id="model-placeholder">
            <div class="placeholder-art" aria-hidden="true">
              <svg viewBox="0 0 180 180" fill="none">
                <circle cx="90" cy="90" r="78" fill="#F6D78E"/>
                <path d="M47 75c-14-28-24-22-22 4 1 14 9 25 22 24m86-28c14-28 24-22 22 4-1 14-9 25-22 24" fill="#8B563E"/>
                <path d="M51 74c8-19 20-28 39-28s31 9 39 28v35c0 25-18 43-39 43s-39-18-39-43V74Z" fill="#C8875F"/>
                <path d="M70 93c5-6 11-6 16 0m8 0c5-6 11-6 16 0" stroke="#53392D" stroke-width="5" stroke-linecap="round"/>
                <ellipse cx="90" cy="112" rx="12" ry="8" fill="#53392D"/>
                <path d="M90 120v8c-6 6-12 5-16 1m16-1c6 6 12 5 16 1" stroke="#53392D" stroke-width="3" stroke-linecap="round"/>
                <circle cx="63" cy="109" r="4" fill="#E99587"/><circle cx="117" cy="109" r="4" fill="#E99587"/>
              </svg>
            </div>
            <p class="placeholder-title">Ganon is almost home</p>
            <p class="placeholder-copy">Add his 3D model to <code>public/models/ganon.glb</code> to bring him into the room.</p>
          </div>
          <div class="viewer-hint" id="viewer-hint" hidden>Stroke Ganon to pet him · Drag the background to look around</div>
        </div>
        <div class="viewer-actions" id="viewer-actions" hidden>
          <button class="action-button" id="pet-button" type="button">Pet Ganon</button>
          <button class="action-button" id="treat-button" type="button" hidden>Give a treat</button>
        </div>
        <div class="animation-bar">
          <label for="animation-select">MOVEMENT</label>
          <select id="animation-select" disabled aria-label="Choose an animation">
            <option>No animations loaded</option>
          </select>
          <button class="icon-button" id="play-button" type="button" disabled aria-label="Play animation">▶</button>
          <button class="icon-button" id="restart-button" type="button" disabled aria-label="Restart animation">↺</button>
        </div>
      </div>

      <aside class="controls-panel" aria-label="Expression controls">
        <div class="panel-heading">
          <p class="eyebrow">MAKE A FACE</p>
          <h2>Expressions</h2>
          <p class="panel-copy" id="expression-help">Expressions will be ready when the model has facial controls.</p>
        </div>
        <div class="expression-grid" id="expression-controls">
          <button class="expression-button" data-expression="neutral" type="button" disabled><span>😌</span>Neutral</button>
          <button class="expression-button" data-expression="happy" type="button" disabled><span>😊</span>Happy</button>
          <button class="expression-button" data-expression="curious" type="button" disabled><span>🤔</span>Curious</button>
          <button class="expression-button" data-expression="surprised" type="button" disabled><span>😮</span>Surprised</button>
        </div>
        <div class="mouth-controls">
          <div><h3>Mouth</h3><p>What should Ganon say?</p></div>
          <div class="mouth-buttons">
            <button class="mouth-button" data-mouth="closed" type="button" disabled>Closed</button>
            <button class="mouth-button" data-mouth="open" type="button" disabled>Open</button>
            <button class="mouth-button" data-mouth="pant" type="button" disabled>Pant</button>
          </div>
        </div>
        <details class="morph-details" id="morph-details" hidden>
          <summary>Fine-tune face</summary>
          <div class="morph-list" id="morph-list"></div>
        </details>
        <div class="family-note">
          <span aria-hidden="true">♡</span>
          <p>Made with love, for the people who love him.</p>
        </div>
      </aside>
    </section>
    <footer>More good friends can join us here one day. <span>Ganon &amp; family</span></footer>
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
scene.background = new THREE.Color('#f4ead9')
scene.add(new THREE.HemisphereLight(0xfff7e9, 0x84664f, 2.2))

const keyLight = new THREE.DirectionalLight(0xfff3d9, 3)
keyLight.position.set(4, 7, 5)
scene.add(keyLight)

const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100)
camera.position.set(0, 1.4, 4)

let renderer
let controls
let mixer
let activeAction
let model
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
  renderer.outputColorSpace = THREE.SRGBColorSpace
  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.enabled = false
} catch {
  status.textContent = 'This browser needs WebGL to show the 3D model.'
}

function resizeRenderer() {
  if (!renderer) return
  const { width, height } = canvas.getBoundingClientRect()
  if (!width || !height) return
  renderer.setSize(width, height, false)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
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
    ? 'Choose a face, or fine-tune the model’s facial controls below.'
    : 'This model has no facial morph targets yet. Add them in a 3D editor to enable expressions.'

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
      camera.position.set(0, height * 0.68, Math.max(height * 2.5, 1))
      camera.near = Math.max(height / 100, 0.01)
      camera.far = Math.max(height * 20, 100)
      camera.updateProjectionMatrix()
      controls.target.set(0, height * 0.45, 0)
      controls.minDistance = height * 0.8
      controls.maxDistance = height * 6
      controls.enabled = true
      controls.update()

      model.traverse((object) => {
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
      status.textContent = 'Add Ganon’s model to public/models/ganon.glb to get started.'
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

loadModel()
