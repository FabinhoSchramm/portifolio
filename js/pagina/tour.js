// Tour com som. A gravação do motor é o relógio: dela saem a velocidade do carro e o avanço da página,
// por isso som, rodas e rolagem andam juntos. Fora do tour a página é muda.
import { fala } from "../comum/idioma.js";
import { limita, mistura } from "../comum/numeros.js";
import { cenas, folha, pagina } from "./rolagem.js";
import { PASSO, TOMADAS } from "./tomadas.js";

// ler: segundos parado na seção. vai: tomada de som que leva até a próxima.
// segue: seção lida com o carro andando, dentro da mesma tomada; le e ate são os segundos dela
// em que terminam a leitura e o trajeto.
const ROTEIRO = {
  inicio: { ler: 4.2, vai: "saida" },
  custodia: { ler: 9, vai: "subida" },
  sigma: { ler: 7.5, vai: "blip" },
  sinapsi: { ler: 8, vai: "longa", ate: 7.6 },
  telemetria: { segue: "longa", le: 15.2, vai: "longa", ate: 19.4 },
  odometro: { segue: "longa", le: 27, vai: "longa" },
  automacao: { ler: 7.5, vai: "noite" },
  geocode: { ler: 7, vai: "curta" },
  trajetoria: { ler: 16, vai: "chegada" },
  contato: { ler: 2.5 },
};
const VOLUME_PARADO = 1.6;
const TECLAS_DE_ROLAGEM = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", "Escape", "Tab"];

const paradas = [...cenas.slice(0, -1), folha, cenas.at(-1)];
const ultima = paradas.length - 1;
const botoes = [...document.querySelectorAll("[data-tour]")];

export const tour = { ativo: false, vel: 0 };

let audio = null;
let gravacao = null;
let abrindo = false;
let saida = null;
let marchaLenta = null;
let tomada = null; // { nome, fonte, inicio }
let etapa = null; // { parada, indo, de, inicio, duracao, percurso }
let ultimaPosicao = null;

function limites(parada) {
  if (parada !== folha) return [parada.ini, parada.fim];
  return [folha.ini, Math.max(folha.ini, folha.fim - pagina.altura)];
}

// Lê uma lista de valores igualmente espaçados numa posição fracionária.
function interpolar(valores, posicao) {
  const k = limita(posicao, 0, valores.length - 1);
  const i = Math.floor(k);
  return mistura(valores[i], valores[Math.min(i + 1, valores.length - 1)], k - i);
}

const velocidadeEm = (segundo) => (tomada ? interpolar(TOMADAS[tomada.nome].vel, segundo / PASSO) : 0);

function tocar([inicio, duracao], { repete = false, entrada = 0.05, volume = 1 } = {}) {
  const agora = audio.currentTime;
  const fonte = audio.createBufferSource();
  const ganho = audio.createGain();
  Object.assign(fonte, { buffer: gravacao, loop: repete, loopStart: inicio, loopEnd: inicio + duracao });
  ganho.gain.setValueAtTime(0, agora);
  ganho.gain.linearRampToValueAtTime(volume, agora + entrada);
  fonte.connect(ganho).connect(saida);
  if (repete) {
    fonte.start(agora, inicio);
  } else {
    ganho.gain.setValueAtTime(volume, agora + duracao - 0.7);
    ganho.gain.linearRampToValueAtTime(0, agora + duracao);
    fonte.start(agora, inicio, duracao);
  }
  return { fonte, ganho };
}

function tocarMarchaLenta() {
  const som = tocar(TOMADAS.lenta, { repete: true, entrada: 0.01, volume: 0 });
  // é quase só grave: realça a parte que caixa de notebook e celular conseguem tocar
  const realce = audio.createBiquadFilter();
  realce.type = "highshelf";
  realce.frequency.value = 200;
  realce.gain.value = 9;
  som.ganho.disconnect();
  som.ganho.connect(realce).connect(saida);
  return som;
}

function volumeDaLenta(volume, tempo) {
  marchaLenta.ganho.gain.setTargetAtTime(volume, audio.currentTime, tempo);
}

function tempoDeLeitura(parada, agora) {
  const { ler = 0, segue, le } = ROTEIRO[parada.nome];
  if (segue && tomada?.nome === segue) return le - (agora - tomada.inicio);
  tomada = null;
  volumeDaLenta(VOLUME_PARADO, 0.35);
  if (parada === folha) return limita((limites(folha)[1] - pagina.y) / 95, 6, 26);
  return segue ? 8 : ler;
}

function ler(indice) {
  const agora = audio.currentTime;
  etapa = { parada: indice, indo: false, de: pagina.y, inicio: agora };
  etapa.duracao = tempoDeLeitura(paradas[indice], agora);
}

