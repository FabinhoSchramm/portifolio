// O carro e as cenas de cada projeto. Fundo transparente: a cor da página é o próprio estúdio.
// Unidades em metros, frente do carro em -z, chão em y = 0.
import { fala } from "./idioma.js";
import * as T from "three";
import { GLTFLoader } from "../vendor/three/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../vendor/three/libs/meshopt_decoder.module.js";

const limita = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (x) => x * x * (3 - 2 * x);
const faixa = (x, a, b) => suave(limita((x - a) / (b - a)));
const mix = T.MathUtils.lerp;

// az 0 olha a frente do carro, 180 a traseira. sx e sy deslocam o enquadramento (fração da tela).
// "cel" troca valores em telas em pé, onde o texto fica embaixo.
const CENAS = {
  inicio:     { cor: "#c8141d", az: -36, el: 7, dist: 9.2, fov: 28, alvo: [0, 0.55, 0], sx: 0.13, sy: 0.2, luz: 1, amb: 1, refl: 0.3, cel: { dist: 9.6, sx: 0, sy: 0.02 } },
  custodia:   { cor: "#10233f", az: 42, el: 17, dist: 14.6, fov: 28, alvo: [0, 0.4, 0], sx: 0.195, sy: 0.04, luz: 0.9, amb: 0.9, refl: 0.34, cerco: 1, cel: { dist: 12.8, sx: 0, sy: -0.255 } },
  sigma:      { cor: "#dfe3e8", escura: 1, az: -34, el: 27, dist: 21, fov: 30, alvo: [1.5, 0, 2], sx: 0.2, sy: 0, luz: 1, amb: 1.15, frota: 1, cel: { dist: 22, sx: 0, sy: -0.2 } },
  sinapsi:    { cor: "#1b7553", az: -32, el: 31, dist: 15.5, fov: 30, alvo: [0, 0.2, 0], sx: 0.19, sy: 0.02, luz: 1, amb: 1, agenda: 1, refl: 0, cel: { dist: 15.6, sx: 0, sy: -0.262 } },
  telemetria: { cor: "#07343b", az: 52, el: 13, dist: 9, fov: 28, alvo: [0, 0.6, 0], sx: -0.19, sy: 0.06, luz: 0.5, amb: 0.7, farol: 0.6, refl: 0.42, raio: 1, pista: 1, cruzeiro: 17, cel: { dist: 9.4, sx: 0, sy: -0.2 } },
  odometro:   { cor: "#ffc414", escura: 1, az: -78, el: 4, dist: 8.6, fov: 28, alvo: [0, 0.62, 0], sx: 0.21, sy: 0.12, luz: 1, amb: 1, refl: 0.2, pista: 1, cruzeiro: 17, numero: 1, cel: { dist: 10, sx: 0, sy: -0.2 } },
  automacao:  { cor: "#0c0d10", az: 24, el: 5, dist: 9, fov: 28, alvo: [0, 0.6, 0], sx: -0.2, sy: 0.06, luz: 0, amb: 0.34, farol: 1, apagao: 1, refl: 0.6, cel: { dist: 9.4, sx: 0, sy: -0.2 } },
  geocode:    { cor: "#1c45d6", az: 212, el: 44, dist: 25, fov: 30, alvo: [0, 0, 0], sx: 0.17, sy: 0, luz: 1, amb: 0.95, mapa: 1, cel: { dist: 25, sx: 0, sy: -0.2 } },
  contato:    { cor: "#1b1d22", az: -26, el: 6, dist: 8.8, fov: 28, alvo: [0, 0.6, 0], sx: 0.2, sy: 0.06, luz: 0.62, amb: 0.72, farol: 1, refl: 0.5, freio: 1, cel: { dist: 9.4, sx: 0, sy: -0.2 } },
};
const NUM = ["az", "el", "dist", "fov", "sx", "sy", "luz", "amb", "farol", "freio", "raio", "frota", "pista", "mapa", "apagao", "numero", "cruzeiro", "cerco", "agenda", "refl"];

const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

// Aplica as transformações nos vértices: todas as peças passam a falar a língua do carro.
function assar(raiz) {
  raiz.updateMatrixWorld(true);
  const pecas = [];
  raiz.traverse((o) => {
    if (!o.isMesh) return;
    const g = new T.BufferGeometry();
    for (const nome of ["position", "normal"]) {
      const a = o.geometry.attributes[nome], f = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); }
      g.setAttribute(nome, new T.BufferAttribute(f, 3));
    }
    // oclusão assada no Blender (tools/export_car.py); peça sem ela fica em 1
    const oc = o.geometry.attributes.color, n = g.attributes.position.count;
    g.setAttribute("oclusao", new T.BufferAttribute(Float32Array.from({ length: n }, (_, i) => (oc ? oc.getX(i) : 1)), 1));
    g.setIndex(o.geometry.index);
    g.applyMatrix4(o.matrixWorld);
    const dono = o.name.includes("__") ? o.name : o.parent.name;
    const [grupo, material] = dono.split("__");
    pecas.push({ g, grupo, material: material.replace(/[._]?\d+$/, "") });
  });
  return pecas;
}

// Estúdio só de caixas de luz: é ele que desenha os reflexos longos na lataria.
function estudio(renderer) {
  const s = new T.Scene();
  s.background = new T.Color(0.085, 0.088, 0.095);
  // cada caixa apaga nas bordas: o reflexo vira um degradê em vez de um recorte branco
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d"), im = x.createImageData(128, 128);
  for (let i = 0; i < 16384; i++) { const u = Math.abs((i % 128) / 63.5 - 1), v = Math.abs(((i / 128) | 0) / 63.5 - 1), k = 255 * (1 - faixa(u, 0.8, 1)) * (1 - faixa(v, 0.55, 1)) * (0.72 + 0.28 * (1 - v)); im.data.set([k, k, k, 255], i * 4); }
  x.putImageData(im, 0, 0);
  const macia = new T.CanvasTexture(c);
  const caixa = (w, h, x, y, z, f) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: macia, color: new T.Color(f, f, f * 1.04), side: T.DoubleSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
    m.position.set(x, y, z); m.lookAt(0, 0.5, 0); s.add(m);
  };
  caixa(6, 18, 0, 9, 0, 7.5); caixa(15, 3.4, -10, 4.4, -1, 7); caixa(15, 3, 10, 4, -1, 5);
  caixa(11, 2.6, 0, 3.4, -12, 5); caixa(11, 2.8, 0, 4, 12, 5); caixa(1.2, 6, -9, 3, 9, 6); caixa(1.2, 6, 9, 3, 9, 6);
  const chao = new T.Mesh(new T.CircleGeometry(30, 24), new T.MeshBasicMaterial({ color: new T.Color(0.07, 0.07, 0.07) }));
  chao.rotation.x = -Math.PI / 2; chao.position.y = -0.4; s.add(chao);
  const p = new T.PMREMGenerator(renderer), rt = p.fromScene(s, 0.004, 0.1, 100, { size: 512 });
  p.dispose();
  return rt.texture;
}

const U = { varre: { value: -9 }, lataria: { value: new T.Color("#b3070f") }, onda: { value: 0 }, mapa: { value: 0 }, livre: { value: new T.Vector4() }, dir: { value: new T.Vector2() }, farol: { value: 0 }, lanterna: { value: 0 }, piso: { value: new T.Color() }, vidro: { value: 0.8 } };

// lateral do pneu: letras em relevo, desenhadas em coroa (ângulo x raio)
const lateral = (() => {
  const c = document.createElement("canvas"); c.width = 2048; c.height = 64;
  const x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, 2048, 64);
  x.fillStyle = "#fff"; x.textBaseline = "middle"; x.textAlign = "center";
  for (const k of [0, 1]) {
    x.font = "900 40px Archivo, Arial, sans-serif"; x.fillText("RALLY  GRAVEL", 300 + k * 1024, 34);
    x.font = "700 24px Archivo, Arial, sans-serif"; x.fillText("205/65 R15  94T", 760 + k * 1024, 34);
  }
  const m = new T.CanvasTexture(c); m.wrapS = T.RepeatWrapping; m.anisotropy = 8;
  return m;
})();

// ruído e relevo calculados na placa: o modelo não tem coordenadas de textura
const RELEVO = `
  float sorte(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  vec3 sorte3(vec3 p){ return vec3(sorte(p), sorte(p + 17.3), sorte(p + 41.7)); }
  float ruido(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(sorte(i), sorte(i + vec3(1,0,0)), f.x), mix(sorte(i + vec3(0,1,0)), sorte(i + vec3(1,1,0)), f.x), f.y), mix(mix(sorte(i + vec3(0,0,1)), sorte(i + vec3(1,0,1)), f.x), mix(sorte(i + vec3(0,1,1)), sorte(i + vec3(1,1,1)), f.x), f.y), f.z); }
  vec3 relevo(vec3 n, vec3 pos, float h){ vec3 a = dFdx(pos), b = dFdy(pos), r1 = cross(b, n), r2 = cross(n, a); float d = dot(a, r1);
    return normalize(abs(d) * n - sign(d) * (dFdx(h) * r1 + dFdy(h) * r2)); }
  // distância até a parede da colmeia
  float colmeia(vec2 p){ p.x *= 1.1547; p.y += mod(floor(p.x), 2.0) * 0.5; p = abs(mod(p, 1.0) - 0.5); return abs(max(p.x * 1.5 + p.y, p.y * 2.0) - 1.0); }`;

