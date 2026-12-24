import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Sizes are in Ganon's standing heights. The seat is at zero, because that is where he stands.
export const SEAT_HEIGHT = 1
const SEAT = { width: 4.2, front: 1.12, back: -1.02 }
const BACK_TOP = 0.86
const CHARCOAL = '#2f394b'

function textureFrom(width, height, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d'), width, height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

function colorTexture(...args) {
  const texture = textureFrom(...args)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

// Fine ribbed knit, like the cover in his photos.
function knitMaterial(shade = 1) {
  const map = colorTexture(256, 256, (context) => {
    context.fillStyle = CHARCOAL
    context.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 9000; i += 1) {
      const light = Math.random() < 0.55
      context.fillStyle = light ? `rgba(190, 205, 230, ${Math.random() * 0.13})` : `rgba(0, 0, 0, ${Math.random() * 0.3})`
      context.fillRect(Math.random() * 256, Math.random() * 256, 1, 2 + Math.random() * 4)
    }
  })
  const bumpMap = textureFrom(256, 256, (context) => {
    const ribs = 32
    for (let rib = 0; rib < ribs; rib += 1) {
      const x = (rib * 256) / ribs
      const gradient = context.createLinearGradient(x, 0, x + 256 / ribs, 0)
      gradient.addColorStop(0, '#111')
      gradient.addColorStop(0.5, '#eee')
      gradient.addColorStop(1, '#111')
      context.fillStyle = gradient
      context.fillRect(x, 0, 256 / ribs, 256)
    }
  })
  map.repeat.set(2, 2)
  bumpMap.repeat.set(2, 2)
  return new THREE.MeshStandardMaterial({
    map, bumpMap, bumpScale: 1.4, roughness: 1, color: new THREE.Color().setScalar(shade),
  })
}

// A box with soft edges whose faces swell outwards, as stuffing does.
function cushion(size, material, puff = 0.06, radius = 0.11) {
  const geometry = new RoundedBoxGeometry(size.x, size.y, size.z, puff ? 7 : 3, radius)
  const { position, normal } = geometry.attributes
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i)
    const y = position.getY(i)
    const z = position.getZ(i)
    const across = (value, extent) => Math.max(1 - (value / (extent / 2)) ** 2, 0) ** 0.6
    const swell = puff * (
      Math.abs(normal.getY(i)) * across(x, size.x) * across(z, size.z)
      + Math.abs(normal.getZ(i)) * across(x, size.x) * across(y, size.y)
    )
    position.setXYZ(i, x, y + Math.sign(normal.getY(i)) * Math.abs(normal.getY(i)) * swell, z + normal.getZ(i) * swell)
  }
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  return mesh
}

// Knife-edged square pillow: fat in the middle, pinched along the seams and at the corners.
function pillow(size, map) {
  const geometry = new THREE.SphereGeometry(1, 36, 24)
  const { position, uv } = geometry.attributes
  const squared = (value) => Math.sign(value) * Math.abs(value) ** 0.42
  for (let i = 0; i < position.count; i += 1) {
    const x = squared(position.getX(i))
    const y = squared(position.getY(i))
    const depth = position.getZ(i) * 0.36 * (1 - 0.25 * Math.abs(x * y))
    const pinch = 1 - 0.08 * (1 - Math.abs(x * y))
    position.setXYZ(i, x * pinch * size / 2, y * pinch * size / 2, depth * size)
    uv.setXY(i, x / 2 + 0.5, y / 2 + 0.5)
  }
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, roughness: 1 }))
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

// The fuzzy black and white one.
const fuzzyPillow = () => colorTexture(256, 256, (context) => {
  context.fillStyle = '#17181b'
  context.fillRect(0, 0, 256, 256)
  context.lineCap = 'round'
  for (let i = 0; i < 7000; i += 1) {
    const x = Math.random() * 256
    const y = Math.random() * 256
    const swirl = x * 0.021 + y * 0.034 + 1.7 * Math.sin(y * 0.026 + 1) + 1.3 * Math.sin(x * 0.037 - y * 0.012)
    const pale = Math.sin(swirl * 2.1) + 0.5 * Math.sin(x * 0.09 + y * 0.05) + (Math.random() - 0.5) * 0.5 > 0.25
    const shade = pale ? 190 + Math.random() * 50 : 20 + Math.random() * 40
    context.strokeStyle = `rgba(${shade}, ${shade}, ${shade}, 0.8)`
    context.lineWidth = 1.2
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x + (Math.random() - 0.5) * 12, y + 5 + Math.random() * 8)
    context.stroke()
  }
})

