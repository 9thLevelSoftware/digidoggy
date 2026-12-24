import * as THREE from 'three'
import { createSofa, SEAT_HEIGHT } from './sofa.js'

const WALL_BLUE = '#1b4756'
const WALL_DARK = '#12333f'
const LETTER_BLUE = '#6fb4c4'
const CARPET = '#6a5a4e'
const RUG = '#4a5359'
const RING_BLUE = '#2f7fd0'

// Sizes are in Ganon's standing heights.
const WALL_RADIUS = 4.6
const WALL_HEIGHT = 5
const DADO_HEIGHT = 1.35
const RUG_SIZE = { x: 2.5, z: 1.9 }
const RUG_TUFTS = 5000
const FONT = '"Bowlby One"'

// Speckle that keeps flat paint and carpet from looking like plastic.
function speckleTexture(color, { dots, strength, repeat }) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const context = canvas.getContext('2d')
  context.fillStyle = color
  context.fillRect(0, 0, 256, 256)
  for (let i = 0; i < dots; i += 1) {
    const light = Math.random() < 0.5
    context.fillStyle = `rgba(${light ? '255, 244, 225' : '0, 0, 0'}, ${Math.random() * strength})`
    context.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(...repeat)
  texture.anisotropy = 8
  return texture
}

function buildWalls(height) {
  const radius = WALL_RADIUS * height
  const walls = new THREE.Group()
  const band = (from, to, color, inset = 0) => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius - inset, radius - inset, (to - from) * height, 96, 1, true),
      new THREE.MeshStandardMaterial({
        map: speckleTexture(color, { dots: 5000, strength: 0.05, repeat: [24, 4] }),
        roughness: 0.95,
        side: THREE.BackSide,
      }),
    )
    mesh.position.y = ((from + to) / 2) * height
    walls.add(mesh)
  }
  band(DADO_HEIGHT, WALL_HEIGHT, WALL_BLUE)
  band(0, DADO_HEIGHT, WALL_DARK)
  band(DADO_HEIGHT - 0.02, DADO_HEIGHT + 0.02, LETTER_BLUE, 0.02 * height)
  band(0, 0.12, WALL_BLUE, 0.03 * height)
  return walls
}

function buildFloor(height) {
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(WALL_RADIUS * height, 64),
    new THREE.MeshStandardMaterial({
      map: speckleTexture(CARPET, { dots: 26000, strength: 0.28, repeat: [14, 14] }),
      roughness: 1,
    }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.03 * height
  floor.receiveShadow = true
  return floor
}

// The grey shag rug from his photos: a flat base with thousands of short tufts standing on it.
function buildRug(height) {
  const rug = new THREE.Group()
  const width = RUG_SIZE.x * height
  const depth = RUG_SIZE.z * height
  const base = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(RUG).multiplyScalar(0.55), roughness: 1 }),
  )
  base.rotation.x = -Math.PI / 2
  base.position.y = -0.024 * height
  base.receiveShadow = true

  const tuft = new THREE.ConeGeometry(0.0085 * height, 0.05 * height, 3, 1, true)
  tuft.translate(0, 0.025 * height, 0)
  const tufts = new THREE.InstancedMesh(
    tuft,
    new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }),
    RUG_TUFTS,
  )
  const matrix = new THREE.Matrix4()
  const rotation = new THREE.Quaternion()
  const lean = new THREE.Euler()
  const position = new THREE.Vector3()
  const scale = new THREE.Vector3()
  const color = new THREE.Color()
  for (let i = 0; i < RUG_TUFTS; i += 1) {
    position.set((Math.random() - 0.5) * width, -0.026 * height, (Math.random() - 0.5) * depth)
    lean.set((Math.random() - 0.5) * 1.3, Math.random() * Math.PI, (Math.random() - 0.5) * 1.3)
    const size = 0.6 + Math.random() * 0.5
    matrix.compose(position, rotation.setFromEuler(lean), scale.set(1, size, 1))
    tufts.setMatrixAt(i, matrix)
    tufts.setColorAt(i, color.set(RUG).multiplyScalar(0.7 + Math.random() * 0.75))
  }
  tufts.receiveShadow = true
  rug.add(base, tufts)
  rug.position.z = 1.9 * height
  return rug
}

