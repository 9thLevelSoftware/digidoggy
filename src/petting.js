import * as THREE from 'three'

const REAR_BONES = /hips|tail|rearleg/i
// Measured in canvas widths, so it takes the same effort on a phone as on a desktop.
const STROKE_WIDTHS_TO_FULL_JOY = 1.8
const REAR_BONUS = 2
const JOY_FADE_SECONDS = 6
// He keeps enjoying it briefly after the last stroke before his mood starts to fade.
const AFTERGLOW_SECONDS = 0.6

// Boxes that follow the skeleton. Hit-testing them is much cheaper than testing the
// skinned mesh, whose every vertex would have to be posed on the CPU.
function buildTouchBoxes(model) {
  const boxes = []
  const vertex = new THREE.Vector3()
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes
    const bounds = new Map()
    for (let i = 0; i < position.count; i += 5) {
      let strongest = 0
      for (let j = 1; j < 4; j += 1) {
        if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, strongest)) strongest = j
      }
      const boneIndex = skinIndex.getComponent(i, strongest)
      vertex.fromBufferAttribute(position, i)
        .applyMatrix4(mesh.bindMatrix)
        .applyMatrix4(mesh.skeleton.boneInverses[boneIndex])
      if (!bounds.has(boneIndex)) bounds.set(boneIndex, new THREE.Box3())
      bounds.get(boneIndex).expandByPoint(vertex)
    }
    bounds.forEach((bound, boneIndex) => {
      const size = bound.getSize(new THREE.Vector3())
      const box = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z))
      bound.getCenter(box.position)
      box.visible = false
      mesh.skeleton.bones[boneIndex].add(box)
      boxes.push(box)
    })
  })
  return boxes
}

// Turns strokes on the model into a joy level from 0 to 1. Dragging anywhere else is left alone,
// so it still moves the camera.
export function createPetting({ canvas, camera, model }) {
  const boxes = buildTouchBoxes(model)
  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  let joy = 0
  let idleSeconds = 0
  let stroke = null
  let autoPetSeconds = 0

  function touchedBone(event) {
    const { left, top, width, height } = canvas.getBoundingClientRect()
    pointer.set(((event.clientX - left) / width) * 2 - 1, 1 - ((event.clientY - top) / height) * 2)
    raycaster.setFromCamera(pointer, camera)
    return raycaster.intersectObjects(boxes, false)[0]?.object.parent
  }

  function addJoy(amount) {
    joy = Math.min(joy + amount, 1)
    idleSeconds = 0
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || !touchedBone(event)) return
    // Keep the camera controls from also acting on this drag.
    event.stopImmediatePropagation()
    canvas.setPointerCapture(event.pointerId)
    stroke = { id: event.pointerId, x: event.clientX, y: event.clientY }
    canvas.style.cursor = 'grabbing'
  }, { capture: true })

  canvas.addEventListener('pointermove', (event) => {
    if (!stroke) {
      if (event.pointerType === 'mouse' && !event.buttons) canvas.style.cursor = touchedBone(event) ? 'grab' : ''
      return
    }
    if (event.pointerId !== stroke.id) return
    const bone = touchedBone(event)
    const distance = Math.hypot(event.clientX - stroke.x, event.clientY - stroke.y)
    stroke.x = event.clientX
    stroke.y = event.clientY
    if (!bone) return
    const widths = distance / canvas.clientWidth
    addJoy((widths / STROKE_WIDTHS_TO_FULL_JOY) * (REAR_BONES.test(bone.name) ? REAR_BONUS : 1))
  })

  const endStroke = (event) => {
    if (event.pointerId !== stroke?.id) return
    stroke = null
    canvas.style.cursor = ''
  }
  canvas.addEventListener('pointerup', endStroke)
  canvas.addEventListener('pointercancel', endStroke)

  return {
    addJoy,
    // For the button, so he can be petted without a pointer.
    petFor(seconds) {
      autoPetSeconds = seconds
    },
    update(delta) {
      if (autoPetSeconds > 0) {
        autoPetSeconds -= delta
        addJoy(delta / 2)
      } else {
        idleSeconds += delta
        if (idleSeconds > AFTERGLOW_SECONDS) joy = Math.max(joy - delta / JOY_FADE_SECONDS, 0)
      }
      return joy
    },
  }
}