function seguirViagem(indice) {
  const agora = audio.currentTime;
  const { vai, segue, le, ate } = ROTEIRO[paradas[indice].nome];
  const [inicio, duracao] = TOMADAS[vai].em;
  if (tomada?.nome !== vai) {
    const pulo = segue ? le : 0; // quem começa por uma seção em movimento pega a tomada no ponto certo
    const som = tocar([inicio + pulo, duracao - pulo], { entrada: pulo ? 0.4 : TOMADAS[vai].entra });
    tomada = { nome: vai, fonte: som.fonte, inicio: agora - pulo };
    volumeDaLenta(0, 0.06);
  }

  const segundo = agora - tomada.inicio;
  etapa = { parada: indice, indo: true, de: pagina.y, inicio: agora, duracao: (ate ?? duracao) - segundo, percurso: [0] };
  for (let t = 0; t < etapa.duracao; t += PASSO) {
    etapa.percurso.push(etapa.percurso.at(-1) + velocidadeEm(segundo + t));
  }
}

function conduzir() {
  const agora = audio.currentTime;
  let avanco = (agora - etapa.inicio) / etapa.duracao;
  if (avanco >= 1) {
    if (etapa.indo) ler(etapa.parada + 1);
    else if (etapa.parada === ultima) return pagina.y; // chegou: marcha lenta até a pessoa rolar ou encerrar
    else seguirViagem(etapa.parada);
    avanco = 0;
  }
  tour.vel = tomada ? velocidadeEm(agora - tomada.inicio) / 3.6 : 0;

  const { parada, indo, de, percurso } = etapa;
  let destino = Math.max(de, limites(paradas[parada])[1]);
  if (indo) {
    destino = limites(paradas[parada + 1])[0];
    avanco = interpolar(percurso, avanco * (percurso.length - 1)) / percurso.at(-1);
  }
  return Math.min(mistura(de, destino, limita(avanco)), pagina.total);
}

function pintarBotoes(texto) {
  for (const botao of botoes) {
    botao.setAttribute("aria-pressed", tour.ativo);
    botao.firstElementChild.textContent = texto;
  }
}

function encerrar() {
  if (!tour.ativo) return;
  const agora = audio.currentTime;
  tour.ativo = false;
  tour.vel = 0;
  ultimaPosicao = null;
  pintarBotoes(fala("Iniciar tour", "Start tour"));
  saida.gain.cancelScheduledValues(agora);
  saida.gain.setTargetAtTime(0, agora, 0.16);
  marchaLenta.fonte.stop(agora + 0.9);
  tomada?.fonte.stop(agora + 0.9);
  tomada = null;
}

async function abrirSom() {
  audio ??= new AudioContext();
  await audio.resume();
  if (gravacao) return;
  const arquivo = await fetch("assets/motor.mp3");
  gravacao = await audio.decodeAudioData(await arquivo.arrayBuffer());
}

async function iniciar() {
  if (abrindo) return;
  abrindo = true;
  try {
    await abrirSom();
  } catch {
    pintarBotoes(fala("Som indisponível", "Sound unavailable"));
    return;
  } finally {
    abrindo = false;
  }

  saida = audio.createGain();
  saida.gain.value = 0.9;
  saida.connect(audio.destination);
  tour.ativo = true;
  tomada = null;
  ultimaPosicao = null;
  pintarBotoes(fala("Encerrar tour", "End tour"));

  if (pagina.y >= cenas.at(-1).ini - pagina.altura * 0.5) {
    scrollTo({ top: 0, behavior: "instant" });
    pagina.y = 0;
  }
  const meio = pagina.y + pagina.altura * 0.5;
  const primeira = Math.max(0, paradas.findLastIndex((parada) => limites(parada)[0] <= meio));

  tocar(TOMADAS.partida, { volume: 0.9 });
  marchaLenta = tocarMarchaLenta();
  ler(primeira);
  marchaLenta.ganho.gain.cancelScheduledValues(0);
  marchaLenta.ganho.gain.setTargetAtTime(VOLUME_PARADO, audio.currentTime + 3, 0.6);
  etapa.duracao = Math.max(etapa.duracao, 4.2); // tempo da partida do motor
}

// Rola a página até onde o carro está. Arrastar a barra de rolagem também encerra o tour.
export function rolarComTour() {
  if (ultimaPosicao !== null && Math.abs(scrollY - ultimaPosicao) > 4) {
    encerrar();
    return;
  }
  pagina.y = conduzir();
  const densidade = devicePixelRatio || 1;
  scrollTo({ top: Math.round(pagina.y * densidade) / densidade, behavior: "instant" });
  ultimaPosicao = scrollY;
}

export function mostrarBotoesDoTour() {
  for (const botao of botoes) botao.hidden = false;
}

for (const botao of botoes) botao.addEventListener("click", () => (tour.ativo ? encerrar() : iniciar()));

// qualquer gesto de rolagem devolve o controle à pessoa
for (const gesto of ["wheel", "touchmove"]) addEventListener(gesto, encerrar, { passive: true });
addEventListener("keydown", (e) => {
  const espacoRola = e.key === " " && !e.target.closest("button");
  if (espacoRola || TECLAS_DE_ROLAGEM.includes(e.key)) encerrar();
});
addEventListener("click", (e) => e.target.closest("a, [data-ficha]") && encerrar(), true);
document.addEventListener("visibilitychange", () => document.hidden && encerrar());
