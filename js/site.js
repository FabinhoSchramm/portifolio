// Rolagem, painel, fichas e som. O 3D é opcional: sem WebGL a página continua completa.
import { PASSO, TOMADAS } from "./tomadas.js";
import { ingles, fala } from "./idioma.js";
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const raiz = document.documentElement;
const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
const limita = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (x) => x * x * (3 - 2 * x);

const cenas = $$("[data-cena]").map((el) => ({ el, nome: el.dataset.cena, texto: el.querySelector(".txt"), titulo: el.querySelector("h1"), passos: [...el.querySelectorAll("[data-passos] li")] }));
const folha = $("#trajetoria"), gigante = $("#gigante"), rodape = $(".fim footer");
let altura = 1, total = 1;

function medir() {
  // no celular a barra de endereço muda innerHeight no meio da rolagem; a camada fixa (100lvh) não muda
  altura = $("#fundo").offsetHeight || innerHeight;
  raiz.classList.toggle("baixa", innerWidth <= 800 && cenas[0].texto.offsetHeight <= 740);
  total = Math.max(1, raiz.scrollHeight - altura);
  for (const c of cenas) {
    const topo = c.el.getBoundingClientRect().top + scrollY;
    c.ini = topo;
    c.fim = Math.max(topo, topo + c.el.offsetHeight - altura);
  }
  folha.ini = folha.getBoundingClientRect().top + scrollY;
  folha.fim = folha.ini + folha.offsetHeight;
}

// Onde estamos: cena atual, próxima, mistura entre as duas e progresso dentro de cada uma.
function lugar(y) {
  let i = 0;
  while (i < cenas.length - 1 && y >= cenas[i + 1].ini) i++;
  const a = cenas[i], b = cenas[i + 1] ?? a;
  const mistura = b === a || y <= a.fim ? 0 : limita((y - a.fim) / (b.ini - a.fim));
  return { i, j: b === a ? i : i + 1, mistura, passou: Math.max(0, y - a.ini) / altura, p: a.fim > a.ini ? limita((y - a.ini) / (a.fim - a.ini)) : 0 };
}

// ---- percurso com som: a gravação é o relógio. Ela dita a velocidade do carro e o avanço da página,
// por isso som, rodas e rolagem andam juntos. Fora do percurso a página é muda.
// ler: segundos parado na seção; vai: tomada que leva até a próxima; segue: seção lida com o carro andando, na mesma tomada.
// le e ate: segundo da tomada em que termina a leitura e em que termina o trajeto até a próxima.
const ROTEIRO = {
  inicio: { ler: 4.2, vai: "saida" }, custodia: { ler: 9, vai: "subida" }, sigma: { ler: 7.5, vai: "blip" }, sinapsi: { ler: 8, vai: "longa", ate: 7.6 },
  telemetria: { segue: "longa", le: 15.2, vai: "longa", ate: 19.4 },
  odometro: { segue: "longa", le: 27, vai: "longa" }, automacao: { ler: 7.5, vai: "noite" }, geocode: { ler: 7, vai: "curta" }, trajetoria: { ler: 16, vai: "chegada" }, contato: {},
};
const volta = { ativa: false, vel: 0 };
const paradas = [...cenas.slice(0, -1), { el: folha, nome: "trajetoria" }, cenas.at(-1)];
const limites = (p) => (p.el === folha ? [folha.ini, Math.max(folha.ini, folha.fim - altura)] : [p.ini, p.fim]);

function soar([ini, dur], { laco = false, entra = 0.05, nivel = 1 } = {}) {
  const { ctx } = volta, t = ctx.currentTime, fonte = Object.assign(ctx.createBufferSource(), { buffer: volta.buffer, loop: laco, loopStart: ini, loopEnd: ini + dur }), g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(nivel, t + entra);
  if (!laco) { g.gain.setValueAtTime(nivel, t + dur - 0.7); g.gain.linearRampToValueAtTime(0, t + dur); }
  fonte.connect(g).connect(volta.saida);
  laco ? fonte.start(t, ini) : fonte.start(t, ini, dur);
  return { fonte, g, t0: t };
}
// carro parado: marcha lenta, sempre audível; sai enquanto uma tomada toca
const PARADO = 1.6;
const lenta = (nivel, tempo) => volta.lenta.g.gain.setTargetAtTime(nivel, volta.ctx.currentTime, tempo);

