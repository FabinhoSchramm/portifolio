// Converte a resposta do Overpass (OpenStreetMap, ODbL) em ruas e prédios leves para o mapa do Reverse Geocode.
//   bun tools/mapa.mjs osm.json assets/mapa.json
import { readFileSync, writeFileSync } from "node:fs";

const [, , entrada, saida] = process.argv;

const MARCO = { lat: -25.4297, lon: -49.2719 }; // Praça Tiradentes
const METROS_POR_GRAU = 111320;
const METROS_POR_GRAU_LON = METROS_POR_GRAU * Math.cos((MARCO.lat * Math.PI) / 180);
const METROS_POR_ANDAR = 3.1;
const LARGURA = {
  primary: 13,
  secondary: 12,
  tertiary: 11,
  residential: 9,
  unclassified: 9,
  living_street: 8,
  pedestrian: 8,
};
const LARGURA_PADRAO = 7;

// decímetros a partir do marco: [x1, z1, x2, z2, ...]
const contorno = (geometria) =>
  geometria.flatMap(({ lat, lon }) => [
    Math.round((lon - MARCO.lon) * METROS_POR_GRAU_LON * 10),
    Math.round((lat - MARCO.lat) * -METROS_POR_GRAU * 10),
  ]);

const altura = (tags) =>
  Math.round(parseFloat(tags.height) || (parseFloat(tags["building:levels"]) || 0) * METROS_POR_ANDAR);

const ruas = [];
const predios = [];
for (const { geometry, tags } of JSON.parse(readFileSync(entrada, "utf8")).elements) {
  if (!geometry) continue;
  const pontos = contorno(geometry);
  if (tags.building) predios.push([altura(tags), ...pontos.slice(0, -2)]);
  else if (!tags.leisure && tags.area !== "yes") ruas.push([LARGURA[tags.highway] ?? LARGURA_PADRAO, ...pontos]);
}

writeFileSync(saida, JSON.stringify({ ruas, predios }));
console.log(`${ruas.length} ruas, ${predios.length} prédios`);
