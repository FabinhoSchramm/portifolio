import * as T from "three";
import { faixa } from "../comum/numeros.js";
import { telaPintada } from "./texturas.js";

// [largura, altura, x, y, z, força]
const CAIXAS_DE_LUZ = [
  [6, 18, 0, 9, 0, 7.5],
  [15, 3.4, -10, 4.4, -1, 7],
  [15, 3, 10, 4, -1, 5],
  [11, 2.6, 0, 3.4, -12, 5],
  [11, 2.8, 0, 4, 12, 5],
  [1.2, 6, -9, 3, 9, 6],
  [1.2, 6, 9, 3, 9, 6],
];

// Apaga nas bordas: o reflexo na lataria vira um degradê em vez de um recorte branco.
function texturaMacia() {
  return telaPintada(128, 128, (x) => {
    const imagem = x.createImageData(128, 128);
    for (let i = 0; i < 128 * 128; i++) {
      const u = Math.abs((i % 128) / 63.5 - 1);
      const v = Math.abs(Math.floor(i / 128) / 63.5 - 1);
      const k = 255 * (1 - faixa(u, 0.8, 1)) * (1 - faixa(v, 0.55, 1)) * (0.72 + 0.28 * (1 - v));
      imagem.data.set([k, k, k, 255], i * 4);
    }
    x.putImageData(imagem, 0, 0);
  });
}

export function criarEstudio(renderer) {
  const cena = new T.Scene();
  cena.background = new T.Color(0.085, 0.088, 0.095);

  const map = texturaMacia();
  for (const [largura, altura, x, y, z, forca] of CAIXAS_DE_LUZ) {
    const caixa = new T.Mesh(
      new T.PlaneGeometry(largura, altura),
      new T.MeshBasicMaterial({
        map,
        color: new T.Color(forca, forca, forca * 1.04),
        side: T.DoubleSide,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    caixa.position.set(x, y, z);
    caixa.lookAt(0, 0.5, 0);
    cena.add(caixa);
  }

  const chao = new T.Mesh(
    new T.CircleGeometry(30, 24),
    new T.MeshBasicMaterial({ color: new T.Color(0.07, 0.07, 0.07) }),
  );
  chao.rotation.x = -Math.PI / 2;
  chao.position.y = -0.4;
  cena.add(chao);

  const gerador = new T.PMREMGenerator(renderer);
  const alvo = gerador.fromScene(cena, 0.004, 0.1, 100, { size: 512 });
  gerador.dispose();
  return alvo.texture;
}