// Pintura com a faixa do carro calculada por posição, e o corte da varredura de raio X.
function vestir(mat, { pintura = false, corte = false, cor = null, optica = 0, tipo = "" } = {}) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uVarre = U.varre; s.uniforms.uLataria = cor ?? U.lataria; s.uniforms.uFarol = U.farol; s.uniforms.uLanterna = U.lanterna; s.uniforms.uPiso = U.piso; s.uniforms.uVidro = U.vidro; if (tipo === "borracha") s.uniforms.uLateral = { value: lateral };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP; attribute float oclusao; varying float vOc;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position; vOc = oclusao;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vP; varying float vOc; uniform float uVarre, uFarol, uLanterna, uVidro; uniform vec3 uLataria, uPiso; uniform sampler2D uLateral;\n" + RELEVO)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        float oc = ${tipo === "plastico" ? "max(vOc, 0.5 * grade * parede)" : "clamp(vOc, 0.0, 1.0)"}, ocE = clamp(pow(oc, 0.8) * 1.05, 0.0, 1.0);
        reflectedLight.indirectDiffuse *= oc; reflectedLight.indirectSpecular *= ocE; reflectedLight.directDiffuse *= mix(1.0, oc, 0.5);
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= ocE;
        #endif
        // o chão colorido da página rebate na parte de baixo do carro
        vec3 nM = inverseTransformDirection(normal, viewMatrix), rM = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
        float desce = smoothstep(0.02, -0.3, rM.y), rasante = pow(1.0 - saturate(dot(normal, geometryViewDir)), 5.0);
        reflectedLight.indirectDiffuse += material.diffuseColor * uPiso * (0.5 - 0.5 * nM.y) * 0.45 * oc;
        reflectedLight.indirectSpecular += uPiso * desce * oc * (1.0 - 0.7 * material.roughness) * mix(material.specularColor, vec3(1.0), rasante * (1.0 - material.roughness)) * 0.7;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect += uPiso * desce * oc * (0.04 + 0.96 * rasante) * 0.7;
        #endif`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        ${corte ? "if (vP.z < uVarre) discard;" : ""}
        ${pintura ? `
        float k = vP.y - 0.5 - 0.115 * vP.z + 0.3 * smoothstep(1.35, 1.75, -vP.z), ax = abs(vP.x), w = fwidth(k) + 1e-4, wx = fwidth(ax) + 1e-4;
        float capo = step(0.72, vP.y);
        float escuro = max(1.0 - smoothstep(-0.04 - w, -0.04 + w, k), (1.0 - smoothstep(0.17 - wx, 0.17 + wx, ax)) * capo);
        float branco = max(smoothstep(-0.018 - w, -0.018 + w, k) * (1.0 - smoothstep(0.004 - w, 0.004 + w, k)),
          smoothstep(0.186 - wx, 0.186 + wx, ax) * (1.0 - smoothstep(0.202 - wx, 0.202 + wx, ax)) * capo);
        diffuseColor.rgb = mix(mix(uLataria, vec3(0.008, 0.0085, 0.01), escuro), vec3(0.85, 0.83, 0.78), branco);` : ""}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        float longe = length(fwidth(vP));
        ${pintura ? "roughnessFactor = mix(mix(roughnessFactor, 0.3, escuro), 0.4, branco);" : ""}
        ${tipo === "borracha" ? `
        float raio = length(vP.yz), aro = smoothstep(0.236, 0.242, raio) * (1.0 - smoothstep(0.276, 0.284, raio)) * step(0.05, abs(vP.x));
        float volta = atan(-vP.z * sign(vP.x), vP.y) / 6.2831853, dv = min(fwidth(volta), fwidth(fract(volta + 0.5)));
        float letra = textureLod(uLateral, vec2(volta, (raio - 0.24) / 0.038), log2(max(max(dv * 2048.0, fwidth(raio) / 0.038 * 64.0), 1.0))).r * aro;
        float terra = ruido(vP * 38.0) * 0.6 + ruido(vP * 140.0) * 0.4;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.058, 0.042), smoothstep(0.283, 0.3, raio) * terra * 0.7) + 0.05 * letra;
        roughnessFactor = mix(0.9, 0.58, aro) - 0.12 * letra + 0.1 * terra;` : ""}
        ${tipo === "plastico" ? `
        float grade = step(vP.z, -2.0) * step(abs(vP.x), 0.6) * step(vP.y, 0.7) * step(0.24, vP.y), cel = colmeia(vP.xy * 46.0), parede = 1.0 - smoothstep(0.16, 0.16 + max(fwidth(vP.x) * 70.0, 0.08), cel);
        parede = mix(parede, 0.3, smoothstep(0.003, 0.012, longe));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.001), vec3(0.16), parede), grade); roughnessFactor = mix(roughnessFactor, mix(1.0, 0.35, parede), grade);` : ""}
        ${tipo === "lanterna" ? `
        vec2 uL = vec2(abs(vP.x) - 0.7 * vP.z, vP.y) * 150.0, cL = abs(fract(uL) - 0.5) * 2.0;
        float nitido = 1.0 - smoothstep(0.0009, 0.0032, longe), prisma = mix(0.5, (1.0 - cL.x * cL.x) * (1.0 - cL.y * cL.y) * 1.6, nitido);` : ""}
        ${tipo === "tecido" ? "roughnessFactor = 0.95; diffuseColor.rgb *= 0.75 + 0.5 * ruido(vP * 260.0);" : ""}`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>
        ${pintura ? "metalnessFactor *= 1.0 - max(escuro, branco);" : ""}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        ${pintura ? `
        // flocos metálicos: cada grão inclina a base um pouco; de longe viram só brilho
        vec3 floco = sorte3(floor(vP * 1400.0)) - 0.5;
        normal = normalize(normal + (viewMatrix * vec4(floco, 0.0)).xyz * 0.34 * (1.0 - smoothstep(0.0006, 0.003, longe)) * (1.0 - max(escuro, branco)));` : ""}
        ${tipo === "borracha" ? "normal = relevo(normal, -vViewPosition, (letra * 0.0012 + aro * 0.0004 * sin((raio - 0.24) * 900.0) + terra * 0.0006) * (1.0 - smoothstep(0.002, 0.006, longe)));" : ""}
        ${tipo === "plastico" ? "normal = relevo(normal, -vViewPosition, (parede * grade * 0.004 + ruido(vP * 900.0) * 0.00025 * (1.0 - grade)) * (1.0 - smoothstep(0.0012, 0.004, longe)));" : ""}
        ${tipo === "lanterna" ? "vec3 nLiso = normal; normal = relevo(normal, -vViewPosition, prisma * 0.0004 * nitido);" : ""}
        ${tipo === "metal" ? "normal = relevo(normal, -vViewPosition, ruido(vP * 700.0) * 0.00012 * (1.0 - smoothstep(0.001, 0.004, longe)));" : ""}`)
      .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>
        ${pintura ? "material.clearcoat *= 1.0 - 0.4 * escuro; material.specularColor *= 1.0 - 0.6 * escuro;" : ""}`)
      .replace("#include <opaque_fragment>", `
        ${tipo === "lanterna" ? "outgoingLight += totalSpecular * (1.0 / diffuseColor.a - 1.0);" : ""}
        ${tipo === "vidro" ? `
        // vidro: o reflexo não perde força com a transparência, e fecha visto de raspão
        float raspa = pow(1.0 - saturate(abs(dot(normal, normalize(vViewPosition)))), 4.0), aV = mix(diffuseColor.a, 0.93, raspa);
        outgoingLight = outgoingLight - totalSpecular + totalSpecular * uVidro / aV; diffuseColor.a = aV;` : ""}
        #include <opaque_fragment>`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        ${corte ? "totalEmissiveRadiance += vec3(0.35, 1.0, 0.95) * 5.0 * (1.0 - smoothstep(0.0, 0.022, vP.z - uVarre)) * step(-3.0, uVarre);" : ""}
        ${optica ? `
        // refletor, carcaça e lente recebem a luz da lâmpada que está dentro deles
        vec3 lampF = vec3(abs(vP.x), vP.yz) - vec3(0.51, 0.617, -1.948), lampA = vec3(abs(vP.x), vP.yz) - vec3(0.52, 0.772, 1.959), lampB = vec3(abs(vP.x), vP.yz) - vec3(0.63, 0.755, 1.919);
        totalEmissiveRadiance += vec3(1.0, 0.92, 0.78) * uFarol * ${(5 * optica).toFixed(2)} * pow(0.0016 / (dot(lampF, lampF) + 0.0016), 1.35) * step(vP.z, -1.5);
        totalEmissiveRadiance += vec3(1.0, 0.06, 0.03) * uLanterna * ${(2.4 * optica).toFixed(2)} * (0.0012 / (dot(lampA, lampA) + 0.0012) + 0.0012 / (dot(lampB, lampB) + 0.0012)) * smoothstep(0.712, 0.722, vP.y) * step(1.5, vP.z);` : ""}
        ${tipo === "lanterna" ? `
        // acrílico vermelho: cada lâmpada acende os prismas em volta dela e o resto só transmite um pouco
        vec3 olhar = normalize(vP - cameraPosition), fundo = vP + olhar * clamp((1.94 - vP.z) / min(olhar.z, -0.15), 0.0, 0.2); // segue a linha de visão até o plano das lâmpadas
        vec2 dA = vec2(abs(fundo.x), fundo.y) - vec2(0.52, 0.772), dB = vec2(abs(fundo.x), fundo.y) - vec2(0.63, 0.755);
        float gA = 0.0007 / (dot(dA, dA) + 0.0007), gB = 0.0007 / (dot(dB, dB) + 0.0007), g = pow(gA, 1.25) + pow(gB, 1.25);
        float raspaL = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0);
        totalEmissiveRadiance += uLanterna * mix(0.55, 1.25, prisma) * (vec3(0.95, 0.012, 0.006) * (g * 1.5 + 0.05) + vec3(0.5, 0.09, 0.03) * g * g * 0.8) * (1.0 - 0.5 * raspaL);` : ""}`);
  };
  mat.customProgramCacheKey = () => `carro${pintura}${corte}${optica}${tipo}`;
  return mat;
}

function materiais() {
  const P = (o) => new T.MeshPhysicalMaterial(o), S = (o) => new T.MeshStandardMaterial(o);
  const opaco = (m, tipo) => vestir(m, { tipo }); // sem pintura nem corte: só recebe a oclusão
  const vidro = { transparent: true, depthWrite: false, roughness: 0.02, metalness: 0 };
  return {
    paint: vestir(P({ roughness: 0.34, metalness: 0.72, clearcoat: 1, clearcoatRoughness: 0.02 }), { pintura: true, corte: true }),
    trim: vestir(S({ color: "#111214", roughness: 0.55 }), { corte: true, tipo: "plastico" }),
    glass: vestir(P({ color: "#0a0f10", opacity: 0.5, ...vidro }), { corte: true, tipo: "vidro" }),
    decal: vestir(S({ color: "#e8e2d3", roughness: 0.4 }), { corte: true }),
    rubber: opaco(S({ color: "#17181a", roughness: 0.82 }), "borracha"),
    bronze: opaco(S({ color: "#a8742f", roughness: 0.3, metalness: 1 }), "metal"),
    steel: opaco(S({ color: "#c4c4c6", roughness: 0.3, metalness: 1 })),
    strap: opaco(S({ color: "#b3070f", roughness: 0.6 })),
    iron: opaco(S({ color: "#6d6a68", roughness: 0.5, metalness: 0.9 })),
    tip: opaco(S({ color: "#b9b9bd", roughness: 0.25, metalness: 1 })),
    reflector: vestir(S({ color: "#f0f0f2", roughness: 0.12, metalness: 1 }), { optica: 1 }),
    lens: vestir(P({ color: "#ffffff", opacity: 0.16, envMapIntensity: 1.6, ...vidro }), { optica: 0.6 }),
    redglass: vestir(P({ color: "#3a0003", opacity: 0.74, ...vidro, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 }), { tipo: "lanterna" }),
    amber: P({ color: "#ff7a0a", opacity: 0.8, ...vidro }),
    headlights: opaco(S({ color: "#fff", emissive: "#fff0d6", emissiveIntensity: 0 })),
    taillights: opaco(S({ color: "#a33", emissive: "#ff1408", emissiveIntensity: 0 })),
    brakelights: opaco(S({ color: "#a33", emissive: "#ff1408", emissiveIntensity: 0 })),
    housing: vestir(S({ color: "#1d1e20", roughness: 0.4 }), { optica: 0.25 }),
    tailinner: opaco(S({ color: "#8c7c7c", roughness: 0.35, metalness: 0.5 })),
    dash: opaco(S({ color: "#17181a", roughness: 0.62 }), "plastico"),
    cloth: opaco(S({ color: "#24252b", roughness: 0.92 }), "tecido"),
  };
}

// clarão das lâmpadas: cai com o quadrado da distância e chega a zero antes da borda
const brilho = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const x = c.getContext("2d"), im = x.createImageData(256, 256);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const r = Math.min(1, Math.hypot(i - 127.5, j - 127.5) / 127.5), k = (j * 256 + i) * 4;
    im.data[k] = im.data[k + 1] = im.data[k + 2] = 255;
    im.data[k + 3] = 255 * Math.min(1, 0.0035 / (r * r + 0.0025)) * (1 - r * r) ** 2 + Math.random() * (1 - r);
  }
  x.putImageData(im, 0, 0);
  return new T.CanvasTexture(c);
})();

function etiqueta(caixa, { classe = "", h = 60, titulo, texto = "", lado = "" }) {
  const el = document.createElement("div"), p = document.createElement("p"), b = document.createElement("b"), s = document.createElement("span");
  el.className = `et ${classe} ${lado}`; el.style.setProperty("--h", h + "px");
  b.textContent = titulo; s.textContent = texto;
  p.append(s, b); el.append(document.createElement("i"), p); caixa.append(el);
  return { el, p, b, s, h, visto: 0 };
}

async function criarMapa(cena) {
  const dados = await (await fetch("assets/mapa.json")).json();
  const E = 0.005, pos = [], teto = [], grupo = new T.Group();
  // ruas: um retângulo por trecho, levemente esticado para fechar as esquinas
  for (const [larg, ...p] of dados.ruas) for (let i = 0; i + 3 < p.length; i += 2) {
    let [x1, z1, x2, z2] = [p[i] * E, p[i + 1] * E, p[i + 2] * E, p[i + 3] * E];
    const c = Math.hypot(x2 - x1, z2 - z1) || 1, w = larg * 10 * E * 0.5, ux = (x2 - x1) / c, uz = (z2 - z1) / c;
    x1 -= ux * w * 0.7; z1 -= uz * w * 0.7; x2 += ux * w * 0.7; z2 += uz * w * 0.7;
    const nx = -uz * w, nz = ux * w;
    pos.push(x1 + nx, 0, z1 + nz, x2 + nx, 0, z2 + nz, x2 - nx, 0, z2 - nz, x1 + nx, 0, z1 + nz, x2 - nx, 0, z2 - nz, x1 - nx, 0, z1 - nz);
  }
  const onda = (m, alto) => {
    m.onBeforeCompile = (s) => {
      s.uniforms.uOnda = U.onda; s.uniforms.uMapa = U.mapa; s.uniforms.uLivre = U.livre;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uOnda; varying float vR; varying float vY; attribute float raio;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>\nvR = ${alto ? "raio" : "length(position.xz)"}; ${alto ? "transformed.y *= smoothstep(uOnda, uOnda - 5.0, vR);" : ""} vY = transformed.y;`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uOnda, uMapa; uniform vec4 uLivre; varying float vR; varying float vY;")
        .replace("#include <opaque_fragment>", `diffuseColor.a *= smoothstep(uOnda, uOnda - 2.0, vR) * uMapa * smoothstep(uLivre.x, uLivre.y, uLivre.z > 0.5 ? gl_FragCoord.y : gl_FragCoord.x) * smoothstep(uLivre.w * 0.94, uLivre.w * 0.8, gl_FragCoord.y) * smoothstep(uLivre.w * 0.06, uLivre.w * 0.16, gl_FragCoord.y) * (1.0 - smoothstep(${alto ? "17.0, 23.0" : "20.0, 30.0"}, vR));\n#include <opaque_fragment>`);
    };
    return m;
  };
  const gr = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  const ruas = new T.Mesh(gr, onda(new T.MeshBasicMaterial({ color: "#9db4ff", transparent: true, depthWrite: false, side: T.DoubleSide }), false));
  ruas.position.y = 0.004; ruas.renderOrder = -3; ruas.frustumCulled = false;

  const raios = [];
  dados.predios.forEach(([alt, ...p], n) => {
    const pts = []; let cx = 0, cz = 0;
    for (let i = 0; i < p.length; i += 2) { pts.push(new T.Vector2(p[i] * E, p[i + 1] * E)); cx += p[i] * E; cz += p[i + 1] * E; }
    if (pts.length < 3) return;
    if (pts.some((q) => Math.abs(q.x) < 1.9 && Math.abs(q.y) < 3.2)) return; // a praça é do carro
    const r = Math.hypot(cx, cz) / pts.length, h = (alt || 8 + ((n * 37) % 14)) * 0.05 * 0.62;
    const antes = teto.length;
    for (const f of T.ShapeUtils.triangulateShape(pts, [])) for (const k of f) teto.push(pts[k].x, h, pts[k].y);
    pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; teto.push(a.x, 0, a.y, b.x, 0, b.y, b.x, h, b.y, a.x, 0, a.y, b.x, h, b.y, a.x, h, a.y); });
    for (let i = antes; i < teto.length; i += 3) raios.push(r);
  });
  const gp = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(teto, 3)).setAttribute("raio", new T.Float32BufferAttribute(raios, 1));
  const predios = new T.Mesh(gp, onda(new T.MeshStandardMaterial({ color: "#2f55e0", roughness: 0.75, flatShading: true, side: T.DoubleSide, transparent: true }), true));
  predios.frustumCulled = false;
  grupo.add(ruas, predios); grupo.visible = false; cena.add(grupo);
  return grupo;
}

