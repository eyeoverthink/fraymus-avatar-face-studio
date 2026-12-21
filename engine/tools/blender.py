"""Build an editable performance on the approved Pi stage. Run on a fresh background copy."""
import bpy, math, sys, json
from mathutils import Vector
from pathlib import Path
from math import ceil
root = Path(__file__).resolve().parents[1]
scene = bpy.context.scene
scene.render.fps = 30
scene.render.fps_base = 1
scene.frame_start = 1
scene.frame_set(1)
plate = next(o for o in scene.objects if o.name.startswith('PI   |   Portrait'))
plate.hide_render = plate.hide_viewport = True
plate.hide_set(True)
bpy.ops.object.select_all(action='DESELECT')
before = set(scene.objects)
path = Path(sys.argv[sys.argv.index('--')+1]).resolve() if '--' in sys.argv else root/'examples'/'Mira.glb'
bpy.ops.import_scene.gltf(filepath=str(path), import_pack_images=True)
actor = set(scene.objects) - before
character = bpy.data.collections.new('00   |   '+path.stem+' • performance')
scene.collection.children.link(character)
origin = bpy.data.objects.new('Character • stage position',None)
character.objects.link(origin)
full = any(obj.name.startswith('Outfit') for obj in actor)
origin.location = (0,1.45,.299 if full else 1.60)
origin.scale = (.91,)*3
for o in actor:
    if not o.parent:
        o.parent = origin
    for c in list(o.users_collection):
        c.objects.unlink(o)
    character.objects.link(o)
shapes = [o for o in actor if o.type=='MESH' and o.data.shape_keys]
actions = list(bpy.data.actions)
if not shapes or not actions:
    raise RuntimeError('This importer expects a Fraymus GLB with shape keys and animation')
scene.frame_end = max(1,ceil(max(a.frame_range[1] for a in actions))-1)
scene.frame_start = 0
cam = bpy.data.cameras.new('Performance • 45 mm')
camera = bpy.data.objects.new('00   |   Performance',cam)
scene.collection.objects.link(camera)
camera.location = (0,-3.64,1.64)
camera.rotation_euler = (Vector((0,1.45,1.49))-camera.location).to_track_quat('-Z','Y').to_euler()
cam.lens = 35
cam.clip_start = .03
scene.camera = camera
scene.frame_set(round(scene.frame_end*.397))
scene.render.resolution_x=1600
scene.render.resolution_y=1000
scene.render.resolution_percentage=100
scene.render.filepath='//Performance.png'
scene.cycles.samples=36
scene.cycles.use_denoising=True
bpy.ops.object.select_all(action='DESELECT')
head = next(o for o in shapes if o.name.startswith(('Face','Portrait_top')))
head.select_set(True)
bpy.context.view_layer.objects.active = head
text=bpy.data.texts.new('00   |   Play this take')
text.write("""FRAYMUS  /  CHARACTER STUDIO

Space plays the imported take. F12 renders the current frame.
Numpad 0 enters the active camera. Select a mesh under 00 to edit its
shape key curves. Head, Spine, Shoulder, Hip and Knee are animated objects.
Use the stage position empty to move the performance as one unit.
The original PI portrait plane is hidden. Its images remain packed.
Export another animated GLB in the web app to change the performance.
""")
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.region_3d.view_perspective='CAMERA'
            space.region_3d.view_camera_zoom=10
            space.overlay.show_overlays=False
        if area.type=='TEXT_EDITOR':
            area.spaces.active.text=text
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
dest = root/('Fraymus Character Studio.blend' if '--' not in sys.argv else path.stem+' - Performance.blend')
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True,relative_remap=False)
print('Saved',dest,'actor parts',len(actor),'meshes with shape keys',len(shapes),'frames',scene.frame_end+1,flush=True)

