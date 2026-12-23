import * as THREE from 'three'

const DROP_SECONDS = 0.9
const DROP_HEIGHT = 1.1
// Where Ganon's mouth meets the floor in the Eat clip, as fractions of his standing height.
const EATING_SPOT = { x: 0.025, z: 0.51 }
const BISCUIT_LENGTH = 0.15
// Clip times, in seconds, when his mouth reaches the biscuit, and how much is left after each bite.
const BITES = [[1.45, 0.66], [2.05, 0.33], [2.65, 0]]
const CHEW_FROM = 1.2
const CHEW_UNTIL = 3.5
const CRUMB_SECONDS = 5

function biscuitTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const context = canvas.getContext('2d')
  context.fillStyle = '#c08a4c'
  context.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 900; i += 1) {
    context.fillStyle = Math.random() < 0.5 ? 'rgba(96, 56, 22, 0.28)' : 'rgba(240, 202, 146, 0.3)'
    context.beginPath()
    context.arc(Math.random() * 128, Math.random() * 128, 0.5 + Math.random() * 1.8, 0, Math.PI * 2)
    context.fill()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return texture
}

// A bone-shaped biscuit, one unit long, lying flat.
function biscuitGeometry() {
  const shape = new THREE.Shape()
  const knob = 0.14
  shape.moveTo(-0.27, -0.1)
  shape.lineTo(0.27, -0.1)
  shape.absarc(0.36, -0.12, knob, Math.PI * 0.95, Math.PI * 2.35, false)
  shape.absarc(0.36, 0.12, knob, -Math.PI * 0.35, Math.PI * 1.05, false)
  shape.lineTo(-0.27, 0.1)
  shape.absarc(-0.36, 0.12, knob, -Math.PI * 0.05, Math.PI * 1.35, false)
  shape.absarc(-0.36, -0.12, knob, Math.PI * 0.65, Math.PI * 2.05, false)
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 4, curveSegments: 14,
  })
  geometry.center()
  geometry.rotateX(-Math.PI / 2)
  return geometry
}

// Drops a biscuit in front of Ganon and takes bites out of it as the Eat clip plays.
export function createTreat({ scene, height }) {
  const biteEdge = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0)
  const material = new THREE.MeshStandardMaterial({
    map: biscuitTexture(), roughness: 0.9, side: THREE.DoubleSide, clippingPlanes: [biteEdge],
  })
  const biscuit = new THREE.Mesh(biscuitGeometry(), material)
  const size = height * BISCUIT_LENGTH
  const floor = size * 0.09
  biscuit.scale.setScalar(size)
  biscuit.visible = false

  const crumbs = new THREE.Group()
  const crumbMaterial = new THREE.MeshStandardMaterial({ color: '#b5803f', roughness: 0.95 })
  for (let i = 0; i < 12; i += 1) {
    const crumb = new THREE.Mesh(new THREE.IcosahedronGeometry(size * (0.012 + Math.random() * 0.02)), crumbMaterial)
    const angle = Math.random() * Math.PI * 2
    const spread = size * (0.2 + Math.random() * 0.5)
    crumb.position.set(Math.cos(angle) * spread, size * 0.012, Math.sin(angle) * spread * 0.7)
    crumbs.add(crumb)
  }
  crumbs.visible = false
  const x = height * EATING_SPOT.x
  const z = height * EATING_SPOT.z
  crumbs.position.set(x, 0, z)
  scene.add(biscuit, crumbs)

  let dropSeconds = -1
  let crumbSeconds = 0

  return {
    drop() {
      dropSeconds = 0
      crumbs.visible = false
      biscuit.visible = true
      biteEdge.constant = Infinity
    },
    clear() {
      dropSeconds = -1
      biscuit.visible = false
    },
    get falling() {
      return dropSeconds >= 0 && dropSeconds < DROP_SECONDS
    },
    // eatSeconds is the time within the Eat clip, or undefined while he isn't eating.
    update(delta, eatSeconds) {
      if (dropSeconds >= 0) {
        dropSeconds += delta
        const progress = Math.min(dropSeconds / DROP_SECONDS, 1)
        const bounce = 1 - THREE.MathUtils.clamp(easeOutBounce(progress), 0, 1)
        biscuit.position.set(x, floor + bounce * height * DROP_HEIGHT, z)
        biscuit.rotation.set(bounce * 3, 0.25 + bounce * 2, bounce * 1.5)
      }
      if (eatSeconds !== undefined && biscuit.visible) {
        const left = BITES.reduce((amount, [time, remaining]) => (eatSeconds >= time ? remaining : amount), 1)
        if (left < 1) {
          biteEdge.constant = x + (left - 0.5) * size
          if (!crumbs.visible) crumbSeconds = 0
          crumbs.visible = true
        }
        if (left === 0) biscuit.visible = false
      }
      if (crumbs.visible) {
        crumbSeconds += delta
        crumbs.scale.setScalar(THREE.MathUtils.clamp((CRUMB_SECONDS - crumbSeconds) * 2, 0.001, 1))
        if (crumbSeconds > CRUMB_SECONDS) crumbs.visible = false
      }
    },
    // How far his mouth is open, from 0 to 1, while he chews.
    chew(eatSeconds) {
      if (eatSeconds === undefined || eatSeconds < CHEW_FROM || eatSeconds > CHEW_UNTIL) return 0
      return 0.3 + 0.3 * Math.sin((eatSeconds - CHEW_FROM) * Math.PI * 2 * 2.2)
    },
  }
}

function easeOutBounce(t) {
  if (t < 0.6) return (t / 0.6) ** 2
  if (t < 0.85) return 1 - 0.12 * (1 - ((t - 0.725) / 0.125) ** 2)
  return 1 - 0.03 * (1 - ((t - 0.925) / 0.075) ** 2)
}
