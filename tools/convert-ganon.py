"""Convert the Meshy FBX export of Ganon into a lightweight GLB.

Usage: python tools/convert-ganon.py <source.fbx> <output.glb>
Needs Blender's Python module (pip install bpy). Follow with
`npm run optimize-model -- <output.glb> public/models/ganon.glb`.
"""

import sys

import bpy

TARGET_TRIANGLES = 60_000

# Meshy's clip names are a mix of English and pinyin.
CLIP_NAMES = {
    "dog_idle": "Idle",
    "dog_idle1": "Sniff and stretch",
    "dog_walk": "Walk",
    "cat_walk": "Prowl",
    "dog_run": "Run",
    "dog_chigouliang": "Eat",
    "dog_beifumo": "Sit for pets",
    "dog_dog_petting": "Enjoy pets",
    "dog_dog_over": "Pets are over",
    "dog_dog_squat": "Stand and look",
    "dog_yaoweiba": "Wiggle",
}

source, output = sys.argv[-2:]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=source)

mesh = next(o for o in bpy.data.objects if o.type == "MESH")
armature = next(o for o in bpy.data.objects if o.type == "ARMATURE")
mesh.name = "Ganon"

mesh.data.calc_loop_triangles()
decimate = mesh.modifiers.new("Decimate", "DECIMATE")
decimate.ratio = min(1, TARGET_TRIANGLES / len(mesh.data.loop_triangles))
bpy.context.view_layer.objects.active = mesh
bpy.ops.object.modifier_move_to_index(modifier="Decimate", index=0)
bpy.ops.object.modifier_apply(modifier="Decimate")

# Fur is never metallic, so the generated metallic map only costs download size.
for material in mesh.data.materials:
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    metallic = shader.inputs["Metallic"]
    for link in list(metallic.links):
        material.node_tree.links.remove(link)
    metallic.default_value = 0

for action in bpy.data.actions:
    original = action.name.split("|")[-1]
    action.name = CLIP_NAMES.get(original, original)

mesh.data.calc_loop_triangles()
print(f"{len(mesh.data.loop_triangles)} triangles, {len(bpy.data.actions)} clips")

bpy.ops.export_scene.gltf(
    filepath=output,
    export_format="GLB",
    export_animation_mode="ACTIONS",
    export_anim_slide_to_zero=True,
)
