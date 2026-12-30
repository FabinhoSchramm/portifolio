"""Exporta o carro de hero.blend para a web: malhas reduzidas, unidas por material, com oclusão por vértice.

    blender -b hero.blend --factory-startup -P tools/carro.py -- <pasta de saída>

Gera car_raw.glb e ao.png. Antes de ir para o site, a sombra vira máscara: invertida, sem ruído, com a borda em zero.

    ffmpeg -y -i ao.png -vf "format=gray,scale=256:256:flags=area,negate,gblur=1.6,
      geq=lum=max(0\\,lum(X\\,Y)-12)*1.05*min(1\\,min(min(X\\,255-X)\\,min(Y\\,255-Y))/26)" -frames:v 1 assets/ao.png
"""
import os
import sys

import bpy
from mathutils import Matrix

CHASSI = "CHASSIS"
MATERIAL_PADRAO = "dash"
MATERIAIS = {
    "amber", "brakelights", "bronze", "cloth", "dash", "decal", "headlights", "helmet", "housing", "iron", "lens",
    "paint", "redglass", "reflector", "rubber", "sideglass", "steel", "strap", "suit", "tailinner", "taillights",
    "tip", "trim", "visor", "windscreen",
}
VIDROS = {"windscreen", "sideglass"}
# fração dos triângulos que fica, pelo começo do nome do objeto
REDUCAO = {
    "tyre": 0.07, "BasePlateNumberLight1": 0.16, "rim": 0.8, "Ln7": 0.5, "Meshpart13": 0.3, "Meshpart27": 0.4,
    "Meshpart28": 0.4, "Meshpart10": 0.5, "number": 0.4, "bowl": 0.35, "helmet": 0.5, "visor": 0.5,
}
# cintos do piloto antigo (o atual vem de assets/piloto.glb) e peças que ficam soltas da lataria
DESCARTADOS = ("belt", "bonnet_pin", "tow_f")
# deixam a luz passar ou ficam colados na pintura: manchariam a oclusão das outras peças
SEM_SOMBRA = ("__glass", "__lens", "__redglass", "__amber", "__decal")
ATRIBUTOS = {"sharp_edge", "sharp_face", "custom_normal", "material_index"}
TAMANHO_DA_SOMBRA = (3.6, 6.4, 1)


def ancestrais(objeto):
    while objeto:
        yield objeto
        objeto = objeto.parent


def roda_de(objeto):
    """W_xx gira com a roda; F_xx só acompanha o esterço."""
    for o in ancestrais(objeto):
        if o.name[:2] in ("W_", "F_") and len(o.name) == 4:
            return o.name
    return CHASSI


def aproveitavel(objeto):
    if objeto.type not in ("MESH", "CURVE") or objeto.hide_render or objeto.name.startswith(DESCARTADOS):
        return False
    return all(o.name != "crew" for o in ancestrais(objeto))


def selecionar(objetos):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objetos:
        o.select_set(True)
        bpy.context.view_layer.objects.active = o


def copiar_malha(objeto, depsgraph):
    malha = bpy.data.meshes.new_from_object(objeto.evaluated_get(depsgraph), depsgraph=depsgraph)
    malha.transform(objeto.matrix_world)
    if objeto.matrix_world.determinant() < 0:
        malha.flip_normals()
    if not malha.polygons:
        return None
    if objeto.name == "Meshpart13":  # a ponta do eixo passa do cubo e aparece na roda traseira direita
        for v in malha.vertices:
            v.co.x = max(-0.78, min(0.78, v.co.x))
    for i, material in enumerate(malha.materials):
        if not material or material.name not in MATERIAIS:
            malha.materials[i] = bpy.data.materials[MATERIAL_PADRAO]

    copia = bpy.data.objects.new("tmp_" + objeto.name, malha)
    bpy.context.scene.collection.objects.link(copia)
    fracao = next((f for nome, f in REDUCAO.items() if objeto.name.startswith(nome)), 1)
    if fracao < 1:
        copia.modifiers.new("reducao", "DECIMATE").ratio = fracao
    return copia


