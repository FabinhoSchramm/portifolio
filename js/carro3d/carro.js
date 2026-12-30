import * as T from "three";
import { limita, mistura } from "../comum/numeros.js";
import { carregarModelo, separarPecas } from "./modelos.js";
import { U } from "./uniformes.js";

const RAIO_DO_PNEU = 0.305;

// Casca translúcida que fica no lugar da lataria cortada pelo raio X.
const criarCasca = () =>
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    uniforms: { uVarre: U.varre },
    vertexShader: `
      varying vec3 vP, vN, vV;
      void main(){
        vP = position;
        vec4 m = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-m.xyz);
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: `
      varying vec3 vP, vN, vV;
      uniform float uVarre;
      void main(){
        if (vP.z > uVarre) discard;
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
        gl_FragColor = vec4(vec3(0.42, 0.95, 0.92), f * 0.62 + 0.018);
      }`,
  });

function carregarPiloto() {
  return carregarModelo("assets/piloto.glb").catch((erro) => {
    console.warn("piloto:", erro);
    return new T.Group();
  });
}

// O eixo é o centro do próprio pneu: fora dele a roda gira tremendo.
function criarRodas(pecas, grupo) {
  const rodas = {};
  for (const peca of pecas) {
    if (peca.grupo[0] !== "W" || peca.material !== "rubber") continue;
    peca.geometria.computeBoundingBox();
    const eixo = peca.geometria.boundingBox.getCenter(new T.Vector3());
    const manga = new T.Group();
    const giro = new T.Group();
    manga.position.copy(eixo);
    manga.add(giro);
    grupo.add(manga);
    rodas[peca.grupo.slice(2)] = { eixo, manga, giro };
  }
  return rodas;
}

export async function criarCarro(cena, materiais) {
  const [modelo, piloto] = await Promise.all([carregarModelo("assets/car.glb"), carregarPiloto()]);
  const grupo = new T.Group();
  const corpo = new T.Group();
  grupo.add(corpo);
  cena.add(grupo);

  const pecas = separarPecas(modelo);
  const rodas = criarRodas(pecas, grupo);
  const casca = criarCasca();
  const cascas = [];

  for (const { geometria, grupo: dono, material } of pecas) {
    const malha = new T.Mesh(geometria, materiais[material] ?? materiais.dash);
    malha.castShadow = malha.receiveShadow = !malha.material.transparent;
    malha.frustumCulled = false;

    const roda = rodas[dono.slice(2)];
    if (roda) {
      geometria.translate(-roda.eixo.x, -roda.eixo.y, -roda.eixo.z);
      (dono[0] === "W" ? roda.giro : roda.manga).add(malha);
      continue;
    }

    corpo.add(malha);
    if (material === "glass") malha.renderOrder = 2;
    if (material === "paint" || material === "glass") {
      const fantasma = new T.Mesh(geometria, casca);
      fantasma.renderOrder = 4;
      fantasma.frustumCulled = false;
      cascas.push(fantasma);
      corpo.add(fantasma);
    }
  }

  piloto.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.frustumCulled = false;
  });
  corpo.add(piloto);

  return {
    grupo,
    corpo,
    mover({ chegada, passo, dt, vel, mouse, inclinacao }) {
      grupo.position.z = Math.pow(1 - chegada, 3) * 16;

      const entrando = chegada < 1;
      const distancia = passo + (entrando ? dt * 26 * Math.pow(1 - chegada, 2) : 0);
      const esterco = -mouse * 0.7 * limita(1 - vel / 25);
      for (const [nome, { giro, manga }] of Object.entries(rodas)) {
        giro.rotation.x -= distancia / RAIO_DO_PNEU;
        if (nome[0] === "F") manga.rotation.y = esterco;
      }
      corpo.rotation.x = inclinacao * 0.02 + (entrando ? -0.03 * Math.sin(chegada * Math.PI) : 0);
    },
    // avanco: quanto da carroceria já foi varrido; saida: transição para a próxima cena
    varrer(forca, avanco, saida) {
      if (forca < 0.01) U.varre.value = -9;
      else U.varre.value = avanco === null ? -2.4 : mistura(-2.4, 2.4, avanco) - saida * 5;
      for (const c of cascas) c.visible = U.varre.value > -2.3;
    },
  };
}