async function criarFrota(cena, ao, M) {
  const pecas = assar((await gltf.loadAsync("assets/frota.glb")).scene);
  const vagas = [];
  // cada coluna entra em fila, a da frente primeiro, e a pista à frente do nosso carro fica vazia: ninguém atravessa ninguém
  for (let f = -2; f <= 3; f++) for (let c = -4; c <= 4; c++) if (c || f > 0) vagas.push({ x: c * 2.75, z: f * 6.1, atraso: 0.3 + (f + 2) * 0.05 + ((c + 4) * 2 % 3) * 0.04, cor: (vagas.length * 5 + 2) % 6 });
  const cores = ["#e9eaec", "#e9eaec", "#30343a", "#8b929b", "#e9eaec", "#4b5158"].map((c) => new T.Color(c));
  const grupo = new T.Group(), partes = [];
  const liso = { paint: new T.MeshPhysicalMaterial({ roughness: 0.4, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 }), glass: new T.MeshStandardMaterial({ color: "#101518", roughness: 0.05, metalness: 0.3 }), trim: new T.MeshStandardMaterial({ color: "#111214", roughness: 0.5 }) };
  for (const p of pecas) {
    const m = new T.InstancedMesh(p.g, liso[p.material] ?? (p.material === "bronze" ? M.steel : M[p.material]) ?? M.trim, vagas.length);
    if (p.material === "paint") vagas.forEach((_, i) => m.setColorAt(i, cores[0]));
    m.userData.pintura = p.material === "paint";
    m.frustumCulled = false; partes.push(m); grupo.add(m);
  }
  const sombra = new T.InstancedMesh(ao.geometry, ao.material, vagas.length);
  sombra.frustumCulled = false; partes.push(sombra); grupo.add(sombra);
  // vagas pintadas no chão
  const risco = new T.InstancedMesh(new T.PlaneGeometry(0.09, 5).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: "#fff", transparent: true, depthWrite: false }), 60);
  let n = 0; const o = new T.Matrix4();
  for (let f = -2; f <= 3; f++) for (let c = -4; c <= 5; c++) risco.setMatrixAt(n++, o.makeTranslation((c - 0.5) * 2.75, 0.003, f * 6.1));
  risco.renderOrder = -3; risco.frustumCulled = false; grupo.add(risco);
  grupo.visible = false; cena.add(grupo);
  let usadas = vagas;
  return { grupo, tem: (x, z) => (!x && !z) || usadas.some((g) => g.x === x && g.z === z), abrir(livre) {
    usadas = vagas.filter(livre);
    for (const m of partes) {
      m.count = usadas.length;
      if (m.userData.pintura) { usadas.forEach((g, i) => m.setColorAt(i, cores[g.cor])); m.instanceColor.needsUpdate = true; }
    }
  }, mover(v) {
    usadas.forEach((g, i) => { const k = faixa(v, g.atraso, g.atraso + 0.37); k ? o.makeTranslation(g.x, 0, g.z + (1 - k) * 42) : o.makeScale(0, 0, 0); for (const m of partes) m.setMatrixAt(i, o); });
    for (const m of partes) m.instanceMatrix.needsUpdate = true;
    risco.material.opacity = v;
  } };
}

