// Pátio do S.I.G.M.A: os outros carros entram em fila, e a pista à frente do nosso fica vazia.
import * as T from "three";
import { faixa } from "../../comum/numeros.js";
import { carregarModelo, separarPecas } from "../modelos.js";

const LARGURA = 2.75;
const COMPRIMENTO = 6.1;
const FILAS = [-2, -1, 0, 1, 2, 3];
const COLUNAS = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
const CORES = ["#e9eaec", "#e9eaec", "#30343a", "#8b929b", "#e9eaec", "#4b5158"].map((c) => new T.Color(c));

function listarVagas() {
  const vagas = [];
  for (const fila of FILAS) {
    for (const coluna of COLUNAS) {
      if (coluna === 0 && fila <= 0) continue;
      vagas.push({
        x: coluna * LARGURA,
        z: fila * COMPRIMENTO,
        atraso: 0.3 + (fila + 2) * 0.05 + (((coluna + 4) * 2) % 3) * 0.04,
        cor: CORES[(vagas.length * 5 + 2) % CORES.length],
      });
    }
  }
  return vagas;
}

function criarRiscos() {
  const riscos = new T.InstancedMesh(
    new T.PlaneGeometry(0.09, 5).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: "#fff", transparent: true, depthWrite: false }),
    FILAS.length * (COLUNAS.length + 1),
  );
  const matriz = new T.Matrix4();
  let n = 0;
  for (const fila of FILAS) {
    for (const coluna of [...COLUNAS, 5]) {
      riscos.setMatrixAt(n++, matriz.makeTranslation((coluna - 0.5) * LARGURA, 0.003, fila * COMPRIMENTO));
    }
  }
  riscos.renderOrder = -3;
  riscos.frustumCulled = false;
  return riscos;
}

export async function criarFrota(cena, contato, materiais) {
  const pecas = separarPecas(await carregarModelo("assets/frota.glb"));
  const vagas = listarVagas();
  let usadas = vagas;

  const simples = {
    paint: new T.MeshPhysicalMaterial({ roughness: 0.4, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 }),
    glass: new T.MeshStandardMaterial({ color: "#101518", roughness: 0.05, metalness: 0.3 }),
    trim: new T.MeshStandardMaterial({ color: "#111214", roughness: 0.5 }),
    bronze: materiais.steel,
  };
  const instanciar = (geometria, material) => {
    const malha = new T.InstancedMesh(geometria, material, vagas.length);
    malha.frustumCulled = false;
    return malha;
  };
  const partes = pecas.map((p) => instanciar(p.geometria, simples[p.material] ?? materiais[p.material] ?? simples.trim));
  const pintadas = partes.filter((_, i) => pecas[i].material === "paint");
  for (const malha of pintadas) vagas.forEach((vaga, i) => malha.setColorAt(i, vaga.cor));
  partes.push(instanciar(contato.geometry, contato.material));

  const riscos = criarRiscos();
  const grupo = new T.Group().add(...partes, riscos);
  grupo.visible = false;
  cena.add(grupo);
  const matriz = new T.Matrix4();

  return {
    grupo,
    ocupada: (x, z) => usadas.some((vaga) => vaga.x === x && vaga.z === z),
    ocupar(cabe) {
      usadas = vagas.filter(cabe);
      for (const malha of partes) malha.count = usadas.length;
      for (const malha of pintadas) {
        usadas.forEach((vaga, i) => malha.setColorAt(i, vaga.cor));
        malha.instanceColor.needsUpdate = true;
      }
    },
    mover(forca) {
      grupo.visible = forca > 0.01;
      if (!grupo.visible) return;
      usadas.forEach((vaga, i) => {
        const k = faixa(forca, vaga.atraso, vaga.atraso + 0.37);
        if (k) matriz.makeTranslation(vaga.x, 0, vaga.z + (1 - k) * 42);
        else matriz.makeScale(0, 0, 0);
        for (const malha of partes) malha.setMatrixAt(i, matriz);
      });
      for (const malha of partes) malha.instanceMatrix.needsUpdate = true;
      riscos.material.opacity = forca;
    },
  };
}