// His blue tyre-tread tug ring.
function buildRing(height) {
  const geometry = new THREE.TorusGeometry(0.135 * height, 0.034 * height, 20, 160)
  const { position, normal } = geometry.attributes
  for (let i = 0; i < position.count; i += 1) {
    const around = Math.atan2(position.getY(i), position.getX(i))
    const outward = Math.max(normal.getX(i) * Math.cos(around) + normal.getY(i) * Math.sin(around), 0)
    const side = Math.sign(normal.getZ(i)) || 1
    const tread = Math.sin(around * 26 + side * 0.9) > 0.1 ? 0.009 : 0
    const lift = tread * height * outward
    position.setXYZ(
      i,
      position.getX(i) + Math.cos(around) * lift,
      position.getY(i) + Math.sin(around) * lift,
      position.getZ(i),
    )
  }
  geometry.computeVertexNormals()
  const ring = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: RING_BLUE, roughness: 0.55 }))
  ring.rotation.set(-Math.PI / 2 + 0.03, 0.03, 0.4)
  ring.position.set(-0.95 * height, 0.045 * height, 0.5 * height)
  ring.castShadow = true
  ring.receiveShadow = true
  return ring
}

function wordTexture(word) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  const size = 300
  context.font = `${size}px ${FONT}`
  const { width, actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = context.measureText(word)
  canvas.width = Math.ceil(width) + 8
  canvas.height = Math.ceil(ascent + descent) + 8
  context.font = `${size}px ${FONT}`
  context.fillStyle = LETTER_BLUE
  context.fillText(word, 4, ascent + 4)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return { texture, aspect: canvas.width / canvas.height }
}

// A word painted on the round wall, centred on `angle` as seen from the middle of the room.
function paintedWord(word) {
  const { texture, aspect } = wordTexture(word)
  const material = new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.95, side: THREE.BackSide })
  texture.wrapS = THREE.RepeatWrapping
  // Seen from inside the cylinder, the texture would otherwise read backwards.
  texture.repeat.x = -1
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material)
  return {
    mesh,
    place(radius, angle, width, bottom) {
      const arc = width / radius
      const tall = width / aspect
      mesh.geometry.dispose()
      mesh.geometry = new THREE.CylinderGeometry(radius, radius, tall, 48, 1, true, angle - arc / 2, arc)
      mesh.position.y = bottom + tall / 2
    },
  }
}

function buildLights(scene, height) {
  scene.add(new THREE.HemisphereLight(0xffe9cf, 0x3d4a52, 1.25))
  const lamp = new THREE.SpotLight(0xffdfb0, 60 * height * height, 0, 0.62, 0.9, 2)
  lamp.position.set(1.9 * height, 3.4 * height, 3 * height)
  lamp.target.position.set(0, 0.35 * height, -0.2 * height)
  lamp.castShadow = true
  lamp.shadow.mapSize.set(1024, 1024)
  lamp.shadow.camera.near = height
  lamp.shadow.camera.far = 9 * height
  lamp.shadow.radius = 5
  lamp.shadow.normalBias = 0.02 * height
  // Cool light from behind, so his outline stands off the wall.
  const rim = new THREE.DirectionalLight(0x9fd3e6, 1.6)
  rim.position.set(-3, 3, -4)
  const wallGlow = new THREE.PointLight(0xe6f1ff, 11 * height * height, 0, 2)
  wallGlow.position.set(0, 2.6 * height, -2.7 * height)
  const backGlow = wallGlow.clone()
  backGlow.position.z *= -1
  backGlow.intensity *= 0.6
  scene.add(lamp, lamp.target, rim, wallGlow, backGlow)
}

// Builds the room around Ganon and returns what has to change as the screen and the camera do.
export async function createRoom({ scene, height }) {
  scene.background = new THREE.Color(WALL_DARK)
  // The room's floor is below him: he is up on the sofa.
  const ground = new THREE.Group()
  ground.add(buildWalls(height), buildFloor(height), buildRug(height))
  ground.position.y = -SEAT_HEIGHT * height
  const { sofa, update } = createSofa(height)
  scene.add(ground, sofa, buildRing(height))
  buildLights(scene, height)

  await document.fonts.load(`40px ${FONT}`).catch(() => {})
  const name = paintedWord('GANON')
  const nickname = paintedWord('WIGGLEBUTT')
  scene.add(name.mesh, nickname.mesh)

  const radius = (WALL_RADIUS - 0.03) * height
  return {
    update,
    // On a wide screen the name is huge and he stands in front of it; on a phone it sits above his head.
    // The opening view comes from slightly to one side, so the name goes where that view looks.
    fitLettering(aspect, viewAngle) {
      const wide = THREE.MathUtils.smoothstep(aspect, 0.7, 1.3)
      const mix = (narrow, broad) => THREE.MathUtils.lerp(narrow, broad, wide) * height
      name.place(radius, Math.PI + viewAngle, mix(1.9, 5.2), mix(1.86, 1.13))
      nickname.place(radius, 0, mix(2.2, 6.2), mix(1.86, 1.1))
    },
  }
}
