// Acabamento das peças do carro. O modelo não tem coordenadas de textura: faixa da lataria,
// grade, pneus e lanternas são calculados no shader pela posição do ponto na peça (vP).
import { letrasDoPneu } from "./texturas.js";
import { U } from "./uniformes.js";

const FUNCOES = `
  float sorte(vec3 p){
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  vec3 sorte3(vec3 p){ return vec3(sorte(p), sorte(p + 17.3), sorte(p + 41.7)); }
  float ruido(vec3 p){
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float baixo = mix(mix(sorte(i), sorte(i + vec3(1,0,0)), f.x), mix(sorte(i + vec3(0,1,0)), sorte(i + vec3(1,1,0)), f.x), f.y);
    float alto = mix(mix(sorte(i + vec3(0,0,1)), sorte(i + vec3(1,0,1)), f.x), mix(sorte(i + vec3(0,1,1)), sorte(i + vec3(1,1,1)), f.x), f.y);
    return mix(baixo, alto, f.z);
  }
  vec3 relevo(vec3 n, vec3 pos, float h){
    vec3 a = dFdx(pos), b = dFdy(pos), r1 = cross(b, n), r2 = cross(n, a);
    float d = dot(a, r1);
    return normalize(abs(d) * n - sign(d) * (dFdx(h) * r1 + dFdy(h) * r2));
  }
  float colmeia(vec2 p){
    p.x *= 1.1547;
    p.y += mod(floor(p.x), 2.0) * 0.5;
    p = abs(mod(p, 1.0) - 0.5);
    return abs(max(p.x * 1.5 + p.y, p.y * 2.0) - 1.0);
  }`;

const PINTURA = {
  cor: `
    float k = vP.y - 0.5 - 0.115 * vP.z + 0.3 * smoothstep(1.35, 1.75, -vP.z), ax = abs(vP.x);
    float w = fwidth(k) + 1e-4, wx = fwidth(ax) + 1e-4;
    float capo = step(0.72, vP.y);
    float escuro = max(1.0 - smoothstep(-0.04 - w, -0.04 + w, k), (1.0 - smoothstep(0.17 - wx, 0.17 + wx, ax)) * capo);
    float branco = max(
      smoothstep(-0.018 - w, -0.018 + w, k) * (1.0 - smoothstep(0.004 - w, 0.004 + w, k)),
      smoothstep(0.186 - wx, 0.186 + wx, ax) * (1.0 - smoothstep(0.202 - wx, 0.202 + wx, ax)) * capo);
    diffuseColor.rgb = mix(mix(uLataria, vec3(0.008, 0.0085, 0.01), escuro), vec3(0.85, 0.83, 0.78), branco);`,
  aspereza: "roughnessFactor = mix(mix(roughnessFactor, 0.3, escuro), 0.4, branco);",
  metal: "metalnessFactor *= 1.0 - max(escuro, branco);",
  // flocos metálicos: de perto cada grão inclina a base, de longe viram só brilho
  normal: `
    vec3 floco = sorte3(floor(vP * 1400.0)) - 0.5;
    float perto = 1.0 - smoothstep(0.0006, 0.003, longe);
    normal = normalize(normal + (viewMatrix * vec4(floco, 0.0)).xyz * 0.34 * perto * (1.0 - max(escuro, branco)));`,
  verniz: `
    material.clearcoat *= 1.0 - 0.4 * escuro;
    material.specularColor *= 1.0 - 0.6 * escuro;`,
};

const CORTE = {
  cor: "if (vP.z < uVarre) discard;",
  emissao: `
    float bordaDoCorte = (1.0 - smoothstep(0.0, 0.022, vP.z - uVarre)) * step(-3.0, uVarre);
    totalEmissiveRadiance += vec3(0.35, 1.0, 0.95) * 5.0 * bordaDoCorte;`,
};