// Área isolada: cavaletes, fita e as placas numeradas usadas na coleta de vestígios.
const PLACAS = [[1.5, 2.3], [1.5, 0.75], [1.5, -0.8], [0.95, -2.6], [-0.95, -2.6]];
function criarCerco(cena) {
  const grupo = new T.Group(), X = 1.95, Z = 2.95, H = 0.92;
  const tela = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d")); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const fita = tela(512, 48, (x) => {
    x.fillStyle = "#ffd21f"; x.fillRect(0, 0, 512, 48); x.fillStyle = "#14161a";
    for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(i * 28 + 14, 0); x.lineTo(i * 28 + 28, 0); x.lineTo(i * 28 + 14, 48); x.lineTo(i * 28, 48); x.fill(); }
    x.font = "800 32px Archivo, Arial, sans-serif"; x.textBaseline = "middle"; x.fillText(fala("ÁREA ISOLADA", "DO NOT CROSS"), 180, 26);
  });
  fita.wrapS = T.RepeatWrapping;
  // fita em volta dos quatro postes, com uma leve barriga em cada lado
  const cantos = [[-X, -Z], [X, -Z], [X, Z], [-X, Z], [-X, -Z]], pos = [], uv = [], idx = [];
  let u = 0, px, pz;
  for (let l = 0; l < 4; l++) for (let i = 0; i <= 16; i++) {
    const t = i / 16, x = mix(cantos[l][0], cantos[l + 1][0], t), z = mix(cantos[l][1], cantos[l + 1][1], t), y = H - 0.07 * 4 * t * (1 - t);
    if (px !== undefined) u += Math.hypot(x - px, z - pz);
    px = x; pz = z;
    pos.push(x, y, z, x, y - 0.11, z); uv.push(-u / 1.17, 1, -u / 1.17, 0);
    const k = pos.length / 3; if (k > 2) idx.push(k - 4, k - 3, k - 2, k - 3, k - 1, k - 2);
  }
  const gf = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3)).setAttribute("uv", new T.Float32BufferAttribute(uv, 2)).setIndex(idx);
  gf.computeVertexNormals();
  // o verso usa a textura invertida para o texto não sair espelhado
  const verso = fita.clone(); verso.repeat.x = -1;
  const faixaFita = new T.Group();
  for (const [map, side] of [[verso, T.FrontSide], [fita, T.BackSide]]) faixaFita.add(new T.Mesh(gf, new T.MeshStandardMaterial({ map, side, roughness: 0.5 })));
  const postes = new T.Group(), mPoste = new T.MeshStandardMaterial({ color: "#d9dde3", roughness: 0.4 }), mBase = new T.MeshStandardMaterial({ color: "#14161a", roughness: 0.8 });
  for (const [x, z] of cantos.slice(0, 4)) {
    const p = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 0.98, 12), mPoste), b = new T.Mesh(new T.CylinderGeometry(0.15, 0.17, 0.05, 24), mBase);
    p.position.set(x, 0.49, z); b.position.set(x, 0.025, z); postes.add(p, b);
  }
  const placas = PLACAS.map(([x, z], n) => {
    const g = new T.Group(), num = tela(128, 160, (c) => { c.fillStyle = "#ffd21f"; c.fillRect(0, 0, 128, 160); c.fillStyle = "#14161a"; c.font = "900 128px Archivo, Arial, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(n + 1, 64, 88); });
    const m = new T.MeshStandardMaterial({ map: num, roughness: 0.5, side: T.DoubleSide });
    for (const l of [0, 1]) { const f = new T.Mesh(new T.PlaneGeometry(0.34, 0.42).translate(0, 0.21, 0), m), e = new T.Group(); f.rotation.x = -0.36; f.position.z = 0.15; e.rotation.y = l * Math.PI; e.add(f); g.add(e); }
    g.position.set(x, 0.005, z); g.rotation.y = Math.PI - T.MathUtils.degToRad(CENAS.custodia.az); grupo.add(g); return g;
  });
  grupo.add(faixaFita, postes); grupo.visible = false; cena.add(grupo);
  return { grupo, mover(v, p) {
    placas.forEach((g, n) => { const k = faixa(v, 0.72, 0.95) * faixa(p, 0.06 + n * 0.192, 0.13 + n * 0.192); g.visible = k > 0.01; g.scale.setScalar(Math.max(k, 0.01)); });
    for (const p of postes.children) p.scale.setScalar(Math.max(faixa(v, 0.72, 0.9), 0.001));
    gf.setDrawRange(0, Math.round((idx.length / 6) * faixa(v, 0.86, 1)) * 6);
  } };
}

// some atrás da coluna de texto (metade de baixo em tela em pé)
const longeDoTexto = (m) => {
  m.transparent = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.uLivre = U.livre;
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec4 uLivre;")
      .replace("#include <opaque_fragment>", "diffuseColor.a *= (uLivre.z > 0.5 ? smoothstep(uLivre.w * 0.655, uLivre.w * 0.74, gl_FragCoord.y) : smoothstep(mix(uLivre.x, uLivre.y, 0.35), mix(uLivre.x, uLivre.y, 0.95), gl_FragCoord.x)) * (uLivre.z > 0.5 ? smoothstep(uLivre.w * 0.94, uLivre.w * 0.88, gl_FragCoord.y) : 1.0);\n#include <opaque_fragment>");
  };
  return m;
};