function etapa(n, indo) {
  const nome = paradas[n].nome, r = ROTEIRO[nome], agora = volta.ctx.currentTime;
  Object.assign(volta, { n, indo, de: y, t0: agora });
  if (!indo) {
    volta.dur = r.ler ?? 0;
    if (r.segue && volta.tomada?.nome === r.segue) volta.dur = r.le - (agora - volta.tomada.t0);
    else { volta.tomada = null; if (r.segue) volta.dur = 8; lenta(PARADO, 0.35); }
    if (nome === "trajetoria") volta.dur = limita((limites(paradas[n])[1] - y) / 95, 6, 26);
    if (n === paradas.length - 1) volta.dur = 2.5;
    return;
  }
  const T = TOMADAS[r.vai];
  if (volta.tomada?.nome !== r.vai) {
    // quem começa por uma seção em movimento pega a tomada no ponto certo
    const desde = r.segue ? r.le : 0;
    volta.tomada = { nome: r.vai, ...soar([T.em[0] + desde, T.em[1] - desde], { entra: desde ? 0.4 : T.entra }) };
    volta.tomada.t0 -= desde;
    lenta(0, 0.06);
  }
  const ini = agora - volta.tomada.t0;
  volta.dur = (r.ate ?? T.em[1]) - ini;
  // caminho da página = distância percorrida pelo carro
  volta.soma = [0];
  for (let t = 0; t < volta.dur; t += PASSO) volta.soma.push(volta.soma.at(-1) + velNa(ini + t));
}
function velNa(t) {
  const V = volta.tomada ? TOMADAS[volta.tomada.nome].vel : [0], k = limita(t / PASSO, 0, V.length - 1), i = Math.floor(k);
  return mistura(V[i], V[Math.min(i + 1, V.length - 1)], k - i);
}
const mistura = (a, b, x) => a + (b - a) * x;