// Navy with white bones, borrowed from the print on his pool float.
const bonePillow = () => colorTexture(256, 256, (context) => {
  context.fillStyle = '#1b2a4c'
  context.fillRect(0, 0, 256, 256)
  context.strokeStyle = context.fillStyle = '#dfe6ee'
  context.lineCap = 'round'
  const bones = [[62, 58, 0.5], [176, 74, -0.6], [96, 146, -0.2], [204, 170, 0.8], [58, 214, 0.9], [146, 224, -0.4]]
  bones.forEach(([x, y, angle]) => {
    context.save()
    context.translate(x, y)
    context.rotate(angle)
    context.lineWidth = 9
    context.beginPath()
    context.moveTo(-17, 0)
    context.lineTo(17, 0)
    context.stroke()
    for (const [dx, dy] of [[-20, -6], [-20, 6], [20, -6], [20, 6]]) {
      context.beginPath()
      context.arc(dx, dy, 7.5, 0, Math.PI * 2)
      context.fill()
    }
    context.restore()
  })
})

const fleece = () => colorTexture(512, 512, (context) => {
  const flame = (color, points) => {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 4) context.quadraticCurveTo(...points.slice(i, i + 4))
    context.fill()
  }
  // Drawn with the flame on the side nearest Ganon, which is the side you see.
  context.translate(512, 0)
  context.scale(-1, 1)
  context.fillStyle = '#b3141f'
  context.fillRect(0, 0, 512, 512)
  context.fillStyle = '#1f4fa3'
  context.fillRect(0, 0, 70, 512)
  context.fillStyle = '#8b8f96'
  context.fillRect(70, 0, 34, 512)
  flame('#cf6f1f', [512, 250, 380, 250, 200, 330, 330, 350, 270, 440, 420, 400, 512, 440])
  flame('#e8b52f', [512, 290, 400, 285, 280, 335, 380, 355, 350, 405, 440, 375, 512, 400])
  for (let i = 0; i < 90000; i += 1) {
    context.fillStyle = Math.random() < 0.5 ? 'rgba(255, 235, 225, 0.1)' : 'rgba(20, 0, 0, 0.16)'
    context.fillRect(Math.random() * 512, Math.random() * 512, 1, 1 + Math.random())
  }
})

