import * as T from "three";
import { foraDoTexto } from "../textoLivre.js";

const ESPACO = 5.2;
const RISCOS = 16;

export function criarPista(cena) {
  const material = foraDoTexto(
    new T.MeshBasicMaterial({ color: "#fff", depthWrite: false }),
    `(uLivre.z > 0.5
      ? smoothstep(uLivre.x, uLivre.y, gl_FragCoord.y)
      : 1.0 - uDir.x * smoothstep(0.48, 0.57, gl_FragCoord.x / uDir.y))`,
  );
  const pista = new T.InstancedMesh(new T.PlaneGeometry(0.16, 2.6).rotateX(-Math.PI / 2), material, RISCOS);
  for (let i = 0; i < RISCOS; i++) {
    pista.setMatrixAt(i, new T.Matrix4().makeTranslation(-1.9, 0.004, (i - RISCOS / 2) * ESPACO));
  }
  pista.renderOrder = -3;
  pista.frustumCulled = false;
  pista.visible = false;
  cena.add(pista);

  return {
    mover(forca, passo) {
      pista.visible = forca > 0.01;
      material.opacity = forca;
      if (pista.visible) pista.position.z = (pista.position.z + passo) % ESPACO;
    },
  };
}