// devolve a posição da página neste instante
function conduzir() {
  const agora = volta.ctx.currentTime;
  let x = (agora - volta.t0) / volta.dur;
  if (x >= 1) {
    if (volta.indo) etapa(volta.n + 1, false);
    else if (volta.n === paradas.length - 1) return y; // chegou: fica em marcha lenta até a pessoa rolar ou parar
    else etapa(volta.n, true);
    x = 0;
  }
  volta.vel = volta.tomada ? velNa(agora - volta.tomada.t0) / 3.6 : 0;
  const alvo = volta.indo ? limites(paradas[volta.n + 1])[0] : Math.max(volta.de, limites(paradas[volta.n])[1]);
  if (volta.indo) { const s = volta.soma, k = x * (s.length - 1), i = Math.floor(k); x = mistura(s[i], s[Math.min(i + 1, s.length - 1)], k - i) / s.at(-1); }
  return Math.min(mistura(volta.de, alvo, limita(x)), total);
}
const botoes = $$("[data-volta]");
function pintar(ligado) { for (const b of botoes) { b.setAttribute("aria-pressed", ligado); b.firstElementChild.textContent = ligado ? fala("Encerrar tour", "End tour") : fala("Iniciar tour", "Start tour"); } }
function parar() {
  if (!volta.ativa) return;
  volta.ativa = false; pintar(false);
  const { ctx, saida } = volta, t = ctx.currentTime;
  saida.gain.cancelScheduledValues(t); saida.gain.setTargetAtTime(0, t, 0.16);
  volta.lenta.fonte.stop(t + 0.9); volta.tomada?.fonte.stop(t + 0.9);
  volta.tomada = null; volta.vel = 0;
}
async function iniciarVolta() {
  if (volta.ativa) return parar();
  if (volta.abrindo) return;
  volta.abrindo = true;
  try {
    volta.ctx ??= new AudioContext();
    await volta.ctx.resume();
    volta.buffer ??= await volta.ctx.decodeAudioData(await (await fetch("assets/motor.mp3")).arrayBuffer());
  } catch { for (const b of botoes) { b.firstElementChild.textContent = fala("Som indisponível", "Sound unavailable"); } return; } finally { volta.abrindo = false; }
  volta.saida = volta.ctx.createGain(); volta.saida.gain.value = 0.9; volta.saida.connect(volta.ctx.destination);
  volta.ativa = true; volta.tomada = null; pintar(true);
  if (y >= cenas.at(-1).ini - altura * 0.5) { scrollTo({ top: 0, behavior: "instant" }); y = 0; }
  const n = Math.max(0, paradas.findLastIndex((p) => limites(p)[0] <= y + altura * 0.5));
  soar(TOMADAS.partida, { nivel: 0.9 });
  volta.lenta = soar(TOMADAS.lenta, { laco: true, entra: 0.01, nivel: 0 });
  // a lenta é quase só grave: realça a parte que caixa de notebook e celular conseguem tocar
  const realce = Object.assign(volta.ctx.createBiquadFilter(), { type: "highshelf" });
  realce.frequency.value = 200; realce.gain.value = 9;
  volta.lenta.g.disconnect(); volta.lenta.g.connect(realce).connect(volta.saida);
  etapa(n, false);
  volta.lenta.g.gain.cancelScheduledValues(0); volta.lenta.g.gain.setTargetAtTime(PARADO, volta.ctx.currentTime + 3, 0.6);
  volta.dur = Math.max(volta.dur, 4.2);
}
for (const b of botoes) b.addEventListener("click", iniciarVolta);
// qualquer gesto de rolagem devolve o controle à pessoa
for (const e of ["wheel", "touchmove"]) addEventListener(e, parar, { passive: true });
addEventListener("keydown", (e) => { if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", "Escape", "Tab"].includes(e.key) || (e.key === " " && !e.target.closest("button"))) parar(); });
addEventListener("click", (e) => { if (e.target.closest("a, [data-ficha]")) parar(); }, true);
document.addEventListener("visibilitychange", () => { if (document.hidden) parar(); });

// ---- fichas
for (const b of $$("[data-ficha]")) b.addEventListener("click", () => { const d = document.getElementById(b.dataset.ficha); d.showModal(); d.scrollTop = 0; });
for (const d of $$("dialog")) d.addEventListener("click", (e) => { if (e.target === d && e.clientX < d.getBoundingClientRect().left) d.close(); });
$("#copiar").addEventListener("click", async (e) => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText("fabio.schramm.filho@gmail.com"); b.textContent = fala("Copiado", "Copied"); } catch { b.textContent = fala("Selecione e copie ao lado", "Select and copy it"); }
  setTimeout(() => (b.textContent = fala("Copiar", "Copy")), 2200);
});

// troca de idioma mantém a seção em que a pessoa está
$("#idioma").addEventListener("click", (e) => {
  const aqui = y >= folha.ini - altura / 2 && y < folha.fim - altura / 2 ? "trajetoria" : cenas.findLast((c) => c.ini <= y + altura / 2)?.nome;
  e.currentTarget.href = e.currentTarget.getAttribute("href").split("#")[0] + (aqui && aqui !== "inicio" ? "#" + aqui : "");
});

// ---- laço principal
let mundo = null, y = scrollY, rodado = 0, vel = 0, ultimo = 0, claro = null, naFolha = null;
const METRO = 0.022; // metros por pixel de rolagem

