// Orquestra o 3D. Unidades em metros, frente do carro em -z, chão em y = 0.
// O canvas é transparente: a cor da página é o fundo do estúdio.
import * as T from "three";
import { amortece, faixa, limita, mistura } from "../comum/numeros.js";
import { posicionarCamera } from "./camera.js";
import { criarCarro } from "./carro.js";
import { criarAgenda } from "./cenarios/agenda.js";
import { criarCerco } from "./cenarios/cerco.js";
import { criarFrota } from "./cenarios/frota.js";
import { criarMapa } from "./cenarios/mapa.js";
import { criarPista } from "./cenarios/pista.js";
import { CENAS, misturaCenas } from "./cenas.js";
import { criarChao } from "./chao.js";
import { criarEstudio } from "./estudio.js";
import { criarEtiquetas } from "./etiquetas.js";
import { criarLuzes } from "./luzes.js";
import { criarMateriais } from "./materiais.js";
import { criarPonteiro } from "./ponteiro.js";
import { criarReflexo } from "./reflexo.js";
import { U } from "./uniformes.js";

const EM_PE = matchMedia("(max-width: 800px), (max-aspect-ratio: 9/10)"); // a mesma regra do CSS

function criarRenderizador(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  return renderer;
}

export async function criarMundo({ canvas, caixaDeEtiquetas, gigante, nomes, calmo }) {
  const renderer = criarRenderizador(canvas);
  const cena = new T.Scene();
  const camera = new T.PerspectiveCamera(28, 1, 0.5, 160);
  cena.environment = criarEstudio(renderer);

  const materiais = criarMateriais();
  const [carro, contato] = await Promise.all([
    criarCarro(cena, materiais),
    new T.TextureLoader().loadAsync("assets/ao.png"),
  ]);
  const chao = criarChao(cena, contato);
  const luzes = criarLuzes(cena, carro.corpo, materiais);
  const reflexo = criarReflexo({ renderer, cena, camera, carro: carro.grupo, contraluz: luzes.contraluz });
  const pista = criarPista(cena);
  const cerco = criarCerco(cena);
  const agenda = criarAgenda(cena);
  const etiquetas = criarEtiquetas(caixaDeEtiquetas);
  const ponteiro = criarPonteiro(calmo);
  let frota = null;
  let mapa = null;

  const tela = { largura: 1, altura: 1, emPe: false, escala: Math.min(devicePixelRatio, 2) };
  let quadrosPendentes = 3; // desenha mesmo com tudo parado

  function dimensionar() {
    tela.largura = canvas.clientWidth;
    tela.altura = canvas.clientHeight;
    tela.emPe = EM_PE.matches;
    renderer.setPixelRatio(tela.escala);
    renderer.setSize(tela.largura, tela.altura, false);

    const largura = tela.largura * tela.escala;
    const altura = tela.altura * tela.escala;
    reflexo.dimensionar(largura, altura);
    if (tela.emPe) U.livre.value.set(altura * 0.46, altura * 0.62, 1, altura);
    else U.livre.value.set(largura * 0.3, largura * 0.52, 0, altura);
    frota?.ocupar(vagaVisivel());
    quadrosPendentes = 3;
  }

  // vagas que cairiam atrás do texto ficam vazias
  function vagaVisivel() {
    const { emPe } = tela;
    const enquadramento = { ...CENAS.sigma, ...(emPe ? CENAS.sigma.cel : {}) };
    const camera = new T.PerspectiveCamera();
    posicionarCamera(camera, enquadramento, new T.Vector3(...CENAS.sigma.alvo), tela);
    camera.updateMatrixWorld();
    const ponto = new T.Vector3();
    const livre = (x, y, z) => {
      ponto.set(x, y, z).project(camera);
      return ponto.y < 0.84 && (emPe ? ponto.y > 0.14 : ponto.x > -0.16 && ponto.y > -0.8);
    };
    return (vaga) => [-2.4, 0, 2.4].every((dz) => [0, 1.2].every((y) => livre(vaga.x, y, vaga.z + dz)));
  }

  // compila e desenha um pixel do cenário antes da hora, para a primeira aparição não travar a rolagem
  async function aquecer({ grupo }) {
    const outros = cena.children.filter((o) => o !== grupo && !o.isLight && o.visible);
    grupo.visible = true;
    const compilado = renderer.compileAsync(cena, camera);
    grupo.visible = false;
    await compilado;
    await new Promise(requestAnimationFrame);

    for (const o of outros) o.visible = false;
    grupo.visible = true;
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, 1, 1);
    renderer.render(cena, camera);
    renderer.setScissorTest(false);
    grupo.visible = false;
    for (const o of outros) o.visible = true;
    quadrosPendentes = 3;
  }

  async function carregarFrota() {
    const nova = await criarFrota(cena, chao.contato, materiais);
    nova.ocupar(vagaVisivel());
    await aquecer(nova);
    frota = nova;
    quadrosPendentes = 3;
  }

  async function carregarMapa() {
    const novo = await criarMapa(cena);
    await aquecer(novo);
    mapa = novo;
    quadrosPendentes = 3;
  }

  function carregarCenarios() {
    const avisar = (nome) => (erro) => console.warn(`${nome}:`, erro);
    aquecer(cerco).then(() => aquecer(agenda)).catch(avisar("cenários"));
    carregarFrota().catch(avisar("frota"));
    carregarMapa().catch(avisar("mapa"));
  }

  new ResizeObserver(dimensionar).observe(canvas);
  dimensionar();
  setTimeout(carregarCenarios, 60);

  const estados = nomes.map((nome) => CENAS[nome]);
  const corAtual = new T.Color();
  const corSeguinte = new T.Color();
  const alvo = new T.Vector3();
  const alvoSeguinte = new T.Vector3();
  let chegada = calmo ? 1 : 0; // o carro entrando na página
  let montagem = calmo ? 1 : 0; // os cenários, só depois de o carro parar
  let inclinacao = 0;
  let velAnterior = 0;
  let corPintada = "";
  let quadrosLentos = 0;
  let coberto = false;

  function cobrir() {
    chegada = montagem = 1;
    if (!coberto) etiquetas.esconder();
    coberto = true;
  }

  function avancarEntrada(dt) {
    if (chegada < 1) chegada = Math.min(1, chegada + dt / 1.7);
    else if (montagem < 1) montagem = Math.min(1, montagem + dt / 1.8);
  }

  function inclinar({ vel, dt, emTour }) {
    const aceleracao = limita((vel - velAnterior) / dt / (emTour ? 14 : 60), -1, 1);
    velAnterior = vel;
    inclinacao += (aceleracao - inclinacao) * amortece(dt, 7);
  }

  function pintarFundo(a, b, m) {
    corAtual.set(a.cor).lerp(corSeguinte.set(b.cor), m);
    const cor = `#${corAtual.getHexString()}`;
    if (cor !== corPintada) document.documentElement.style.setProperty("--fundo", (corPintada = cor));
  }

  // na automação a luz cai, faróis e lanternas acendem juntos e a energia volta aos poucos
  function aplicarApagao(estado, nome, progresso, m) {
    if (estado.apagao <= 0.01) return;
    const naCena = nome === "automacao";
    const p = naCena ? progresso : 0;
    const piscando = !calmo && p < 0.37 && Math.sin(p * 900) <= 0;
    const acesas = naCena ? Number(p > 0.32 && !piscando) : 1 - m;
    const energia = naCena ? faixa(p, 0.72, 0.95) : 0;
    estado.farol = mistura(estado.farol, acesas, estado.apagao);
    estado.freio = mistura(estado.freio, acesas, estado.apagao);
    estado.amb = mistura(estado.amb, 0.26 + 0.36 * energia, estado.apagao);
    estado.luz = mistura(estado.luz, 0.35 * energia, estado.apagao);
  }

  function reduzirSeLento(dt) {
    if (dt <= 0.028) {
      quadrosLentos = Math.max(0, quadrosLentos - 0.5);
      return;
    }
    if (++quadrosLentos <= 70 || tela.escala <= 1) return;
    tela.escala = Math.max(1, tela.escala * 0.7);
    quadrosLentos = 0;
    dimensionar();
  }

  function desenharQuadro({ lugar, m, dt, agora, passo, vel, emTour }) {
    coberto = false;
    const a = estados[lugar.i];
    const b = estados[lugar.j];
    const nome = nomes[lugar.i];
    const estado = misturaCenas(a, b, m, tela.emPe);
    const progressoDe = (outra) => (nome === outra ? lugar.p : Number(nomes.indexOf(outra) < lugar.i));

    ponteiro.atualizar(dt);
    avancarEntrada(dt);
    inclinar({ vel, dt, emTour });

    const parado =
      !emTour &&
      quadrosPendentes <= 0 &&
      montagem >= 1 &&
      !ponteiro.emMovimento() &&
      Math.abs(passo) <= 1e-5 &&
      Math.abs(inclinacao) <= 0.002 &&
      estado.raio <= 0.02 &&
      (nome !== "automacao" || lugar.p >= 1);
    if (parado) return;
    quadrosPendentes = Math.max(0, quadrosPendentes - 1);

    // em tela em pé, no contato, o carro sobe junto com a página e dá lugar ao texto
    if (tela.emPe && nome === "contato") estado.sy -= lugar.passou;
    // no tour o chão corre em toda cena que não tem cenário próprio
    if (emTour) {
      const vazio = (1 - estado.frota) * (1 - estado.mapa) * (1 - estado.cerco) * (1 - estado.agenda);
      estado.pista = Math.max(estado.pista, faixa(vel, 2, 10) * vazio);
    }

    pintarFundo(a, b, m);
    aplicarApagao(estado, nome, lugar.p, m);
    luzes.acender(estado, corAtual);
    luzes.moverPostes({ passo, vel, luz: estado.luz, mapa: estado.mapa, parados: calmo && !emTour });
    chao.iluminar(estado);

    carro.mover({ chegada, passo, dt, vel, mouse: ponteiro.x, inclinacao });
    carro.varrer(estado.raio, nome === "telemetria" ? faixa(lugar.p, 0.02, 0.62) : null, m);
    chao.seguir(carro.grupo.position.z);
    if (carro.grupo.position.z) renderer.shadowMap.needsUpdate = true;

    U.dir.value.set(limita(-estado.sx / 0.19), tela.largura * tela.escala);
    pista.mover(estado.pista, passo);
    cerco.mover(Math.min(estado.cerco, montagem), progressoDe("custodia"));
    agenda.mover(Math.min(estado.agenda, montagem), progressoDe("sinapsi"));
    frota?.mover(Math.min(estado.frota, montagem));
    mapa?.mover(estado.mapa, nome === "geocode" ? 14 + 22 * faixa(lugar.p, 0, 0.35) : estado.mapa * 14);
    gigante.style.opacity = estado.numero;

    alvo.fromArray(a.alvo).lerp(alvoSeguinte.fromArray(b.alvo), m);
    posicionarCamera(camera, estado, alvo, tela, {
      az: ponteiro.x * 9 + ponteiro.giro,
      el: -ponteiro.y * 4,
      zoom: 1 - 0.06 * Math.sin(m * Math.PI),
    });
    luzes.ofuscar(camera, estado.farol, estado.freio);
    reflexo.desenhar(estado.refl * faixa(chegada, 0.5, 1));
    renderer.render(cena, camera);

    etiquetas.atualizar(camera, tela, {
      nome,
      m,
      vel,
      agora,
      progresso: lugar.p,
      temVaga: (x, z) => !!frota && ((x === 0 && z === 0) || frota.ocupada(x, z)),
    });
    reduzirSeLento(dt);
  }

  // sem esperar para sempre: há placas que nunca avisam que terminaram de compilar
  await Promise.race([renderer.compileAsync(cena, camera), new Promise((pronto) => setTimeout(pronto, 4000))]);

  window.__app = { renderer, pronto: () => !!frota && !!mapa && chegada >= 1 }; // usado nos testes de navegador

  return {
    cruzeiro: (lugar, m) => mistura(estados[lugar.i].cruzeiro ?? 0, estados[lugar.j].cruzeiro ?? 0, m),
    tintaEscura: (lugar, m) => !!estados[m > 0.5 ? lugar.j : lugar.i].tintaEscura,
    quadro: (situacao) => (situacao.coberto ? cobrir() : desenharQuadro(situacao)),
  };
}