// Refletor, carcaça e lente recebem a luz da lâmpada que está dentro deles.
const optica = (forca) => ({
  emissao: `
    vec3 lado = vec3(abs(vP.x), vP.yz);
    vec3 lampF = lado - vec3(0.51, 0.617, -1.948), lampA = lado - vec3(0.52, 0.772, 1.959), lampB = lado - vec3(0.63, 0.755, 1.919);
    float noFarol = pow(0.0016 / (dot(lampF, lampF) + 0.0016), 1.35) * step(vP.z, -1.5);
    float naLanterna = (0.0012 / (dot(lampA, lampA) + 0.0012) + 0.0012 / (dot(lampB, lampB) + 0.0012)) * smoothstep(0.712, 0.722, vP.y) * step(1.5, vP.z);
    totalEmissiveRadiance += vec3(1.0, 0.92, 0.78) * uFarol * ${(5 * forca).toFixed(2)} * noFarol;
    totalEmissiveRadiance += vec3(1.0, 0.06, 0.03) * uLanterna * ${(2.4 * forca).toFixed(2)} * naLanterna;`,
});

const TIPOS = {
  borracha: {
    aspereza: `
      float raio = length(vP.yz);
      float aro = smoothstep(0.236, 0.242, raio) * (1.0 - smoothstep(0.276, 0.284, raio)) * step(0.05, abs(vP.x));
      float volta = atan(-vP.z * sign(vP.x), vP.y) / 6.2831853, dv = min(fwidth(volta), fwidth(fract(volta + 0.5)));
      float nivel = log2(max(max(dv * 2048.0, fwidth(raio) / 0.038 * 64.0), 1.0));
      float letra = textureLod(uLetras, vec2(volta, (raio - 0.24) / 0.038), nivel).r * aro;
      float terra = ruido(vP * 38.0) * 0.6 + ruido(vP * 140.0) * 0.4;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.058, 0.042), smoothstep(0.283, 0.3, raio) * terra * 0.7) + 0.05 * letra;
      roughnessFactor = mix(0.9, 0.58, aro) - 0.12 * letra + 0.1 * terra;`,
    normal: `
      float altura = letra * 0.0012 + aro * 0.0004 * sin((raio - 0.24) * 900.0) + terra * 0.0006;
      normal = relevo(normal, -vViewPosition, altura * (1.0 - smoothstep(0.002, 0.006, longe)));`,
  },
  plastico: {
    aspereza: `
      float grade = step(vP.z, -2.0) * step(abs(vP.x), 0.6) * step(vP.y, 0.7) * step(0.24, vP.y);
      float parede = 1.0 - smoothstep(0.16, 0.16 + max(fwidth(vP.x) * 70.0, 0.08), colmeia(vP.xy * 46.0));
      parede = mix(parede, 0.3, smoothstep(0.003, 0.012, longe));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.001), vec3(0.16), parede), grade);
      roughnessFactor = mix(roughnessFactor, mix(1.0, 0.35, parede), grade);`,
    normal: `
      float altura = parede * grade * 0.004 + ruido(vP * 900.0) * 0.00025 * (1.0 - grade);
      normal = relevo(normal, -vViewPosition, altura * (1.0 - smoothstep(0.0012, 0.004, longe)));`,
    oclusao: "max(vOc, 0.5 * grade * parede)",
  },
  tecido: {
    aspereza: "roughnessFactor = 0.95; diffuseColor.rgb *= 0.75 + 0.5 * ruido(vP * 260.0);",
  },
  metal: {
    normal: "normal = relevo(normal, -vViewPosition, ruido(vP * 700.0) * 0.00012 * (1.0 - smoothstep(0.001, 0.004, longe)));",
  },
  // o reflexo não perde força com a transparência, e o vidro fecha visto de raspão
  vidro: {
    saida: `
      float raspa = pow(1.0 - saturate(abs(dot(normal, normalize(vViewPosition)))), 4.0), aV = mix(diffuseColor.a, 0.93, raspa);
      outgoingLight = outgoingLight - totalSpecular + totalSpecular * uVidro / aV;
      diffuseColor.a = aV;`,
  },
  // acrílico vermelho: cada lâmpada acende os prismas em volta dela, achados seguindo a linha de visão
  lanterna: {
    aspereza: `
      vec2 uL = vec2(abs(vP.x) - 0.7 * vP.z, vP.y) * 150.0, cL = abs(fract(uL) - 0.5) * 2.0;
      float nitido = 1.0 - smoothstep(0.0009, 0.0032, longe);
      float prisma = mix(0.5, (1.0 - cL.x * cL.x) * (1.0 - cL.y * cL.y) * 1.6, nitido);`,
    normal: "normal = relevo(normal, -vViewPosition, prisma * 0.0004 * nitido);",
    emissao: `
      vec3 olhar = normalize(vP - cameraPosition), fundo = vP + olhar * clamp((1.94 - vP.z) / min(olhar.z, -0.15), 0.0, 0.2);
      vec2 dA = vec2(abs(fundo.x), fundo.y) - vec2(0.52, 0.772), dB = vec2(abs(fundo.x), fundo.y) - vec2(0.63, 0.755);
      float g = pow(0.0007 / (dot(dA, dA) + 0.0007), 1.25) + pow(0.0007 / (dot(dB, dB) + 0.0007), 1.25);
      float raspaL = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0);
      vec3 brilhoL = vec3(0.95, 0.012, 0.006) * (g * 1.5 + 0.05) + vec3(0.5, 0.09, 0.03) * g * g * 0.8;
      totalEmissiveRadiance += uLanterna * mix(0.55, 1.25, prisma) * brilhoL * (1.0 - 0.5 * raspaL);`,
    saida: "outgoingLight += totalSpecular * (1.0 / diffuseColor.a - 1.0);",
  },
};

