"""Exporta o carro do hero.blend para a web: malhas reduzidas, unidas por material, mais a sombra de contato.
blender -b hero.blend --factory-startup -P tools/export_car.py -- <pasta de saida>"""
import bpy, sys, os
from mathutils import Matrix

out = sys.argv[sys.argv.index("--") + 1]
os.makedirs(out, exist_ok=True)
dg = bpy.context.evaluated_depsgraph_get()
RATIO = {"tyre": .07, "body": 1, "BasePlateNumberLight1": .16, "rim": .8, "Ln7": .5, "Meshpart13": .3, "Meshpart27": .4,
         "Meshpart28": .4, "Meshpart10": .5, "number": .4, "bowl": .35, "helmet": .5, "visor": .5}
KNOWN = {"paint", "trim", "rubber", "bronze", "steel", "iron", "windscreen", "sideglass", "lens", "redglass", "amber", "reflector",
         "headlights", "taillights", "brakelights", "housing", "tailinner", "decal", "strap", "suit", "helmet", "visor", "cloth", "dash", "tip"}

def corner(o):
    while o:
        if o.name[:2] in ("W_", "F_") and len(o.name) == 4: return o.name
        o = o.parent

def boneco(o):
    """fora: o piloto antigo e os cintos (o novo vem de assets/piloto.glb) e as peças que ficam soltas da lataria"""
    if o.name.startswith(("belt", "bonnet_pin", "tow_f")): return True
    while o:
        if o.name == "crew": return True
        o = o.parent

groups = {}
for o in [o for o in bpy.data.objects if o.type in ("MESH", "CURVE") and not o.hide_render and not boneco(o)]:
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
    me.transform(o.matrix_world)
    if o.matrix_world.determinant() < 0: me.flip_normals()
    if not me.polygons: continue
    if o.name == "Meshpart13":  # a ponta do eixo passa do cubo e aparece na roda traseira direita
        for v in me.vertices: v.co.x = max(-.78, min(.78, v.co.x))
    n = bpy.data.objects.new("tmp_" + o.name, me)
    bpy.context.scene.collection.objects.link(n)
    r = next((v for k, v in RATIO.items() if o.name.startswith(k)), 1)
    if r < 1:
        n.modifiers.new("d", "DECIMATE").ratio = r
    for i, m in enumerate(me.materials):
        if not m or m.name not in KNOWN: me.materials[i] = bpy.data.materials["dash"]
    mats = {m.name for m in me.materials}
    key = corner(o) or "CHASSIS"
    groups.setdefault((key, "glass" if mats & {"windscreen", "sideglass"} else next(iter(mats), "dash")), []).append(n)

pivots = {k: bpy.data.objects[k].matrix_world.translation.copy() for k in {g[0] for g in groups} if k != "CHASSIS"}
old = [o for o in bpy.data.objects if not o.name.startswith("tmp_")]
bpy.context.view_layer.update()
final = []
for (key, mat), objs in groups.items():
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True); bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    for l in list(o.data.uv_layers): o.data.uv_layers.remove(l)
    for a in [a.name for a in o.data.attributes if not a.is_internal and not a.is_required and a.name not in ("sharp_edge", "sharp_face", "custom_normal", "material_index")]:
        o.data.attributes.remove(o.data.attributes[a])
    if key != "CHASSIS":
        p = pivots[key]; o.data.transform(Matrix.Translation(-p)); o.location = p
    o.name = f"{key}__{mat}"; final.append(o)
for o in old: bpy.data.objects.remove(o, do_unlink=True)
tris = 0
for o in final:
    o.data.calc_loop_triangles(); tris += len(o.data.loop_triangles); print("PART", o.name, len(o.data.loop_triangles), [round(v, 2) for v in o.location])
print("TOTAL", tris)

# oclusão por vértice: escurece vãos, caixas de roda e interior. A roda é assada sozinha porque gira.
s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.samples = 64; s.cycles.device = "CPU"
if not s.world: s.world = bpy.data.worlds.new("w")
s.world.light_settings.distance = .7
s.render.bake.target = "VERTEX_COLORS"
bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0)); piso = bpy.context.object
# o adesivo fica colado na porta: se entrasse na conta, mancharia a pintura atrás dele
claro = lambda o: o.name.endswith(("__glass", "__lens", "__redglass", "__amber", "__decal"))
for roda in (False, True):
    alvo = [o for o in final if (o.name[:2] == "W_") == roda and not claro(o)]
    for o in final + [piso]: o.hide_render = o not in alvo if roda else claro(o)
    if not roda:
        for o in final: o.hide_render = claro(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in alvo:
        o.data.attributes.active_color = o.data.color_attributes.new("oclusao", "BYTE_COLOR", "POINT")
        o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type="AO")
for o in final:
    o.hide_render = False
    if o.name.endswith("__decal"):
        a = o.data.color_attributes.new("oclusao", "BYTE_COLOR", "POINT"); o.data.attributes.active_color = a
        a.data.foreach_set("color", [1.0] * (4 * len(a.data)))
s.render.bake.target = "IMAGE_TEXTURES"
bpy.data.objects.remove(piso, do_unlink=True)
bpy.ops.object.select_all(action="DESELECT")
for o in final: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(out, "car_raw.glb"), use_selection=True, export_apply=True, export_materials="PLACEHOLDER",
                          export_animations=False, export_texcoords=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False)

# sombra de contato: oclusao ambiente do chao sob o carro
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0)); g = bpy.context.object; g.scale = (3.6, 6.4, 1)
im = bpy.data.images.new("ao", 512, 512); m = bpy.data.materials.new("g"); m.use_nodes = True
t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = im; m.node_tree.nodes.active = t; g.data.materials.append(m)
s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.samples = 256; s.cycles.device = "CPU"
if s.world: s.world.light_settings.distance = 1.1
bpy.ops.object.select_all(action="DESELECT"); g.select_set(True); bpy.context.view_layer.objects.active = g
bpy.ops.object.bake(type="AO"); im.filepath_raw = os.path.join(out, "ao.png"); im.file_format = "PNG"; im.save()

# Antes de usar no site a sombra vira máscara (invertida, sem ruído, com a borda em zero):
# ffmpeg -y -i ao.png -vf "format=gray,scale=256:256:flags=area,negate,gblur=1.6,geq=lum=max(0\,lum(X\,Y)-12)*1.05*min(1\,min(min(X\,255-X)\,min(Y\,255-Y))/26)" -frames:v 1 assets/ao.png
