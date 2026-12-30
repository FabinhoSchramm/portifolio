import * as T from "three";

// Compartilhados pelos shaders; quem escreve neles é o laço de mundo.js.
export const U = {
  varre: { value: -9 }, // posição z do corte do raio X
  lataria: { value: new T.Color("#b3070f") },
  piso: { value: new T.Color() },
  vidro: { value: 0.8 },
  farol: { value: 0 },
  lanterna: { value: 0 },
  onda: { value: 0 },
  mapa: { value: 0 },
  livre: { value: new T.Vector4() }, // área sem texto: início e fim do esmaecimento, tela em pé (0 ou 1), altura em pixels
  dir: { value: new T.Vector2() }, // texto à direita (0 a 1), largura em pixels
};
