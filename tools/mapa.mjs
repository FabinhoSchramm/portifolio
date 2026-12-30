// Converte a resposta do Overpass (OpenStreetMap, ODbL) em ruas e prédios leves. Unidade: decímetros a partir do marco.
// bun tools/mapa.mjs osm.json assets/mapa.json
import { readFileSync, writeFileSync } from "node:fs";
const LAT = -25.4297, LON = -49.2719, KY = 111320, KX = KY * Math.cos((LAT * Math.PI) / 180);
const WIDE = { primary: 13, secondary: 12, tertiary: 11, residential: 9, living_street: 8, pedestrian: 8, unclassified: 9 };
const xy = (g) => g.flatMap((p) => [Math.round((p.lon - LON) * KX * 10), Math.round((p.lat - LAT) * -KY * 10)]);
const ruas = [], predios = [], pracas = [];
for (const e of JSON.parse(readFileSync(process.argv[2], "utf8")).elements) {
  if (!e.geometry) continue;
  const t = e.tags, p = xy(e.geometry);
  if (t.building) predios.push([Math.round(parseFloat(t.height) || (parseFloat(t["building:levels"]) || 0) * 3.1), ...p.slice(0, -2)]);
  else if (t.leisure) pracas.push(p.slice(0, -2));
  else if (t.area !== "yes") ruas.push([WIDE[t.highway] ?? 7, ...p]);
}
writeFileSync(process.argv[3], JSON.stringify({ ruas, predios, pracas }));
console.log(ruas.length, "ruas", predios.length, "prédios", predios.filter((p) => p[0]).length, "com altura");