const fleeceNap = () => textureFrom(256, 256, (context) => {
  context.fillStyle = '#777'
  context.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 16000; i += 1) {
    const shade = Math.random() * 255
    context.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.5)`
    context.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
  }
})

// Rounded ridges with narrow valleys, the way thick cloth bunches up.
const ridge = (value) => 1 - Math.abs(Math.sin(value)) ** 0.8

// His red blanket, shoved to one side of the seat and hanging over the front edge.
function blanket() {
  const width = 1.15
  const onSeat = 0.8
  const hanging = 0.62
  const edgeRadius = 0.13
  const bend = (edgeRadius * Math.PI) / 2
  const length = onSeat + bend + hanging
  const geometry = new THREE.PlaneGeometry(width, length, 72, 96)
  const { position } = geometry.attributes
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i)
    const along = length / 2 - position.getY(i)
    const wander = 0.5 * Math.sin(along * 3.1 + 0.6) + 0.25 * Math.sin(along * 7.3)
    const rumple = 0.075 * ridge(x * 5.2 + wander * 1.6) + 0.045 * ridge(x * 9.7 - along * 3.4 + 1.1)
    const bunch = 0.07 * ridge(along * 6.5 + x * 3.6 + Math.sin(x * 5)) * Math.max(1 - along / onSeat, 0)
    const edge = Math.min((width / 2 - Math.abs(x)) / 0.07, along / 0.07, 1)
    const lift = 0.02 + (rumple + bunch) * (0.35 + 0.65 * Math.max(edge, 0))
    let y = 0
    let z = 0
    let up = 1
    let out = 0
    if (along < onSeat) {
      z = along - onSeat
    } else if (along < onSeat + bend) {
      const turn = (along - onSeat) / edgeRadius
      up = Math.cos(turn)
      out = Math.sin(turn)
      z = out * edgeRadius
      y = (up - 1) * edgeRadius
    } else {
      up = 0
      out = 1
      z = edgeRadius
      y = -edgeRadius - (along - onSeat - bend)
    }
    const drift = 0.07 * Math.sin(along * 2.6) + 0.03 * Math.sin(along * 8 + x * 2)
    // Bunched cloth takes up width, so the far end is narrower than the hanging end.
    const gather = 0.78 + 0.22 * Math.min(along / onSeat, 1)
    const hem = 0.05 * Math.sin(x * 6) * Math.max((along - onSeat) / hanging, 0)
    position.setXYZ(i, x * gather + drift, y + up * lift + hem, z + out * lift)
  }
  geometry.computeVertexNormals()
  const bumpMap = fleeceNap()
  bumpMap.repeat.set(5, 7)
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    map: fleece(), bumpMap, bumpScale: 0.7, roughness: 1, side: THREE.DoubleSide,
  }))
  mesh.receiveShadow = true
  return mesh
}

export function createSofa(height) {
  const sofa = new THREE.Group()
  const back = new THREE.Group()
  const knit = knitMaterial()
  const darkKnit = knitMaterial(0.72)
  const place = (mesh, x, y, z, parent = sofa) => {
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }

  const depth = SEAT.front - SEAT.back
  const middle = (SEAT.front + SEAT.back) / 2
  const seatWidth = SEAT.width / 3
  for (let i = -1; i <= 1; i += 1) {
    // The swell is taken off the height, so his paws meet the cushion instead of sinking in.
    place(cushion({ x: seatWidth - 0.015, y: 0.42, z: depth }, knit, 0.035), i * seatWidth, -0.24, middle)
    const rest = place(cushion({ x: seatWidth - 0.02, y: BACK_TOP, z: 0.42 }, knit, 0.09, 0.14), i * seatWidth, BACK_TOP / 2 - 0.04, SEAT.back - 0.14, back)
    rest.rotation.x = -0.1
  }
  place(cushion({ x: SEAT.width + 0.1, y: 0.42, z: depth + 0.2 }, darkKnit, 0, 0.05), 0, -0.66, middle - 0.14)
  place(cushion({ x: SEAT.width + 0.7, y: 1.55, z: 0.26 }, darkKnit, 0, 0.1), 0, -0.1, SEAT.back - 0.44, back)
  for (const side of [-1, 1]) {
    place(cushion({ x: 0.46, y: 1.3, z: depth + 0.42 }, knit, 0.03, 0.16), side * (SEAT.width / 2 + 0.22), -0.24, middle - 0.16)
    for (const z of [SEAT.front - 0.2, SEAT.back - 0.3]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.16, 16), new THREE.MeshStandardMaterial({ color: '#2a1a12', roughness: 0.6 }))
      place(foot, side * (SEAT.width / 2), -SEAT_HEIGHT + 0.06, z)
    }
  }

  const fuzzy = place(pillow(0.74, fuzzyPillow()), -1.5, 0.4, -0.62, back)
  fuzzy.rotation.set(-0.3, 0.35, 0.12)
  const bones = place(pillow(0.7, bonePillow()), 1.42, 0.37, -0.6, back)
  bones.rotation.set(-0.32, -0.4, -0.16)
  place(blanket(), 1.24, 0, SEAT.front - 0.11).rotation.y = -0.06

  sofa.add(back)
  sofa.scale.setScalar(height)
  return {
    sofa,
    // From behind, the back of the sofa would hide him, so it steps out of the way.
    update(camera) {
      back.visible = camera.position.z > SEAT.back * height * 0.9
    },
  }
}
