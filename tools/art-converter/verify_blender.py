import bpy, math, json, sys
from mathutils import Vector
from pathlib import Path
p=Path(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(p/'asset.glb'))
meshes=[x for x in bpy.context.scene.objects if x.type=='MESH']
assert meshes
nfaces=sum(len(x.data.polygons) for x in meshes)
assert nfaces>1000 and all(x.data.uv_layers for x in meshes)
# Independent importer renders baked albedo unlit to permit direct color comparison.
for obj in meshes:
    for mat in obj.data.materials:
        assert mat.use_nodes
        nd=mat.node_tree.nodes;lk=mat.node_tree.links
        tex=next(x for x in nd if x.type=='TEX_IMAGE')
        out=next(x for x in nd if x.type=='OUTPUT_MATERIAL')
        em=nd.new('ShaderNodeEmission');lk.new(tex.outputs['Color'],em.inputs['Color']);lk.new(em.outputs[0],out.inputs['Surface'])
scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=1;scene.cycles.use_denoising=False
scene.render.resolution_x=384;scene.render.resolution_y=384;scene.render.resolution_percentage=100
scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA'
scene.view_settings.view_transform='Standard';scene.view_settings.look='None';scene.view_settings.exposure=0;scene.view_settings.gamma=1
cd=bpy.data.cameras.new('Inspect');c=bpy.data.objects.new('Inspect',cd);scene.collection.objects.link(c);scene.camera=c;cd.type='ORTHO';cd.ortho_scale=1.8
for az,el,name in [(0,0,'front'),(22.5,15,'holdout'),(202.5,-15,'holdout-back')]:
    a,e=math.radians(az),math.radians(el)
    c.location=Vector((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))*4
    c.rotation_euler=(-c.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=str(p/(name+'.png'));bpy.ops.render.render(write_still=True)
(p/'blender-report.json').write_text(json.dumps({'imported_meshes':len(meshes),'triangles':nfaces,'uv_present':True,'renders':['front.png','holdout.png','holdout-back.png'],'skin':False,'format':'glTF 2.0'},indent=2))
print('PASS: independent Blender import and actual render',nfaces)
