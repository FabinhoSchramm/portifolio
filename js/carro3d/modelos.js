import * as T from "three";
import { GLTFLoader } from "../../vendor/three/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../../vendor/three/libs/meshopt_decoder.module.js";

const leitor = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export async function carregarModelo(arquivo) {
  return (await leitor.loadAsync(arquivo)).scene;
}

function decodificado(atributo) {
  const valores = new Float32Array(atributo.count * 3);
  for (let i = 0; i < atributo.count; i++) {
    valores.set([atributo.getX(i), atributo.getY(i), atributo.getZ(i)], i * 3);
  }
  return new T.BufferAttribute(valores, 3);
}

function oclusao(cor, quantidade) {
  const valores = Float32Array.from({ length: quantidade }, (_, i) => (cor ? cor.getX(i) : 1));
  return new T.BufferAttribute(valores, 1);
}

// Separa o modelo em peças na posição final. Os nomes vêm do Blender como GRUPO__material.
export function separarPecas(raiz) {
  raiz.updateMatrixWorld(true);
  const pecas = [];
  raiz.traverse((o) => {
    if (!o.isMesh) return;
    const { position, normal, color } = o.geometry.attributes;
    const geometria = new T.BufferGeometry()
      .setAttribute("position", decodificado(position))
      .setAttribute("normal", decodificado(normal))
      .setAttribute("oclusao", oclusao(color, position.count))
      .setIndex(o.geometry.index)
      .applyMatrix4(o.matrixWorld);
    const [grupo, material] = (o.name.includes("__") ? o.name : o.parent.name).split("__");
    pecas.push({ geometria, grupo, material: material.replace(/[._]?\d+$/, "") });
  });
  return pecas;
}