// Agenda no chão: um mês de exames que vai sendo preenchido.
function criarAgenda(cena) {
  const C = 2.1, grupo = new T.Group(), tela = document.createElement("canvas"); tela.width = 1792; tela.height = 1408;
  const x = tela.getContext("2d"); x.strokeStyle = "rgba(255,255,255,.75)"; x.lineWidth = 5; x.fillStyle = "#fff"; x.textBaseline = "top";
  // agenda da semana: cada coluna é um dia, cada linha meia hora; o carro ocupa o horário de um exame
  x.font = "800 50px Archivo, Arial, sans-serif";
  fala(["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"], ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"]).forEach((d, i) => x.fillText(d, i * 256 + 26, 40));
  x.font = "700 42px Archivo, Arial, sans-serif";
  const hora = (l) => `${String(9 + (l >> 1)).padStart(2, "0")}:${l % 2 ? "30" : "00"}`;
  for (let l = 0; l < 5; l++) for (let c = 0; c < 7; c++) if (c !== 3 || l === 0 || l === 4) { x.strokeRect(c * 256 + 8, l * 256 + 128 + 8, 240, 240); x.fillText(hora(l), c * 256 + 28, l * 256 + 128 + 26); }
  x.fillStyle = "rgba(255,255,255,.24)"; x.fillRect(3 * 256 + 8, 256 + 128 + 8, 240, 752);
  x.strokeStyle = x.fillStyle = "#fff"; x.lineWidth = 12; x.strokeRect(3 * 256 + 12, 256 + 128 + 12, 232, 744);
  x.fillText(hora(1), 3 * 256 + 34, 256 + 128 + 32);
  const t = new T.CanvasTexture(tela); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  const chao = new T.Mesh(new T.PlaneGeometry(C * 7, C * 5.5).rotateX(-Math.PI / 2).rotateY(Math.PI), longeDoTexto(new T.MeshBasicMaterial({ map: t, depthWrite: false })));
  chao.position.set(0, 0.004, C * 0.25); chao.renderOrder = -3; grupo.add(chao);
  // fichas: antes do dia do carro, exames concluídos e faltas; depois dele, agendados. As cores são as da legenda na página
  const cores = { agendado: "#f4f6f5", concluido: "#ffd21f", falta: "#14161a" }, fichas = [];
  for (const c of [1, 2, 4, 5]) for (let l = 0; l < 5; l++) if ((l * 3 + c * 2) % 7 !== 1) fichas.push({ x: -(c - 3) * C, z: -(l - 2) * C - 0.24, cor: c > 3 ? cores.agendado : (l + c * 2) % 4 === 1 ? cores.falta : cores.concluido });
  const m = new T.InstancedMesh(new T.BoxGeometry(1.6, 0.1, 0.86), longeDoTexto(new T.MeshStandardMaterial({ roughness: 0.45 })), fichas.length), o = new T.Object3D();
  fichas.forEach((f, i) => m.setColorAt(i, new T.Color(f.cor))); m.castShadow = false; m.frustumCulled = false; grupo.add(m);
  // sombra de contato de cada ficha
  const s = new T.InstancedMesh(new T.PlaneGeometry(2.05, 1.3).rotateX(-Math.PI / 2), longeDoTexto(new T.MeshBasicMaterial({ color: "#000", alphaMap: brilho, depthWrite: false, opacity: 0.55 })), fichas.length);
  s.frustumCulled = false; s.renderOrder = -2; grupo.add(s);
  grupo.visible = false; cena.add(grupo);
  return { grupo, mover(v, p) {
    chao.material.opacity = faixa(v, 0.62, 1);
    fichas.forEach((f, i) => {
      const k = faixa(v, 0.75, 1) * faixa(p, 0.04 + (i / fichas.length) * 0.72, 0.14 + (i / fichas.length) * 0.72);
      o.position.set(f.x, 0.06 + (1 - k) * 1.1, f.z); o.scale.setScalar(Math.max(k, 0.0001)); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      o.position.y = 0.008; o.updateMatrix(); s.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = s.instanceMatrix.needsUpdate = true;
  } };
}

export async function criarMundo({ tela, etiquetas, nomes, calmo }) {
  const renderer = new T.WebGLRenderer({ canvas: tela, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const cena = new T.Scene(), camera = new T.PerspectiveCamera(28, 1, 0.5, 160);
  cena.environment = estudio(renderer);

  const [bruto, piloto, texAO] = await Promise.all([gltf.loadAsync("assets/car.glb"), gltf.loadAsync("assets/piloto.glb").then((g) => g.scene, (e) => { console.warn("piloto:", e); return new T.Group(); }), new T.TextureLoader().loadAsync("assets/ao.png")]);
  const M = materiais();
  const carro = new T.Group(), corpo = new T.Group(); cena.add(carro); carro.add(corpo);

  // o eixo de cada roda é o centro do próprio pneu: fora dele a roda gira tremendo
  const pecas = assar(bruto.scene), EIXO = {};
  for (const { g, grupo, material } of pecas) if (grupo[0] === "W" && material === "rubber") { g.computeBoundingBox(); EIXO[grupo.slice(2)] = g.boundingBox.getCenter(new T.Vector3()).toArray(); }
  const rodas = Object.fromEntries(Object.entries(EIXO).map(([k, p]) => {
    const manga = new T.Group(), giro = new T.Group(); manga.position.set(...p); manga.add(giro); carro.add(manga);
    return [k, { manga, giro }];
  }));
  const fantasma = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uVarre: U.varre },
    vertexShader: "varying vec3 vP, vN, vV; void main(){ vP = position; vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }",
    fragmentShader: `varying vec3 vP, vN, vV; uniform float uVarre; void main(){ if (vP.z > uVarre) discard;
      float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
      gl_FragColor = vec4(vec3(0.42, 0.95, 0.92), f * 0.62 + 0.018); }`,
  });
  for (const { g, grupo, material } of pecas) {
    const eixo = EIXO[grupo.slice(2)];
    if (eixo) g.translate(-eixo[0], -eixo[1], -eixo[2]);
    const m = new T.Mesh(g, M[material] ?? M.dash);
    const e = rodas[grupo.slice(2)];
    m.castShadow = m.receiveShadow = !m.material.transparent; m.frustumCulled = false;
    if (e) (grupo[0] === "W" ? e.giro : e.manga).add(m);
    else {
      corpo.add(m);
      if (material === "glass") m.renderOrder = 2;
      if (material === "paint" || material === "glass") { const x = new T.Mesh(g, fantasma); x.renderOrder = 4; x.frustumCulled = false; x.userData.fantasma = true; corpo.add(x); }
    }
  }
  piloto.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  corpo.add(piloto);
  const fantasmas = corpo.children.filter((o) => o.userData.fantasma);

  // chão: sombra de contato assada no Blender e sombra do sol, sem superfície visível
  const ao = new T.Mesh(new T.PlaneGeometry(3.6, 6.4).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: "#000", alphaMap: texAO, transparent: true, depthWrite: false, opacity: 0.92 }));
  ao.position.y = 0.006; ao.renderOrder = -1; cena.add(ao);
  const chao = new T.Mesh(new T.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: 0.35, depthWrite: false }));
  chao.receiveShadow = true; chao.position.y = 0.005; chao.renderOrder = -2; cena.add(chao);
  const sol = new T.DirectionalLight("#fff4e6", 2.6);
  sol.position.set(-5, 9, -3.5); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.radius = 5; sol.shadow.normalBias = 0.02; sol.shadow.bias = -0.0004;
  Object.assign(sol.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 1, far: 22 });
  cena.add(sol);

  const luzes = [];
  const halo = (x, y, z, cor, tam, tipo) => {
    const s = new T.Sprite(new T.SpriteMaterial({ map: brilho, color: cor, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, opacity: 0 }));
    s.position.set(x, y, z); s.scale.setScalar(tam); s.renderOrder = 5; corpo.add(s); luzes.push({ s, tipo });
  };
  for (const l of [-1, 1]) { halo(l * 0.51, 0.617, -1.948, "#fff1da", 1.5, "farol"); halo(l * 0.52, 0.772, 1.959, "#ff140a", 0.55, "lanterna"); halo(l * 0.63, 0.755, 1.919, "#ff140a", 0.55, "lanterna"); }
  // farol baixo no asfalto: cada lâmpada ilumina conforme o ângulo do facho e a distância até o chão
  const chaoFarol = new T.Mesh(new T.PlaneGeometry(18, 20).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { f: { value: 0 }, uDir: U.dir, uLivre: U.livre },
    vertexShader: "varying vec3 w; void main(){ w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }",
    fragmentShader: `varying vec3 w; uniform float f; uniform vec2 uDir; uniform vec4 uLivre;
      float acaso(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float grao(vec2 p){ vec2 i = floor(p), k = fract(p); k = k * k * (3.0 - 2.0 * k); return mix(mix(acaso(i), acaso(i + vec2(1, 0)), k.x), mix(acaso(i + vec2(0, 1)), acaso(i + vec2(1, 1)), k.x), k.y); }
      float farol(float x){
        vec3 v = w - vec3(x, 0.617, -1.948); float r = length(v), a = atan(v.x, max(-v.z, 0.001)), e = asin(-v.y / r);
        float foco = exp(-a * a / 0.09) * exp(-pow((e - 0.075) / 0.06, 2.0)), aberto = exp(-a * a / 0.2) * exp(-e * 1.6);
        return (foco * 26.0 + aberto * 2.6) * 0.62 / (r * r * r) * smoothstep(0.15, 2.6, -v.z);
      }
      void main(){
        float luz = (farol(-0.52) + farol(0.52)) * (0.72 + 0.36 * grao(w.xz * 34.0) + 0.2 * grao(w.xz * 3.0));
        luz *= smoothstep(9.0, 6.0, abs(w.x)) * smoothstep(-22.0, -15.0, w.z);
        luz *= uLivre.z > 0.5 ? mix(0.2, 1.0, smoothstep(uLivre.x, uLivre.y, gl_FragCoord.y)) : 1.0 - 0.7 * uDir.x * smoothstep(0.5, 0.64, gl_FragCoord.x / uDir.y);
        gl_FragColor = vec4(1.0, 0.94, 0.84, pow(1.0 - exp(-luz * f), 1.0 / 2.2) + (acaso(gl_FragCoord.xy) - 0.5) / 255.0);
      }` }));
  chaoFarol.position.set(0, 0.012, -12.1); cena.add(chaoFarol);
  // vermelho das lanternas no chão, atrás do carro
  const chaoFreio = new T.Mesh(new T.PlaneGeometry(8, 7).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { f: { value: 0 }, uLivre: U.livre }, vertexShader: chaoFarol.material.vertexShader,
    fragmentShader: `varying vec3 w; uniform float f; uniform vec4 uLivre;
      float acaso(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float lanterna(float x){ vec3 v = w - vec3(x, 0.76, 1.95); float r = length(v); return smoothstep(0.0, 1.9, v.z) * v.z / r * 0.76 / (r * r * r); }
      void main(){
        float luz = (lanterna(-0.58) + lanterna(0.58)) * smoothstep(4.0, 2.2, abs(w.x)) * smoothstep(9.0, 6.0, w.z) * f;
        luz *= uLivre.z > 0.5 ? mix(0.3, 1.0, smoothstep(uLivre.x, uLivre.y, gl_FragCoord.y)) : 1.0;
        gl_FragColor = vec4(1.0, 0.07, 0.035, pow(1.0 - exp(-luz * 0.22), 1.0 / 1.5) + (acaso(gl_FragCoord.xy) - 0.5) / 255.0);
      }` }));
  chaoFreio.position.set(0, 0.011, 5.4); cena.add(chaoFreio);

  // contraluz: fica sempre do lado oposto à câmera e recorta a silhueta
  const contra = new T.DirectionalLight("#dfe9ff", 0); cena.add(contra, contra.target);
  // luminárias que passam por cima enquanto o carro anda
  const postes = [0, 1, 2].map((i) => { const p = new T.PointLight("#ffe2b8", 0, 11, 2); cena.add(p); return { p, lado: i % 2 ? 1 : -1, z: i * 6 }; });
  let andou = 0;
  // piso polido: o carro é desenhado de novo por uma câmera espelhada e entra borrado no chão
  const espelho = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, samples: 2 }), camE = new T.PerspectiveCamera();
  camE.matrixAutoUpdate = camE.matrixWorldAutoUpdate = false;
  const inverte = new T.Matrix4().makeScale(1, -1, 1);
  const polido = new T.Mesh(new T.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: espelho.texture }, f: { value: 0 }, tam: { value: new T.Vector2() } },
    vertexShader: "varying vec3 w; void main(){ w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }",
    fragmentShader: `uniform sampler2D t; uniform float f; uniform vec2 tam; varying vec3 w;
      void main(){
        vec2 u = gl_FragCoord.xy / tam; u.y = 1.0 - u.y;
        vec4 c = vec4(0.0); float s = 0.0;
        for (int i = -3; i <= 3; i++) { float k = float(i), p = exp(-k * k * 0.16); c += textureLod(t, u + vec2(k * 0.0016, k * 0.0045), 1.6) * p; s += p; }
        c /= s;
        vec3 v = normalize(cameraPosition - w);
        float fr = mix(0.35, 1.0, pow(1.0 - v.y, 3.0)) * (1.0 - smoothstep(2.5, 6.5, length(w.xz * vec2(1.25, 0.9))));
        gl_FragColor = vec4(c.rgb / max(c.a, 0.001), c.a * f * fr);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  polido.position.y = 0.003; polido.renderOrder = -1.5; polido.frustumCulled = false; polido.visible = false; cena.add(polido);
  function refletir(forca) {
    polido.visible = forca > 0.01; polido.material.uniforms.f.value = forca;
    if (!polido.visible) return;
    camera.updateMatrixWorld();
    camE.matrixWorld.copy(inverte).multiply(camera.matrixWorld).multiply(inverte);
    camE.matrixWorldInverse.copy(camE.matrixWorld).invert();
    camE.projectionMatrix.copy(camera.projectionMatrix); camE.projectionMatrix.elements[9] *= -1;
    camE.projectionMatrixInverse.copy(camE.projectionMatrix).invert();
    const some = cena.children.filter((o) => o !== carro && o !== corpo && !o.isLight && o.visible);
    const forte = contra.intensity; contra.intensity = 0; // sem sombra própria, o contraluz acenderia o para-barro no reflexo
    for (const o of some) o.visible = false;
    renderer.setRenderTarget(espelho); renderer.clear(); renderer.render(cena, camE); renderer.setRenderTarget(null);
    contra.intensity = forte;
    for (const o of some) o.visible = true;
  }

  const RISCO = 5.2, mPista = new T.MeshBasicMaterial({ color: "#fff", transparent: true, depthWrite: false }), pista = new T.InstancedMesh(new T.PlaneGeometry(0.16, 2.6).rotateX(-Math.PI / 2), mPista, 16);
  // com o texto à direita, a faixa apaga antes de chegar nele; em tela em pé, antes da metade de baixo
  mPista.onBeforeCompile = (s) => {
    s.uniforms.uDir = U.dir; s.uniforms.uLivre = U.livre;
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec2 uDir; uniform vec4 uLivre;")
      .replace("#include <opaque_fragment>", "diffuseColor.a *= uLivre.z > 0.5 ? smoothstep(uLivre.x, uLivre.y, gl_FragCoord.y) : 1.0 - uDir.x * smoothstep(0.48, 0.57, gl_FragCoord.x / uDir.y);\n#include <opaque_fragment>");
  };
  for (let i = 0; i < 16; i++) pista.setMatrixAt(i, new T.Matrix4().makeTranslation(-1.9, 0.004, (i - 8) * RISCO));
  pista.renderOrder = -3; pista.frustumCulled = false; pista.visible = false; cena.add(pista);

  const cerco = criarCerco(cena), agenda = criarAgenda(cena);
  const ANDAMENTO = fala(["Aguardando coleta", "Coletado", "Lacrado", "Em trânsito", "Recebido", "Em custódia"], ["Awaiting collection", "Collected", "Sealed", "In transit", "Received", "In custody"]);

  // etiquetas: [cena, ponto no mundo, elemento]
  const ets = [
    { cena: "custodia", p: [0, 1.4, 0.15], e: etiqueta(etiquetas, { titulo: "", texto: fala("Situação do vestígio", "Evidence status"), h: 70 }), cel: 40, v: (c) => ANDAMENTO[limita(Math.floor((c.p - 0.08) / 0.192) + 1, 0, 5)] },
    { cena: "telemetria", p: [0, 1.4, 0.15], e: etiqueta(etiquetas, { titulo: "", texto: "GPS", h: 50 }), cel: 40, esq: true, v: () => fala("25,4297 S", "25.4297 S") },
    { cena: "telemetria", p: [-0.2, 0.72, -1.45], e: etiqueta(etiquetas, { titulo: "", texto: "RPM", h: 128 }), cel: 74, v: (c) => Math.round((900 + c.vel * 95) / 10) * 10 },
    { cena: "telemetria", p: [0.35, 0.72, -0.75], e: etiqueta(etiquetas, { titulo: "", texto: "OBD-II", h: 170 }), cel: 132, v: (c) => Math.round(c.vel * 3.6) + " km/h" },
    { cena: "telemetria", p: [0.4, 0.45, -1.95], e: etiqueta(etiquetas, { titulo: "", texto: fala("Temperatura", "Temperature"), h: 60 }), soPc: true, esq: true, v: (c) => 88 + Math.round(Math.sin(c.agora * 0.4) * 2) + " °C" },
    { cena: "sigma", p: [0, 1.3, 0], e: etiqueta(etiquetas, { classe: "livre", titulo: fala("Disponível", "Available"), h: 56 }) },
    { cena: "sigma", p: [2.75, 1.3, 6.1], e: etiqueta(etiquetas, { classe: "uso", titulo: fala("Emprestado", "On loan"), h: 44 }) },
    { cena: "sigma", p: [-2.75, 1.3, 0], e: etiqueta(etiquetas, { classe: "oficina", titulo: fala("Em manutenção", "In maintenance"), h: 44 }) },
    { cena: "sinapsi", p: [0, 1.4, 0.15], e: etiqueta(etiquetas, { titulo: fala("Exame agendado", "Exam scheduled"), h: 56 }), cel: 34, quando: 0.12 },
    { cena: "geocode", p: [0, 1.4, 0], e: etiqueta(etiquetas, { titulo: "Praça Tiradentes", texto: fala("25,4297 S, 49,2719 O", "25.4297 S, 49.2719 W"), h: 84 }), v: (c) => (c.p > 0.3 ? fala("Praça Tiradentes, Centro", "Praça Tiradentes, Downtown") : fala("buscando endereço", "looking up address")) },
  ];

  let mapa = null, frota = null, precisa = 3;
  // vagas que, vistas da câmera da frota, cairiam atrás do texto ficam vazias
  function vagaLivre() {
    const e = CENAS.sigma, c = new T.PerspectiveCamera(), p = new T.Vector3();
    posicionar(c, { ...e, ...(emPe ? e.cel : {}) }, new T.Vector3(...e.alvo), 0, 0);
    c.updateMatrixWorld();
    return (g) => [-2.4, 0, 2.4].every((dz) => [0, 1.2].every((y) => { p.set(g.x, y, g.z + dz).project(c); return p.y < 0.84 && (emPe ? p.y > 0.14 : p.x > -0.16 && p.y > -0.8); }));
  }
  function posicionar(c, e, alvo, dAz, dEl, zoom = 1) {
    const az = T.MathUtils.degToRad(e.az + dAz), el = T.MathUtils.degToRad(limita(e.el + dEl, 1.5, 80));
    const aperto = emPe ? Math.max(1.35, 1.08 / (L / A)) : Math.max(1, 1.5 / (L / A));
    c.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).multiplyScalar(e.dist * aperto * zoom).add(alvo);
    c.fov = e.fov; c.aspect = L / A; c.lookAt(alvo);
    c.setViewOffset(L, A, -e.sx * L, -e.sy * A, L, A);
  }
  // o resto chega depois do primeiro quadro
  // compila e desenha uma vez, sem mostrar, para a primeira aparição não travar a rolagem
  async function aquecer(grupo) {
    const outros = cena.children.filter((o) => o !== grupo && !o.isLight && o.visible);
    grupo.visible = true;
    const pronto = renderer.compileAsync?.(cena, camera);
    grupo.visible = false;
    await pronto;
    await new Promise(requestAnimationFrame);
    for (const o of outros) o.visible = false;
    grupo.visible = true;
    renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1);
    renderer.render(cena, camera);
    renderer.setScissorTest(false);
    grupo.visible = false;
    for (const o of outros) o.visible = true;
    precisa = 3;
  }
  setTimeout(() => {
    aquecer(cerco.grupo).then(() => aquecer(agenda.grupo)).catch(() => {});
    criarFrota(cena, ao, M).then(async (f) => { f.abrir(vagaLivre()); await aquecer(f.grupo); frota = f; precisa = 3; }).catch((e) => console.warn("frota:", e));
    criarMapa(cena).then(async (m) => { await aquecer(m); mapa = m; precisa = 3; }).catch((e) => console.warn("mapa:", e));
  }, 60);

  const emPeQuery = matchMedia("(max-width: 800px), (max-aspect-ratio: 9/10)"); // a mesma regra do CSS
  let L = 1, A = 1, emPe = false, escalaPixel = Math.min(devicePixelRatio, 2);
  function tamanho() {
    L = tela.clientWidth; A = tela.clientHeight; emPe = emPeQuery.matches;
    renderer.setPixelRatio(escalaPixel); renderer.setSize(L, A, false);
    camera.aspect = L / A; precisa = 3;
    const q = escalaPixel;
    espelho.setSize(Math.max(2, Math.round(L * q / 2)), Math.max(2, Math.round(A * q / 2))); polido.material.uniforms.tam.value.set(L * q, A * q);
    U.livre.value.set(emPe ? A * q * 0.46 : L * q * 0.3, emPe ? A * q * 0.62 : L * q * 0.52, emPe ? 1 : 0, A * q);
    frota?.abrir(vagaLivre());
  }
  new ResizeObserver(tamanho).observe(tela); tamanho();

  const estados = nomes.map((n) => CENAS[n]);
  const corA = new T.Color(), corB = new T.Color(), v3 = new T.Vector3(), alvo = new T.Vector3();
  const val = (e, k) => (emPe && e.cel?.[k] !== undefined ? e.cel[k] : e[k]) ?? 0;
  const s = {};
  let mouseX = 0, mouseY = 0, mx = 0, my = 0, giro = 0, arrasto = null, inclina = 0, velAntes = 0, chegada = calmo ? 1 : 0, montagem = calmo ? 1 : 0, pintou = "", lento = 0, estavaCoberto = false;
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    mouseX = e.clientX / innerWidth - 0.5; mouseY = e.clientY / innerHeight - 0.5;
    if (arrasto) { giro = arrasto.g + (e.clientX - arrasto.x) * 0.35; precisa = 2; }
  });
  addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button === 0 && e.target.matches?.(".txt, .cena, main")) { arrasto = { x: e.clientX, g: giro }; e.preventDefault(); } });
  addEventListener("pointerup", () => (arrasto = null));
  sol.shadow.needsUpdate = true; renderer.shadowMap.needsUpdate = true;

  const mundo = {
    cruzeiro: (l, m) => mix(estados[l.i].cruzeiro ?? 0, estados[l.j].cruzeiro ?? 0, m),
    tintaEscura: (l, m) => !!(m > 0.5 ? estados[l.j] : estados[l.i]).escura,
    quadro(c) {
      if (c.coberto) { chegada = montagem = 1; if (!estavaCoberto) { estavaCoberto = true; for (const t of ets) t.e.el.style.opacity = 0; } return; }
      estavaCoberto = false;
      const { l, m, dt, agora } = c, a = estados[l.i], b = estados[l.j];
      for (const k of NUM) s[k] = mix(val(a, k), val(b, k), m);
      let daz = val(b, "az") - val(a, "az"); daz = ((daz + 540) % 360) - 180;
      s.az = val(a, "az") + daz * m;
      // progresso de uma cena, zerado antes dela e completo depois
      const prog = (nome) => (nomes[l.i] === nome ? l.p : nomes.indexOf(nome) < l.i ? 1 : 0);

      const f = 1 - Math.exp(-dt * 5);
      mx += ((calmo ? 0 : mouseX) - mx) * f; my += ((calmo ? 0 : mouseY) - my) * f;
      if (!arrasto && giro) { giro *= Math.exp(-dt * 2.2); if (Math.abs(giro) < 0.05) giro = 0; }
      if (chegada < 1) chegada = Math.min(1, chegada + dt / 1.7);
      else if (montagem < 1) montagem = Math.min(1, montagem + dt / 1.8); // quem abre a página já nesta cena vê a frota e a fita depois do carro parar
      const acel = limita((c.vel - velAntes) / dt / (c.volta ? 14 : 60), -1, 1); velAntes = c.vel;
      inclina += (acel - inclina) * (1 - Math.exp(-dt * 7));

      const vivo = c.volta || precisa > 0 || montagem < 1 || giro || arrasto || Math.abs(c.passo) > 1e-5 || Math.abs(mouseX - mx) + Math.abs(mouseY - my) > 0.002 || Math.abs(inclina) > 0.002 || s.raio > 0.02 || (nomes[l.i] === "automacao" && l.p < 1);
      if (!vivo) return;
      precisa = Math.max(0, precisa - 1);

      // cor do estúdio
      corA.set(a.cor); corB.set(b.cor); corA.lerp(corB, m);
      const cor = "#" + corA.getHexString();
      if (cor !== pintou) document.documentElement.style.setProperty("--fundo", (pintou = cor));

      // no contato em tela em pé o carro sobe junto com a página e dá lugar ao texto
      if (emPe && nomes[l.i] === "contato") s.sy -= l.passou;

      // luz: no apagão tudo cai e volta em sequência
      let farol = s.farol, freio = s.freio, amb = s.amb, luz = s.luz;
      if (s.apagao > 0.01) {
        const p = prog("automacao"), pisca = (x) => (calmo ? +(p > x) : p > x && (p > x + 0.05 || Math.sin(p * 900) > 0) ? 1 : 0);
        const volta = faixa(p, 0.72, 0.95);
        const caiu = nomes[l.i] === "automacao" ? 1 : 0;
        const acesas = caiu ? pisca(0.32) : 1 - m; // dianteiros e traseiros na mesma chave
        farol = mix(farol, acesas, s.apagao);
        freio = mix(freio, acesas, s.apagao);
        amb = mix(amb, 0.26 + 0.36 * volta, s.apagao); luz = mix(luz, 0.35 * volta, s.apagao);
      }
      cena.environmentIntensity = amb * 0.95; sol.intensity = 2.6 * luz;
      chao.material.opacity = 0.34 * luz * (1 - s.frota * 0.6) * (1 - s.mapa * 0.5);
      M.headlights.emissiveIntensity = farol * 14; M.taillights.emissiveIntensity = Math.max(farol, freio) * 5; M.brakelights.emissiveIntensity = freio * 9;
      U.piso.value.copy(corA).multiplyScalar(0.25 + 0.75 * luz); U.vidro.value = mix(0.04, 0.72, luz * luz); U.farol.value = farol; U.lanterna.value = Math.max(farol * 0.35, freio);
      chaoFarol.material.uniforms.f.value = farol * mix(0.25, 1, s.apagao); chaoFarol.visible = farol > 0.01;
      chaoFreio.material.uniforms.f.value = freio * mix(1, 0.25, luz * luz); chaoFreio.visible = freio > 0.01;

      const rumo = T.MathUtils.degToRad(s.az);
      contra.position.set(-Math.sin(rumo) * 6 + Math.cos(rumo) * 2.5, 3.2, Math.cos(rumo) * 6 + Math.sin(rumo) * 2.5); contra.intensity = mix(0.7, 2.4, s.apagao) * (1 - 0.6 * s.frota) * (1 - s.mapa);
      andou += Math.abs(c.passo);
      for (const k of postes) {
        const z = ((andou * 0.45 + k.z) % 18) - 9;
        k.p.position.set(k.lado * 2.3, 3, z); k.p.intensity = calmo && !c.volta ? 0 : mix(22, 75, limita(1 - luz)) * faixa(c.vel, 4, 16) * faixa(9 - Math.abs(z), 0, 4) * (1 - s.mapa);
      }

      // carro
      const ent = 1 - Math.pow(1 - chegada, 3);
      carro.position.z = (1 - ent) * 16; ao.position.z = carro.position.z;
      chao.visible = chegada > 0.98 || carro.position.z < 0.05;
      if (carro.position.z) renderer.shadowMap.needsUpdate = true;
      const rola = (c.passo + (chegada < 1 ? dt * 26 * Math.pow(1 - chegada, 2) : 0)) / 0.305;
      const esterco = -mx * 0.7 * limita(1 - c.vel / 25);
      for (const [k, r] of Object.entries(rodas)) { r.giro.rotation.x -= rola; if (k[0] === "F") r.manga.rotation.y = esterco; }
      corpo.rotation.x = inclina * 0.02 + (chegada < 1 ? -0.03 * Math.sin(chegada * Math.PI) : 0);

      // raio X
      const px = nomes[l.i] === "telemetria" ? 1 : 0;
      U.varre.value = s.raio < 0.01 ? -9 : px ? mix(-2.4, 2.4, faixa(l.p, 0.02, 0.62)) * (l.mistura > 0 ? 1 : 1) - (m * 5) : -2.4;
      for (const g of fantasmas) g.visible = U.varre.value > -2.3;

      // pista, frota, mapa
      if (c.volta) s.pista = Math.max(s.pista, faixa(c.vel, 2, 10) * (1 - s.frota) * (1 - s.mapa) * (1 - s.cerco) * (1 - s.agenda)); // no percurso o chão corre junto
      U.dir.value.set(limita(-s.sx / 0.19), L * escalaPixel); pista.visible = s.pista > 0.01; pista.material.opacity = s.pista; if (pista.visible) pista.position.z = (pista.position.z + c.passo) % RISCO;
      if (frota) { const v = Math.min(s.frota, montagem); frota.grupo.visible = v > 0.01; if (v > 0.01) frota.mover(v); }
      cerco.grupo.visible = s.cerco > 0.01; if (cerco.grupo.visible) cerco.mover(Math.min(s.cerco, montagem), prog("custodia"));
      const va = Math.min(s.agenda, montagem); agenda.grupo.visible = va > 0.01; if (va > 0.01) agenda.mover(va, prog("sinapsi"));
      if (mapa) { mapa.visible = s.mapa > 0.01; U.mapa.value = s.mapa; U.onda.value = nomes[l.i] === "geocode" ? 14 + 22 * faixa(l.p, 0, 0.35) : s.mapa * 14; }
      c.gigante.style.opacity = s.numero;

      // câmera
      alvo.fromArray(a.alvo).lerp(v3.fromArray(b.alvo), m);
      posicionar(camera, s, alvo, mx * 9 + giro, -my * 4, 1 - 0.06 * Math.sin(m * Math.PI));
      // o clarão nasce na lâmpada e só aparece para quem está na frente da lente; de lado, sobra a luz dentro do farol
      for (const { s: h, tipo } of luzes) {
        h.getWorldPosition(v3); v3.sub(camera.position).normalize();
        h.material.opacity = tipo === "farol" ? farol * 0.8 * faixa(v3.z, 0.25, 0.85) : freio * 0.45 * faixa(-v3.z, 0.25, 0.85); h.visible = h.material.opacity > 0.01;
      }
      refletir(chegada < 1 ? s.refl * faixa(chegada, 0.5, 1) : s.refl);
      renderer.render(cena, camera);

      c.p = l.p;
      for (const t of ets) {
        const forca = ((t.soPc && emPe) || (t.cena === "sigma" && !frota?.tem(t.p[0], t.p[2])) ? 0 : nomes[l.i] === t.cena ? 1 - limita(m * 4) : 0) * (t.cena === "telemetria" ? limita((U.varre.value - t.p[2]) * 5) : t.quando ? limita((l.p - t.quando) * 12) : 1);
        if (t.e.visto !== forca) t.e.el.style.opacity = t.e.visto = forca;
        if (!forca) continue;
        v3.set(...t.p).project(camera);
        const ex = (v3.x * 0.5 + 0.5) * L, larg = t.e.p.offsetWidth;
        t.e.p.style.transform = `translateX(${Math.round(Math.max(12 - ex, Math.min(t.esq ? -larg : 0, L - 12 - larg - ex)))}px)`;
        const ey = (0.5 - v3.y * 0.5) * A, h = Math.max(emPe ? 0 : 16, Math.min(emPe && t.cel ? t.cel : t.e.h, ey - 68 - t.e.p.offsetHeight));
        if (t.hv !== h) t.e.el.style.setProperty("--h", (t.hv = h) + "px");
        t.e.el.style.transform = `translate(${ex.toFixed(1)}px, ${ey.toFixed(1)}px)`;
        if (t.v) { const x = String(t.v(c)); if (t.e.b.textContent !== x) t.e.b.textContent = x; }
      }

      // baixa a resolução uma vez se a placa não acompanhar
      if (dt > 0.028) { if (++lento > 70 && escalaPixel > 1) { escalaPixel = Math.max(1, escalaPixel * 0.7); lento = 0; tamanho(); } } else lento = Math.max(0, lento - 0.5);
    },
  };
  if (renderer.compileAsync) await Promise.race([renderer.compileAsync(cena, camera), new Promise((r) => setTimeout(r, 4000))]);
  window.__app = { renderer, cena, camera, pronto: () => !!(frota && mapa) && chegada >= 1 };
  return mundo;
}
