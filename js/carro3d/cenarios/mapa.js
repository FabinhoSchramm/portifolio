// Centro de Curitiba em volta da Praça Tiradentes. Dados: OpenStreetMap, preparados por tools/mapa.mjs.
import * as T from "three";
import { U } from "../uniformes.js";

const ESCALA = 0.005; // decímetros do arquivo para metros da cena
const METRO_DE_ALTURA = 0.031;

function posicoesDasRuas(ruas) {
  const posicoes = [];
  for (const [largura, ...decimetros] of ruas) {
    const p = decimetros.map((v) => v * ESCALA);
    const meia = largura * 10 * ESCALA * 0.5;
    for (let i = 0; i + 3 < p.length; i += 2) {
      let [x1, z1, x2, z2] = p.slice(i, i + 4);
      const comprimento = Math.hypot(x2 - x1, z2 - z1) || 1;
      const dx = ((x2 - x1) / comprimento) * meia;
      const dz = ((z2 - z1) / comprimento) * meia;
      // esticado nas pontas para fechar as esquinas
      x1 -= dx * 0.7;
      z1 -= dz * 0.7;
      x2 += dx * 0.7;
      z2 += dz * 0.7;
      const a = [x1 - dz, 0, z1 + dx];
      const b = [x2 - dz, 0, z2 + dx];
      const c = [x2 + dz, 0, z2 - dx];
      const d = [x1 + dz, 0, z1 - dx];
      posicoes.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  return posicoes;
}

function malhaDosPredios(predios) {
  const posicoes = [];
  const raios = [];
  predios.forEach(([altura, ...decimetros], n) => {
    const base = [];
    for (let i = 0; i < decimetros.length; i += 2) {
      base.push(new T.Vector2(decimetros[i] * ESCALA, decimetros[i + 1] * ESCALA));
    }
    const naPraca = base.some((p) => Math.abs(p.x) < 1.9 && Math.abs(p.y) < 3.2);
    if (base.length < 3 || naPraca) return;

    const centro = base.reduce((soma, p) => soma.add(p), new T.Vector2()).divideScalar(base.length);
    const topo = (altura || 8 + ((n * 37) % 14)) * METRO_DE_ALTURA;
    const antes = posicoes.length;
    for (const face of T.ShapeUtils.triangulateShape(base, [])) {
      for (const k of face) posicoes.push(base[k].x, topo, base[k].y);
    }
    base.forEach((a, i) => {
      const b = base[(i + 1) % base.length];
      posicoes.push(a.x, 0, a.y, b.x, 0, b.y, b.x, topo, b.y);
      posicoes.push(a.x, 0, a.y, b.x, topo, b.y, a.x, topo, a.y);
    });
    for (let i = antes; i < posicoes.length; i += 3) raios.push(centro.length());
  });
  return { posicoes, raios };
}

// O mapa aparece em onda, do centro para fora, e some atrás do texto e nas bordas da tela.
function revelar(material, { raio, longe, ergue = "" }) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uOnda: U.onda, uMapa: U.mapa, uLivre: U.livre });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uOnda; varying float vR; attribute float raio;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvR = ${raio};\n${ergue}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uOnda, uMapa; uniform vec4 uLivre; varying float vR;")
      .replace("#include <opaque_fragment>", `
        diffuseColor.a *= uMapa * smoothstep(uOnda, uOnda - 2.0, vR) * (1.0 - smoothstep(${longe}, vR));
        diffuseColor.a *= smoothstep(uLivre.x, uLivre.y, uLivre.z > 0.5 ? gl_FragCoord.y : gl_FragCoord.x);
        diffuseColor.a *= smoothstep(uLivre.w * 0.94, uLivre.w * 0.8, gl_FragCoord.y) * smoothstep(uLivre.w * 0.06, uLivre.w * 0.16, gl_FragCoord.y);
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => raio;
  return material;
}

export async function criarMapa(cena) {
  const dados = await (await fetch("assets/mapa.json")).json();

  const ruas = new T.Mesh(
    new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(posicoesDasRuas(dados.ruas), 3)),
    revelar(new T.MeshBasicMaterial({ color: "#9db4ff", transparent: true, depthWrite: false, side: T.DoubleSide }), {
      raio: "length(position.xz)",
      longe: "20.0, 30.0",
    }),
  );
  ruas.position.y = 0.004;
  ruas.renderOrder = -3;
  ruas.frustumCulled = false;

  const { posicoes, raios } = malhaDosPredios(dados.predios);
  const predios = new T.Mesh(
    new T.BufferGeometry()
      .setAttribute("position", new T.Float32BufferAttribute(posicoes, 3))
      .setAttribute("raio", new T.Float32BufferAttribute(raios, 1)),
    revelar(
      new T.MeshStandardMaterial({ color: "#2f55e0", roughness: 0.75, flatShading: true, side: T.DoubleSide, transparent: true }),
      { raio: "raio", longe: "17.0, 23.0", ergue: "transformed.y *= smoothstep(uOnda, uOnda - 5.0, vR);" },
    ),
  );
  predios.frustumCulled = false;

  const grupo = new T.Group().add(ruas, predios);
  grupo.visible = false;
  cena.add(grupo);

  return {
    grupo,
    mover(forca, onda) {
      grupo.visible = forca > 0.01;
      U.mapa.value = forca;
      U.onda.value = onda;
    },
  };
}