function quadro(agora) {
  requestAnimationFrame(quadro);
  const dt = limita((agora - ultimo) / 1000, 0.001, 0.05);
  ultimo = agora;
  const antes = y;
  if (volta.ativa) {
    // a barra de rolagem arrastada também encerra o percurso
    if (volta.posto !== undefined && Math.abs(scrollY - volta.posto) > 4) parar();
    else { y = conduzir(); const px = devicePixelRatio || 1; scrollTo({ top: Math.round(y * px) / px, behavior: "instant" }); volta.posto = scrollY; }
  }
  if (!volta.ativa) { volta.posto = undefined; y = calmo || Math.abs(scrollY - y) < 0.4 ? scrollY : y + (scrollY - y) * (1 - Math.exp(-dt * 11)); }
  const l = lugar(y), m = suave(limita((l.mistura - 0.2) / 0.6));
  const cruzeiro = mundo && !calmo ? mundo.cruzeiro(l, m) : 0;
  const passo = volta.ativa ? volta.vel * dt : Math.min(Math.abs(y - antes) * METRO, 60 * dt) * Math.sign(y - antes) + cruzeiro * dt;
  rodado += Math.abs(passo);
  vel = volta.ativa ? mistura(vel, volta.vel, 1 - Math.exp(-dt * 20)) : vel + (Math.abs(passo) / dt - vel) * (1 - Math.exp(-dt * 6));

  for (let k = 0; k < cenas.length; k++) {
    const c = cenas[k];
    // o texto some no começo da passagem e o próximo só entra no fim dela
    const o = k === l.i ? 1 - limita(l.mistura / 0.38) : k === l.j ? limita((l.mistura - 0.62) / 0.38) : 0;
    if (c.o !== o) {
      c.o = o;
      c.texto.style.opacity = o;
      c.texto.style.visibility = o ? "" : "hidden";
      if (c.titulo) { c.titulo.style.opacity = o; c.titulo.style.transform = `translateY(${(o - 1) * 60}px)`; }
    }
    if (k === l.i && c.passos.length) c.passos.forEach((li, n) => li.classList.toggle("ok", l.p > 0.08 + (n * 0.96) / c.passos.length));
  }

  const coberto = y >= folha.ini && y + altura <= folha.fim;
  const topoClaro = y + 40 >= folha.ini && y + 40 < folha.fim;
  if (topoClaro !== naFolha) document.body.classList.toggle("na-folha", (naFolha = topoClaro));
  document.body.classList.toggle("no-fim", y + altura > total + altura - rodape.offsetHeight + 30 || (raiz.classList.contains("baixa") && y > cenas.at(-1).ini - altura * 0.4)); // tela baixa: o e-mail fica na altura do painel
  const tinta = topoClaro || (mundo && mundo.tintaEscura(l, m)) ? "#14161a" : "#fff";
  if (tinta !== claro) raiz.style.setProperty("--tinta", (claro = tinta));

  if (mundo) {
    $("#vel").textContent = Math.round(vel * 3.6);
    $("#odo").textContent = (rodado / 1000).toFixed(3).replace(".", ingles ? "." : ",");
    $("#agulha").style.left = (limita(y / total) * 100).toFixed(2) + "%";
    gigante.textContent = String(Math.floor(rodado)).padStart(6, "0");
    mundo.quadro({ l, m, dt, agora: agora / 1000, passo, vel, coberto, gigante, volta: volta.ativa });
  }
}

window.__volta = volta;
medir();
new ResizeObserver(medir).observe(document.body);
addEventListener("resize", medir);

async function iniciar3D() {
  try {
    const { criarMundo } = await import("./carro3d.js");
    mundo = await criarMundo({ tela: $("#gl"), etiquetas: $("#etiquetas"), nomes: cenas.map((c) => c.nome), calmo });
    raiz.classList.add("gl");
    $("#painel").hidden = false;
    for (const b of botoes) b.hidden = false; // vale também com movimento reduzido: só anda se a pessoa pedir
    medir();
    // a altura das cenas muda com o 3D ligado: volta para o destino do link
    if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
    y = scrollY;
  } catch (e) {
    console.warn("3D desligado:", e);
  }
}
iniciar3D();
requestAnimationFrame(quadro);
