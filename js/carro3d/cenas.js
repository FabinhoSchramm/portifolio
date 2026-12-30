import { mistura } from "../comum/numeros.js";

// Câmera: az 0 olha a frente do carro e 180 a traseira; el é a altura, em graus; dist, em metros.
// sx e sy deslocam o enquadramento, em fração da tela. "cel" troca valores nas telas em pé.
export const CENAS = {
  inicio: {
    cor: "#c8141d",
    az: -36, el: 7, dist: 9.2, fov: 28, alvo: [0, 0.55, 0], sx: 0.13, sy: 0.2,
    luz: 1, amb: 1, refl: 0.3,
    cel: { dist: 9.6, sx: 0, sy: 0.02 },
  },
  custodia: {
    cor: "#10233f",
    az: 42, el: 17, dist: 14.6, fov: 28, alvo: [0, 0.4, 0], sx: 0.195, sy: 0.04,
    luz: 0.9, amb: 0.9, refl: 0.34, cerco: 1,
    cel: { dist: 12.8, sx: 0, sy: -0.255 },
  },
  sigma: {
    cor: "#dfe3e8", tintaEscura: true,
    az: -34, el: 27, dist: 21, fov: 30, alvo: [1.5, 0, 2], sx: 0.2, sy: 0,
    luz: 1, amb: 1.15, frota: 1,
    cel: { dist: 22, sx: 0, sy: -0.2 },
  },
  sinapsi: {
    cor: "#1b7553",
    az: -32, el: 31, dist: 15.5, fov: 30, alvo: [0, 0.2, 0], sx: 0.19, sy: 0.02,
    luz: 1, amb: 1, agenda: 1,
    cel: { dist: 15.6, sx: 0, sy: -0.262 },
  },
  telemetria: {
    cor: "#07343b",
    az: 52, el: 13, dist: 9, fov: 28, alvo: [0, 0.6, 0], sx: -0.19, sy: 0.06,
    luz: 0.5, amb: 0.7, farol: 0.6, refl: 0.42, raio: 1, pista: 1, cruzeiro: 17,
    cel: { dist: 9.4, sx: 0, sy: -0.2 },
  },
  odometro: {
    cor: "#ffc414", tintaEscura: true,
    az: -78, el: 4, dist: 8.6, fov: 28, alvo: [0, 0.62, 0], sx: 0.21, sy: 0.12,
    luz: 1, amb: 1, refl: 0.2, pista: 1, cruzeiro: 17, numero: 1,
    cel: { dist: 10, sx: 0, sy: -0.2 },
  },
  automacao: {
    cor: "#0c0d10",
    az: 24, el: 5, dist: 9, fov: 28, alvo: [0, 0.6, 0], sx: -0.2, sy: 0.06,
    luz: 0, amb: 0.34, farol: 1, apagao: 1, refl: 0.6,
    cel: { dist: 9.4, sx: 0, sy: -0.2 },
  },
  geocode: {
    cor: "#1c45d6",
    az: 212, el: 44, dist: 25, fov: 30, alvo: [0, 0, 0], sx: 0.17, sy: 0,
    luz: 1, amb: 0.95, mapa: 1,
    cel: { dist: 25, sx: 0, sy: -0.2 },
  },
  contato: {
    cor: "#1b1d22",
    az: -26, el: 6, dist: 8.8, fov: 28, alvo: [0, 0.6, 0], sx: 0.2, sy: 0.06,
    luz: 0.62, amb: 0.72, farol: 1, refl: 0.5, freio: 1,
    cel: { dist: 9.4, sx: 0, sy: -0.2 },
  },
};

const CAMERA = ["el", "dist", "fov", "sx", "sy"];
const LUZ = ["luz", "amb", "farol", "freio", "refl", "apagao"];
const CENARIO = ["raio", "frota", "pista", "mapa", "numero", "cerco", "agenda"];
const CAMPOS = [...CAMERA, ...LUZ, ...CENARIO];

export function valor(cena, campo, emPe) {
  return (emPe ? cena.cel[campo] : undefined) ?? cena[campo] ?? 0;
}

export function misturaCenas(a, b, m, emPe) {
  const estado = {};
  for (const campo of CAMPOS) estado[campo] = mistura(valor(a, campo, emPe), valor(b, campo, emPe), m);
  const giro = ((b.az - a.az + 540) % 360) - 180; // pelo lado mais curto
  estado.az = a.az + giro * m;
  return estado;
}
