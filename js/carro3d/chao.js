import * as T from "three";
import { mistura } from "../comum/numeros.js";
import { U } from "./uniformes.js";

const deitado = (largura, comprimento) => new T.PlaneGeometry(largura, comprimento).rotateX(-Math.PI / 2);

const NO_MUNDO = `
  varying vec3 w;
  void main(){
    w = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  }`;

const ACASO = "float acaso(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }";

// Farol baixo: cada lâmpada ilumina conforme o ângulo do facho e a distância até o chão.
const LUZ_DO_FAROL = `
  varying vec3 w;
  uniform float f; uniform vec2 uDir; uniform vec4 uLivre;
  ${ACASO}
  float grao(vec2 p){
    vec2 i = floor(p), k = fract(p);
    k = k * k * (3.0 - 2.0 * k);
    return mix(mix(acaso(i), acaso(i + vec2(1, 0)), k.x), mix(acaso(i + vec2(0, 1)), acaso(i + vec2(1, 1)), k.x), k.y);
  }
  float farol(float x){
    vec3 v = w - vec3(x, 0.617, -1.948);
    float r = length(v), a = atan(v.x, max(-v.z, 0.001)), e = asin(-v.y / r);
    float foco = exp(-a * a / 0.09) * exp(-pow((e - 0.075) / 0.06, 2.0)), aberto = exp(-a * a / 0.2) * exp(-e * 1.6);
    return (foco * 26.0 + aberto * 2.6) * 0.62 / (r * r * r) * smoothstep(0.15, 2.6, -v.z);
  }
  void main(){
    float luz = (farol(-0.52) + farol(0.52)) * (0.72 + 0.36 * grao(w.xz * 34.0) + 0.2 * grao(w.xz * 3.0));
    luz *= smoothstep(9.0, 6.0, abs(w.x)) * smoothstep(-22.0, -15.0, w.z);
    luz *= uLivre.z > 0.5
      ? mix(0.2, 1.0, smoothstep(uLivre.x, uLivre.y, gl_FragCoord.y))
      : 1.0 - 0.7 * uDir.x * smoothstep(0.5, 0.64, gl_FragCoord.x / uDir.y);
    float alfa = pow(1.0 - exp(-luz * f), 1.0 / 2.2);
    gl_FragColor = vec4(1.0, 0.94, 0.84, alfa + (acaso(gl_FragCoord.xy) - 0.5) / 255.0);
  }`;

const LUZ_DA_LANTERNA = `
  varying vec3 w;
  uniform float f; uniform vec4 uLivre;
  ${ACASO}
  float lanterna(float x){
    vec3 v = w - vec3(x, 0.76, 1.95);
    float r = length(v);
    return smoothstep(0.0, 1.9, v.z) * v.z / r * 0.76 / (r * r * r);
  }
  void main(){
    float luz = (lanterna(-0.58) + lanterna(0.58)) * smoothstep(4.0, 2.2, abs(w.x)) * smoothstep(9.0, 6.0, w.z) * f;
    luz *= uLivre.z > 0.5 ? mix(0.3, 1.0, smoothstep(uLivre.x, uLivre.y, gl_FragCoord.y)) : 1.0;
    float alfa = pow(1.0 - exp(-luz * 0.22), 1.0 / 1.5);
    gl_FragColor = vec4(1.0, 0.07, 0.035, alfa + (acaso(gl_FragCoord.xy) - 0.5) / 255.0);
  }`;

function criarClarao(fragmentShader, geometria, posicao) {
  const malha = new T.Mesh(
    geometria,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { f: { value: 0 }, uDir: U.dir, uLivre: U.livre },
      vertexShader: NO_MUNDO,
      fragmentShader,
    }),
  );
  malha.position.set(...posicao);
  return malha;
}

export function criarChao(cena, texturaDeContato) {
  // sombra de contato assada no Blender
  const contato = new T.Mesh(
    deitado(3.6, 6.4),
    new T.MeshBasicMaterial({ color: "#000", alphaMap: texturaDeContato, transparent: true, depthWrite: false, opacity: 0.92 }),
  );
  contato.position.y = 0.006;
  contato.renderOrder = -1;

  const sombra = new T.Mesh(deitado(40, 40), new T.ShadowMaterial({ opacity: 0.35, depthWrite: false }));
  sombra.receiveShadow = true;
  sombra.position.y = 0.005;
  sombra.renderOrder = -2;

  const farolNoChao = criarClarao(LUZ_DO_FAROL, deitado(18, 20), [0, 0.012, -12.1]);
  const lanternaNoChao = criarClarao(LUZ_DA_LANTERNA, deitado(8, 7), [0, 0.011, 5.4]);
  cena.add(contato, sombra, farolNoChao, lanternaNoChao);

  return {
    contato,
    iluminar({ luz, farol, freio, frota, mapa, apagao }) {
      sombra.material.opacity = 0.34 * luz * (1 - frota * 0.6) * (1 - mapa * 0.5);
      farolNoChao.material.uniforms.f.value = farol * mistura(0.25, 1, apagao);
      farolNoChao.visible = farol > 0.01;
      lanternaNoChao.material.uniforms.f.value = freio * mistura(1, 0.25, luz * luz);
      lanternaNoChao.visible = freio > 0.01;
    },
    seguir(z) {
      contato.position.z = z;
      sombra.visible = z < 0.05;
    },
  };
}
