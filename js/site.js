// Laço principal da página. O 3D é opcional: sem WebGL o conteúdo continua completo.
import { ingles } from "./comum/idioma.js";
import { amortece, limita, mistura, suave } from "./comum/numeros.js";
import "./pagina/botoes.js";
import { cenas, folha, localizar, medir, pagina } from "./pagina/rolagem.js";
import { mostrarBotoesDoTour, rolarComTour, tour } from "./pagina/tour.js";

const METROS_POR_PIXEL = 0.022;
const VELOCIDADE_MAXIMA = 60; // m/s, para a rolagem brusca não fazer a roda saltar

const $ = (seletor) => document.querySelector(seletor);
const raiz = document.documentElement;
const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
const painel = { raiz: $("#painel"), velocidade: $("#vel"), distancia: $("#odo"), agulha: $("#agulha") };
const gigante = $("#gigante");
const rodape = $(".fim footer");

let mundo = null;
let ultimoQuadro = 0;
let rodado = 0;
let vel = 0;
let tinta = "";

function rolar(dt) {
  if (tour.ativo) rolarComTour();
  if (tour.ativo) return;
  const falta = scrollY - pagina.y;
  pagina.y = calmo || Math.abs(falta) < 0.4 ? scrollY : pagina.y + falta * amortece(dt, 11);
}

function andar(deslocamento, cruzeiro, dt) {
  const rolagem = Math.min(Math.abs(deslocamento) * METROS_POR_PIXEL, VELOCIDADE_MAXIMA * dt) * Math.sign(deslocamento);
  const passo = tour.ativo ? tour.vel * dt : rolagem + cruzeiro * dt;
  const alvo = tour.ativo ? tour.vel : Math.abs(passo) / dt;
  vel = mistura(vel, alvo, amortece(dt, tour.ativo ? 20 : 6));
  rodado += Math.abs(passo);
  return passo;
}

// o texto some no começo da passagem e o próximo só entra no fim dela
function opacidadeDoTexto(indice, lugar) {
  if (indice === lugar.i) return 1 - limita(lugar.mistura / 0.38);
  if (indice === lugar.j) return limita((lugar.mistura - 0.62) / 0.38);
  return 0;
}

function atualizarTextos(lugar) {
  cenas.forEach((cena, indice) => {
    const opacidade = opacidadeDoTexto(indice, lugar);
    if (cena.opacidade === opacidade) return;
    cena.opacidade = opacidade;
    cena.texto.style.opacity = opacidade;
    cena.texto.style.visibility = opacidade ? "" : "hidden";
    if (!cena.titulo) return;
    cena.titulo.style.opacity = opacidade;
    cena.titulo.style.transform = `translateY(${(opacidade - 1) * 60}px)`;
  });
  const { passos } = cenas[lugar.i];
  passos.forEach((passo, n) => passo.classList.toggle("ok", lugar.p > 0.08 + (n * 0.96) / passos.length));
}

function atualizarCores(lugar, m) {
  const { y, altura, total } = pagina;
  const topoNaFolha = y + 40 >= folha.ini && y + 40 < folha.fim;
  const sobreRodape = y > total - rodape.offsetHeight + 30;
  const sobreEmail = raiz.classList.contains("baixa") && y > cenas.at(-1).ini - altura * 0.4;
  document.body.classList.toggle("na-folha", topoNaFolha);
  document.body.classList.toggle("no-fim", sobreRodape || sobreEmail);

  const nova = topoNaFolha || mundo?.tintaEscura(lugar, m) ? "#14161a" : "#fff";
  if (nova !== tinta) raiz.style.setProperty("--tinta", (tinta = nova));
}

function atualizarPainel() {
  painel.velocidade.textContent = Math.round(vel * 3.6);
  painel.distancia.textContent = (rodado / 1000).toFixed(3).replace(".", ingles ? "." : ",");
  painel.agulha.style.left = `${(limita(pagina.y / pagina.total) * 100).toFixed(2)}%`;
  gigante.textContent = String(Math.floor(rodado)).padStart(6, "0");
}

function quadro(agora) {
  requestAnimationFrame(quadro);
  const dt = limita((agora - ultimoQuadro) / 1000, 0.001, 0.05);
  ultimoQuadro = agora;

  const antes = pagina.y;
  rolar(dt);
  const { y, altura } = pagina;
  const lugar = localizar(y);
  const m = suave(limita((lugar.mistura - 0.2) / 0.6));
  const cruzeiro = mundo && !calmo ? mundo.cruzeiro(lugar, m) : 0;
  const passo = andar(y - antes, cruzeiro, dt);

  atualizarTextos(lugar);
  atualizarCores(lugar, m);
  if (!mundo) return;
  atualizarPainel();
  mundo.quadro({
    lugar,
    m,
    dt,
    passo,
    vel,
    agora: agora / 1000,
    emTour: tour.ativo,
    coberto: y >= folha.ini && y + altura <= folha.fim,
  });
}

async function iniciar3D() {
  try {
    const { criarMundo } = await import("./carro3d/mundo.js");
    mundo = await criarMundo({
      canvas: $("#gl"),
      caixaDeEtiquetas: $("#etiquetas"),
      gigante,
      nomes: cenas.map((cena) => cena.nome),
      calmo,
    });
  } catch (erro) {
    console.warn("3D desligado:", erro);
    return;
  }
  raiz.classList.add("gl");
  painel.raiz.hidden = false;
  mostrarBotoesDoTour();
  medir();
  // a altura das cenas muda com o 3D ligado: volta para o destino do link
  if (location.hash.length > 1) {
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
  }
  pagina.y = scrollY;
}

iniciar3D();
requestAnimationFrame(quadro);