def agrupar():
    """Cópias das malhas por (roda ou chassi, material)."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    grupos = {}
    for objeto in [o for o in bpy.data.objects if aproveitavel(o)]:
        copia = copiar_malha(objeto, depsgraph)
        if not copia:
            continue
        nomes = {m.name for m in copia.data.materials}
        material = "glass" if nomes & VIDROS else next(iter(nomes), MATERIAL_PADRAO)
        grupos.setdefault((roda_de(objeto), material), []).append(copia)
    return grupos


def unir(objetos):
    selecionar(objetos)
    for o in objetos:
        bpy.context.view_layer.objects.active = o
        for modificador in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=modificador.name)
    if len(objetos) > 1:
        bpy.ops.object.join()
    return bpy.context.view_layer.objects.active


def limpar_atributos(malha):
    for uv in list(malha.uv_layers):
        malha.uv_layers.remove(uv)
    sobras = [a.name for a in malha.attributes if not a.is_internal and not a.is_required and a.name not in ATRIBUTOS]
    for nome in sobras:
        malha.attributes.remove(malha.attributes[nome])


def montar_pecas():
    grupos = agrupar()
    eixos = {roda: bpy.data.objects[roda].matrix_world.translation.copy() for roda, _ in grupos if roda != CHASSI}
    originais = [o for o in bpy.data.objects if not o.name.startswith("tmp_")]
    bpy.context.view_layer.update()

    pecas = []
    for (roda, material), objetos in grupos.items():
        peca = unir(objetos)
        limpar_atributos(peca.data)
        if roda != CHASSI:
            peca.data.transform(Matrix.Translation(-eixos[roda]))
            peca.location = eixos[roda]
        peca.name = f"{roda}__{material}"
        pecas.append(peca)
    for o in originais:
        bpy.data.objects.remove(o, do_unlink=True)
    return pecas


def contar_triangulos(pecas):
    total = 0
    for peca in pecas:
        peca.data.calc_loop_triangles()
        quantidade = len(peca.data.loop_triangles)
        total += quantidade
        print(peca.name, quantidade)
    print("TOTAL", total)


def preparar_cycles(amostras, distancia):
    cena = bpy.context.scene
    cena.render.engine = "CYCLES"
    cena.cycles.device = "CPU"
    cena.cycles.samples = amostras
    if not cena.world:
        cena.world = bpy.data.worlds.new("mundo")
    cena.world.light_settings.distance = distancia
    return cena


def criar_oclusao(peca):
    camada = peca.data.color_attributes.new("oclusao", "BYTE_COLOR", "POINT")
    peca.data.attributes.active_color = camada
    return camada


def assar_oclusao(pecas):
    """Escurece vãos, caixas de roda e interior."""
    cena = preparar_cycles(amostras=64, distancia=0.7)
    cena.render.bake.target = "VERTEX_COLORS"
    bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0))
    piso = bpy.context.object

    solidas = [p for p in pecas if not p.name.endswith(SEM_SOMBRA)]
    giram = [p for p in solidas if p.name.startswith("W_")]
    fixas = [p for p in solidas if p not in giram]
    # a roda gira, então é assada sozinha, sem a sombra do carro
    for alvo, visiveis in ((fixas, [*solidas, piso]), (giram, giram)):
        for o in [*pecas, piso]:
            o.hide_render = o not in visiveis
        for peca in alvo:
            criar_oclusao(peca)
        selecionar(alvo)
        bpy.ops.object.bake(type="AO")

    for peca in pecas:
        peca.hide_render = False
        if peca.name.endswith("__decal"):
            camada = criar_oclusao(peca)
            camada.data.foreach_set("color", [1.0] * (4 * len(camada.data)))
    bpy.data.objects.remove(piso, do_unlink=True)


def exportar(pecas, arquivo):
    selecionar(pecas)
    bpy.ops.export_scene.gltf(
        filepath=arquivo,
        use_selection=True,
        export_apply=True,
        export_materials="PLACEHOLDER",
        export_animations=False,
        export_texcoords=False,
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
    )


def assar_sombra_no_chao(arquivo):
    cena = preparar_cycles(amostras=256, distancia=1.1)
    cena.render.bake.target = "IMAGE_TEXTURES"
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0))
    chao = bpy.context.object
    chao.scale = TAMANHO_DA_SOMBRA

    imagem = bpy.data.images.new("ao", 512, 512)
    material = bpy.data.materials.new("chao")
    material.use_nodes = True
    textura = material.node_tree.nodes.new("ShaderNodeTexImage")
    textura.image = imagem
    material.node_tree.nodes.active = textura
    chao.data.materials.append(material)

    selecionar([chao])
    bpy.ops.object.bake(type="AO")
    imagem.filepath_raw = arquivo
    imagem.file_format = "PNG"
    imagem.save()


def main():
    saida = sys.argv[sys.argv.index("--") + 1]
    os.makedirs(saida, exist_ok=True)
    pecas = montar_pecas()
    contar_triangulos(pecas)
    assar_oclusao(pecas)
    exportar(pecas, os.path.join(saida, "car_raw.glb"))
    assar_sombra_no_chao(os.path.join(saida, "ao.png"))


main()
