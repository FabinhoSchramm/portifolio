import * as T from "three";
import { faixa, limita, mistura, radianos } from "../comum/numeros.js";
import { brilho } from "./texturas.js";
import { U } from "./uniformes.js";

function criarSol() {
  const sol = new T.DirectionalLight("#fff4e6", 2.6);
  sol.position.set(-5, 9, -3.5);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  sol.shadow.radius = 5;
  sol.shadow.normalBias = 0.02;
  sol.shadow.bias = -0.0004;
  Object.assign(sol.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 1, far: 22 });
  return sol;
}

function criarHalo(x, y, z, cor, tamanho) {
  const halo = new T.Sprite(
    new T.SpriteMaterial({
      map: brilho,
      color: cor,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: T.AdditiveBlending,
      opacity: 0,
    }),
  );
  halo.position.set(x, y, z);
  halo.scale.setScalar(tamanho);
  halo.renderOrder = 5;
  return halo;
}

export function criarLuzes(cena, corpo, materiais) {
  const sol = criarSol();
  const contraluz = new T.DirectionalLight("#dfe9ff", 0);
  cena.add(sol, contraluz, contraluz.target);

  const farois = [];
  const lanternas = [];
  for (const lado of [-1, 1]) {
    farois.push(criarHalo(lado * 0.51, 0.617, -1.948, "#fff1da", 1.5));
    lanternas.push(criarHalo(lado * 0.52, 0.772, 1.959, "#ff140a", 0.55));
    lanternas.push(criarHalo(lado * 0.63, 0.755, 1.919, "#ff140a", 0.55));
  }
  corpo.add(...farois, ...lanternas);

  const postes = [0, 1, 2].map((i) => {
    const luz = new T.PointLight("#ffe2b8", 0, 11, 2);
    cena.add(luz);
    return { luz, lado: i % 2 ? 1 : -1, z: i * 6 };
  });
  let andou = 0;
  const direcao = new T.Vector3();

  return {
    contraluz,
    acender({ luz, amb, farol, freio, frota, mapa, apagao, az }, corDoChao) {
      cena.environmentIntensity = amb * 0.95;
      sol.intensity = 2.6 * luz;
      materiais.headlights.emissiveIntensity = farol * 14;
      materiais.taillights.emissiveIntensity = Math.max(farol, freio) * 5;
      materiais.brakelights.emissiveIntensity = freio * 9;
      U.piso.value.copy(corDoChao).multiplyScalar(0.25 + 0.75 * luz);
      U.vidro.value = mistura(0.04, 0.72, luz * luz);
      U.farol.value = farol;
      U.lanterna.value = Math.max(farol * 0.35, freio);

      // sempre do lado oposto à câmera, para recortar a silhueta
      const seno = Math.sin(radianos(az));
      const cosseno = Math.cos(radianos(az));
      contraluz.position.set(-seno * 6 + cosseno * 2.5, 3.2, cosseno * 6 + seno * 2.5);
      contraluz.intensity = mistura(0.7, 2.4, apagao) * (1 - 0.6 * frota) * (1 - mapa);
    },
    // luminárias que passam por cima enquanto o carro anda
    moverPostes({ passo, vel, luz, mapa, parados }) {
      andou += Math.abs(passo);
      const forca = parados ? 0 : mistura(22, 75, limita(1 - luz)) * faixa(vel, 4, 16) * (1 - mapa);
      for (const poste of postes) {
        const z = ((andou * 0.45 + poste.z) % 18) - 9;
        poste.luz.position.set(poste.lado * 2.3, 3, z);
        poste.luz.intensity = forca * faixa(9 - Math.abs(z), 0, 4);
      }
    },
    // o clarão só aparece para quem está na frente da lente; de lado sobra a luz dentro do farol
    ofuscar(camera, farol, freio) {
      const frente = (halo) => {
        halo.getWorldPosition(direcao);
        return direcao.sub(camera.position).normalize().z;
      };
      for (const halo of farois) halo.material.opacity = farol * 0.8 * faixa(frente(halo), 0.25, 0.85);
      for (const halo of lanternas) halo.material.opacity = freio * 0.45 * faixa(-frente(halo), 0.25, 0.85);
      for (const halo of [...farois, ...lanternas]) halo.visible = halo.material.opacity > 0.01;
    },
  };
}
