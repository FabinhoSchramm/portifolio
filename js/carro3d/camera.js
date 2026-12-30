import { limita, radianos } from "../comum/numeros.js";

export function posicionarCamera(camera, enquadramento, alvo, tela, { az = 0, el = 0, zoom = 1 } = {}) {
  const { largura, altura, emPe } = tela;
  const proporcao = largura / altura;
  const giro = radianos(enquadramento.az + az);
  const subida = radianos(limita(enquadramento.el + el, 1.5, 80));
  const recuo = emPe ? Math.max(1.35, 1.08 / proporcao) : Math.max(1, 1.5 / proporcao);

  camera.position
    .set(Math.sin(giro) * Math.cos(subida), Math.sin(subida), -Math.cos(giro) * Math.cos(subida))
    .multiplyScalar(enquadramento.dist * recuo * zoom)
    .add(alvo);
  camera.fov = enquadramento.fov;
  camera.aspect = proporcao;
  camera.lookAt(alvo);
  camera.setViewOffset(largura, altura, -enquadramento.sx * largura, -enquadramento.sy * altura, largura, altura);
}
