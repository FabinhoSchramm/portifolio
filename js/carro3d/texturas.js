import * as T from "three";

export const FONTE = "Archivo, Arial, sans-serif";

export function telaPintada(largura, altura, pintar) {
  const tela = document.createElement("canvas");
  tela.width = largura;
  tela.height = altura;
  pintar(tela.getContext("2d"));
  return new T.CanvasTexture(tela);
}

export function telaColorida(largura, altura, pintar) {
  const textura = telaPintada(largura, altura, pintar);
  textura.colorSpace = T.SRGBColorSpace;
  textura.anisotropy = 8;
  return textura;
}

// Clarão das lâmpadas: cai com o quadrado da distância e chega a zero antes da borda.
export const brilho = telaPintada(256, 256, (x) => {
  const imagem = x.createImageData(256, 256);
  for (let j = 0; j < 256; j++) {
    for (let i = 0; i < 256; i++) {
      const r = Math.min(1, Math.hypot(i - 127.5, j - 127.5) / 127.5);
      const queda = Math.min(1, 0.0035 / (r * r + 0.0025)) * (1 - r * r) ** 2;
      const granulado = Math.random() * (1 - r);
      imagem.data.set([255, 255, 255, 255 * queda + granulado], (j * 256 + i) * 4);
    }
  }
  x.putImageData(imagem, 0, 0);
});

export const letrasDoPneu = telaPintada(2048, 64, (x) => {
  x.fillStyle = "#000";
  x.fillRect(0, 0, 2048, 64);
  x.fillStyle = "#fff";
  x.textBaseline = "middle";
  x.textAlign = "center";
  for (const volta of [0, 1024]) {
    x.font = `900 40px ${FONTE}`;
    x.fillText("RALLY  GRAVEL", 300 + volta, 34);
    x.font = `700 24px ${FONTE}`;
    x.fillText("205/65 R15  94T", 760 + volta, 34);
  }
});
letrasDoPneu.wrapS = T.RepeatWrapping;
letrasDoPneu.anisotropy = 8;
