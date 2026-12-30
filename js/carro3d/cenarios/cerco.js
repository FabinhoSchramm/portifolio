// Área isolada do Anúbis: postes, fita e as placas numeradas da coleta de vestígios.
import * as T from "three";
import { fala } from "../../comum/idioma.js";
import { faixa, mistura, radianos } from "../../comum/numeros.js";
import { CENAS } from "../cenas.js";
import { FONTE, telaColorida } from "../texturas.js";

const X = 1.95;
const Z = 2.95;
const CANTOS = [[-X, -Z], [X, -Z], [X, Z], [-X, Z]];
const PLACAS = [[1.5, 2.3], [1.5, 0.75], [1.5, -0.8], [0.95, -2.6], [-0.95, -2.6]];
const AMARELO = "#ffd21f";
const PRETO = "#14161a";

const FITA = { altura: 0.92, largura: 0.11, barriga: 0.07, partes: 16, repete: 1.17 };

function pintarFita(x) {
  x.fillStyle = AMARELO;
  x.fillRect(0, 0, 512, 48);
  x.fillStyle = PRETO;
  for (let i = 0; i < 4; i++) {
    x.beginPath();
    x.moveTo(i * 28 + 14, 0);
    x.lineTo(i * 28 + 28, 0);
    x.lineTo(i * 28 + 14, 48);
    x.lineTo(i * 28, 48);
    x.fill();
  }
  x.font = `800 32px ${FONTE}`;
  x.textBaseline = "middle";
  x.fillText(fala("ÁREA ISOLADA", "DO NOT CROSS"), 180, 26);
}

function geometriaDaFita() {
  const pontos = [];
  const uv = [];
  const indices = [];
  let percorrido = 0;
  let anterior = null;
  for (let lado = 0; lado < 4; lado++) {
    const [x1, z1] = CANTOS[lado];
    const [x2, z2] = CANTOS[(lado + 1) % 4];
    for (let i = 0; i <= FITA.partes; i++) {
      const t = i / FITA.partes;
      const x = mistura(x1, x2, t);
      const z = mistura(z1, z2, t);
      const y = FITA.altura - FITA.barriga * 4 * t * (1 - t);
      if (anterior) percorrido += Math.hypot(x - anterior.x, z - anterior.z);
      anterior = { x, z };
      pontos.push(x, y, z, x, y - FITA.largura, z);
      uv.push(-percorrido / FITA.repete, 1, -percorrido / FITA.repete, 0);
      const n = pontos.length / 3;
      if (n > 2) indices.push(n - 4, n - 3, n - 2, n - 3, n - 1, n - 2);
    }
  }
  const geometria = new T.BufferGeometry()
    .setAttribute("position", new T.Float32BufferAttribute(pontos, 3))
    .setAttribute("uv", new T.Float32BufferAttribute(uv, 2))
    .setIndex(indices);
  geometria.computeVertexNormals();
  return geometria;
}

function criarFita(geometria) {
  const frente = telaColorida(512, 48, pintarFita);
  frente.wrapS = T.RepeatWrapping;
  const verso = frente.clone(); // invertido, para o texto não sair espelhado
  verso.repeat.x = -1;
  const lado = (map, side) => new T.Mesh(geometria, new T.MeshStandardMaterial({ map, side, roughness: 0.5 }));
  return new T.Group().add(lado(verso, T.FrontSide), lado(frente, T.BackSide));
}

function criarPostes() {
  const postes = new T.Group();
  const metal = new T.MeshStandardMaterial({ color: "#d9dde3", roughness: 0.4 });
  const borracha = new T.MeshStandardMaterial({ color: PRETO, roughness: 0.8 });
  for (const [x, z] of CANTOS) {
    const haste = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 0.98, 12), metal);
    const base = new T.Mesh(new T.CylinderGeometry(0.15, 0.17, 0.05, 24), borracha);
    haste.position.set(x, 0.49, z);
    base.position.set(x, 0.025, z);
    postes.add(haste, base);
  }
  return postes;
}

function criarPlaca([x, z], indice) {
  const map = telaColorida(128, 160, (tela) => {
    tela.fillStyle = AMARELO;
    tela.fillRect(0, 0, 128, 160);
    tela.fillStyle = PRETO;
    tela.font = `900 128px ${FONTE}`;
    tela.textAlign = "center";
    tela.textBaseline = "middle";
    tela.fillText(indice + 1, 64, 88);
  });
  const material = new T.MeshStandardMaterial({ map, roughness: 0.5, side: T.DoubleSide });
  const placa = new T.Group();
  for (const giro of [0, Math.PI]) {
    const face = new T.Mesh(new T.PlaneGeometry(0.34, 0.42).translate(0, 0.21, 0), material);
    const eixo = new T.Group();
    face.rotation.x = -0.36;
    face.position.z = 0.15;
    eixo.rotation.y = giro;
    placa.add(eixo.add(face));
  }
  placa.position.set(x, 0.005, z);
  placa.rotation.y = Math.PI - radianos(CENAS.custodia.az);
  return placa;
}

export function criarCerco(cena) {
  const fita = geometriaDaFita();
  const trechos = fita.index.count / 6;
  const postes = criarPostes();
  const placas = PLACAS.map(criarPlaca);
  const grupo = new T.Group().add(...placas, criarFita(fita), postes);
  grupo.visible = false;
  cena.add(grupo);

  return {
    grupo,
    mover(forca, progresso) {
      grupo.visible = forca > 0.01;
      if (!grupo.visible) return;
      placas.forEach((placa, n) => {
        const k = faixa(forca, 0.72, 0.95) * faixa(progresso, 0.06 + n * 0.192, 0.13 + n * 0.192);
        placa.visible = k > 0.01;
        placa.scale.setScalar(Math.max(k, 0.01));
      });
      for (const peca of postes.children) peca.scale.setScalar(Math.max(faixa(forca, 0.72, 0.9), 0.001));
      fita.setDrawRange(0, Math.round(trechos * faixa(forca, 0.86, 1)) * 6);
    },
  };
}
