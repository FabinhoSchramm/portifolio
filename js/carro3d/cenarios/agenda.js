// Agenda da semana do SinaPSI: colunas são dias, linhas são meia hora, e o carro ocupa um exame.
import * as T from "three";
import { fala } from "../../comum/idioma.js";
import { faixa } from "../../comum/numeros.js";
import { foraDoTexto } from "../textoLivre.js";
import { brilho, FONTE, telaColorida } from "../texturas.js";

const CASA = 2.1;
const DIAS = fala(["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"], ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"]);
const HORARIOS = ["09:00", "09:30", "10:00", "10:30", "11:00"];
const DIA_DO_CARRO = 3;
const CORES = { agendado: "#f4f6f5", concluido: "#ffd21f", falta: "#14161a" }; // as da .legenda em cenas.css

const PX = 256;
const TOPO = 128;

const ESMAECE = `(uLivre.z > 0.5
  ? smoothstep(uLivre.w * 0.655, uLivre.w * 0.74, gl_FragCoord.y) * smoothstep(uLivre.w * 0.94, uLivre.w * 0.88, gl_FragCoord.y)
  : smoothstep(mix(uLivre.x, uLivre.y, 0.35), mix(uLivre.x, uLivre.y, 0.95), gl_FragCoord.x))`;

function pintarGrade(x) {
  x.strokeStyle = "rgba(255,255,255,.75)";
  x.lineWidth = 5;
  x.fillStyle = "#fff";
  x.textBaseline = "top";
  x.font = `800 50px ${FONTE}`;
  DIAS.forEach((dia, c) => x.fillText(dia, c * PX + 26, 40));

  x.font = `700 42px ${FONTE}`;
  HORARIOS.forEach((hora, l) => {
    for (let c = 0; c < DIAS.length; c++) {
      if (c === DIA_DO_CARRO && l > 0 && l < 4) continue;
      x.strokeRect(c * PX + 8, l * PX + TOPO + 8, 240, 240);
      x.fillText(hora, c * PX + 28, l * PX + TOPO + 26);
    }
  });

  const esquerda = DIA_DO_CARRO * PX;
  const cima = PX + TOPO;
  x.fillStyle = "rgba(255,255,255,.24)";
  x.fillRect(esquerda + 8, cima + 8, 240, 752);
  x.strokeStyle = x.fillStyle = "#fff";
  x.lineWidth = 12;
  x.strokeRect(esquerda + 12, cima + 12, 232, 744);
  x.fillText(HORARIOS[1], esquerda + 34, cima + 32);
}

function listarFichas() {
  const fichas = [];
  for (const c of [1, 2, 4, 5]) {
    for (let l = 0; l < HORARIOS.length; l++) {
      if ((l * 3 + c * 2) % 7 === 1) continue; // horário vago
      const passado = (l + c * 2) % 4 === 1 ? CORES.falta : CORES.concluido;
      fichas.push({
        x: -(c - DIA_DO_CARRO) * CASA,
        z: -(l - 2) * CASA - 0.24,
        cor: c > DIA_DO_CARRO ? CORES.agendado : passado,
      });
    }
  }
  return fichas;
}

export function criarAgenda(cena) {
  const chao = new T.Mesh(
    new T.PlaneGeometry(CASA * 7, CASA * 5.5).rotateX(-Math.PI / 2).rotateY(Math.PI),
    foraDoTexto(new T.MeshBasicMaterial({ map: telaColorida(PX * 7, PX * 5 + TOPO, pintarGrade), depthWrite: false }), ESMAECE),
  );
  chao.position.set(0, 0.004, CASA * 0.25);
  chao.renderOrder = -3;

  const fichas = listarFichas();
  const blocos = new T.InstancedMesh(
    new T.BoxGeometry(1.6, 0.1, 0.86),
    foraDoTexto(new T.MeshStandardMaterial({ roughness: 0.45 }), ESMAECE),
    fichas.length,
  );
  fichas.forEach((ficha, i) => blocos.setColorAt(i, new T.Color(ficha.cor)));
  blocos.frustumCulled = false;

  const sombras = new T.InstancedMesh(
    new T.PlaneGeometry(2.05, 1.3).rotateX(-Math.PI / 2),
    foraDoTexto(new T.MeshBasicMaterial({ color: "#000", alphaMap: brilho, depthWrite: false, opacity: 0.55 }), ESMAECE),
    fichas.length,
  );
  sombras.frustumCulled = false;
  sombras.renderOrder = -2;

  const grupo = new T.Group().add(chao, blocos, sombras);
  grupo.visible = false;
  cena.add(grupo);
  const molde = new T.Object3D();

  return {
    grupo,
    mover(forca, progresso) {
      grupo.visible = forca > 0.01;
      if (!grupo.visible) return;
      chao.material.opacity = faixa(forca, 0.62, 1);
      fichas.forEach((ficha, i) => {
        const vez = (i / fichas.length) * 0.72;
        const k = faixa(forca, 0.75, 1) * faixa(progresso, 0.04 + vez, 0.14 + vez);
        molde.scale.setScalar(Math.max(k, 0.0001));
        molde.position.set(ficha.x, 0.06 + (1 - k) * 1.1, ficha.z);
        molde.updateMatrix();
        blocos.setMatrixAt(i, molde.matrix);
        molde.position.y = 0.008;
        molde.updateMatrix();
        sombras.setMatrixAt(i, molde.matrix);
      });
      blocos.instanceMatrix.needsUpdate = sombras.instanceMatrix.needsUpdate = true;
    },
  };
}
