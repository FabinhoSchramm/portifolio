import * as T from "three";
import { vestir } from "./superficie.js";

const fisico = (opcoes) => new T.MeshPhysicalMaterial(opcoes);
const padrao = (opcoes) => new T.MeshStandardMaterial(opcoes);
const VIDRO = { transparent: true, depthWrite: false, roughness: 0.02, metalness: 0 };

// As chaves são os nomes dos materiais dentro de car.glb.
export function criarMateriais() {
  return {
    paint: vestir(fisico({ roughness: 0.34, metalness: 0.72, clearcoat: 1, clearcoatRoughness: 0.02 }), { pintura: true, corte: true }),
    trim: vestir(padrao({ color: "#111214", roughness: 0.55 }), { corte: true, tipo: "plastico" }),
    glass: vestir(fisico({ ...VIDRO, color: "#0a0f10", opacity: 0.5 }), { corte: true, tipo: "vidro" }),
    decal: vestir(padrao({ color: "#e8e2d3", roughness: 0.4 }), { corte: true }),

    rubber: vestir(padrao({ color: "#17181a", roughness: 0.82 }), { tipo: "borracha" }),
    bronze: vestir(padrao({ color: "#a8742f", roughness: 0.3, metalness: 1 }), { tipo: "metal" }),
    steel: vestir(padrao({ color: "#c4c4c6", roughness: 0.3, metalness: 1 })),
    iron: vestir(padrao({ color: "#6d6a68", roughness: 0.5, metalness: 0.9 })),
    tip: vestir(padrao({ color: "#b9b9bd", roughness: 0.25, metalness: 1 })),

    reflector: vestir(padrao({ color: "#f0f0f2", roughness: 0.12, metalness: 1 }), { optica: 1 }),
    lens: vestir(fisico({ ...VIDRO, color: "#ffffff", opacity: 0.16, envMapIntensity: 1.6 }), { optica: 0.6 }),
    housing: vestir(padrao({ color: "#1d1e20", roughness: 0.4 }), { optica: 0.25 }),
    redglass: vestir(fisico({ ...VIDRO, color: "#3a0003", opacity: 0.74, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 }), { tipo: "lanterna" }),
    amber: fisico({ ...VIDRO, color: "#ff7a0a", opacity: 0.8 }),
    tailinner: vestir(padrao({ color: "#8c7c7c", roughness: 0.35, metalness: 0.5 })),
    headlights: vestir(padrao({ color: "#fff", emissive: "#fff0d6", emissiveIntensity: 0 })),
    taillights: vestir(padrao({ color: "#a33", emissive: "#ff1408", emissiveIntensity: 0 })),
    brakelights: vestir(padrao({ color: "#a33", emissive: "#ff1408", emissiveIntensity: 0 })),

    dash: vestir(padrao({ color: "#17181a", roughness: 0.62 }), { tipo: "plastico" }),
    cloth: vestir(padrao({ color: "#24252b", roughness: 0.92 }), { tipo: "tecido" }),
    strap: vestir(padrao({ color: "#b3070f", roughness: 0.6 })),
  };
}