// Oclusão assada no Blender e a cor do chão da página rebatida na parte de baixo do carro.
const luzIndireta = (oclusao) => `
  float oc = ${oclusao}, ocE = clamp(pow(oc, 0.8) * 1.05, 0.0, 1.0);
  reflectedLight.indirectDiffuse *= oc;
  reflectedLight.indirectSpecular *= ocE;
  reflectedLight.directDiffuse *= mix(1.0, oc, 0.5);
  vec3 nM = inverseTransformDirection(normal, viewMatrix), rM = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
  float desce = smoothstep(0.02, -0.3, rM.y), rasante = pow(1.0 - saturate(dot(normal, geometryViewDir)), 5.0);
  vec3 espelhado = mix(material.specularColor, vec3(1.0), rasante * (1.0 - material.roughness));
  reflectedLight.indirectDiffuse += material.diffuseColor * uPiso * (0.5 - 0.5 * nM.y) * 0.45 * oc;
  reflectedLight.indirectSpecular += uPiso * desce * oc * (1.0 - 0.7 * material.roughness) * espelhado * 0.7;
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= ocE;
    clearcoatSpecularIndirect += uPiso * desce * oc * (0.04 + 0.96 * rasante) * 0.7;
  #endif`;

const depois = (trecho, codigo) => [`#include <${trecho}>`, `#include <${trecho}>\n${codigo}`];

export function vestir(material, { pintura = false, corte = false, optica: forca = 0, tipo = "" } = {}) {
  const camadas = [pintura && PINTURA, corte && CORTE, forca && optica(forca), TIPOS[tipo]].filter(Boolean);
  const junta = (etapa) => camadas.map((camada) => camada[etapa] ?? "").join("\n");

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uVarre: U.varre,
      uLataria: U.lataria,
      uFarol: U.farol,
      uLanterna: U.lanterna,
      uPiso: U.piso,
      uVidro: U.vidro,
      uLetras: { value: letrasDoPneu },
    });
    shader.vertexShader = shader.vertexShader
      .replace(...depois("common", "attribute float oclusao; varying vec3 vP; varying float vOc;"))
      .replace(...depois("begin_vertex", "vP = position; vOc = oclusao;"));
    shader.fragmentShader = shader.fragmentShader
      .replace(...depois("common", `
        varying vec3 vP; varying float vOc;
        uniform float uVarre, uFarol, uLanterna, uVidro; uniform vec3 uLataria, uPiso; uniform sampler2D uLetras;
        ${FUNCOES}`))
      .replace(...depois("color_fragment", junta("cor")))
      .replace(...depois("roughnessmap_fragment", `float longe = length(fwidth(vP));\n${junta("aspereza")}`))
      .replace(...depois("metalnessmap_fragment", junta("metal")))
      .replace(...depois("normal_fragment_maps", junta("normal")))
      .replace(...depois("emissivemap_fragment", junta("emissao")))
      .replace(...depois("lights_physical_fragment", junta("verniz")))
      .replace(...depois("aomap_fragment", luzIndireta(TIPOS[tipo]?.oclusao ?? "clamp(vOc, 0.0, 1.0)")))
      .replace("#include <opaque_fragment>", `${junta("saida")}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `carro${pintura}${corte}${forca}${tipo}`;
  return material;
}
