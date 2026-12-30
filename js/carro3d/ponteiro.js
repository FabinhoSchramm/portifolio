import { amortece } from "../comum/numeros.js";

// O mouse inclina a câmera de leve; arrastar no fundo gira o carro, que volta sozinho.
export function criarPonteiro(calmo) {
  const mouse = { x: 0, y: 0 };
  const ponteiro = { x: 0, y: 0, giro: 0 };
  let arrasto = null;

  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    if (!calmo) {
      mouse.x = e.clientX / innerWidth - 0.5;
      mouse.y = e.clientY / innerHeight - 0.5;
    }
    if (arrasto) ponteiro.giro = arrasto.giro + (e.clientX - arrasto.x) * 0.35;
  });
  addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || !e.target.matches?.(".txt, .cena, main")) return;
    arrasto = { x: e.clientX, giro: ponteiro.giro };
    e.preventDefault();
  });
  addEventListener("pointerup", () => (arrasto = null));

  return Object.assign(ponteiro, {
    atualizar(dt) {
      ponteiro.x += (mouse.x - ponteiro.x) * amortece(dt, 5);
      ponteiro.y += (mouse.y - ponteiro.y) * amortece(dt, 5);
      if (arrasto || !ponteiro.giro) return;
      ponteiro.giro *= Math.exp(-dt * 2.2);
      if (Math.abs(ponteiro.giro) < 0.05) ponteiro.giro = 0;
    },
    emMovimento: () =>
      !!arrasto || ponteiro.giro !== 0 || Math.abs(mouse.x - ponteiro.x) + Math.abs(mouse.y - ponteiro.y) > 0.002,
  });
}
