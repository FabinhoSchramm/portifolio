import * as T from "three";

const DESFOCADO = `
  uniform sampler2D t; uniform float f; uniform vec2 tam;
  varying vec3 w;
  void main(){
    vec2 u = gl_FragCoord.xy / tam;
    u.y = 1.0 - u.y;
    vec4 c = vec4(0.0);
    float s = 0.0;
    for (int i = -3; i <= 3; i++) {
      float k = float(i), p = exp(-k * k * 0.16);
      c += textureLod(t, u + vec2(k * 0.0016, k * 0.0045), 1.6) * p;
      s += p;
    }
    c /= s;
    vec3 v = normalize(cameraPosition - w);
    float fr = mix(0.35, 1.0, pow(1.0 - v.y, 3.0)) * (1.0 - smoothstep(2.5, 6.5, length(w.xz * vec2(1.25, 0.9))));
    gl_FragColor = vec4(c.rgb / max(c.a, 0.001), c.a * f * fr);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const ESPELHA = new T.Matrix4().makeScale(1, -1, 1);

// Piso polido: o carro é desenhado de novo por uma câmera espelhada e entra borrado no chão.
export function criarReflexo({ renderer, cena, camera, carro, contraluz }) {
  const imagem = new T.WebGLRenderTarget(4, 4, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    samples: 2,
  });
  const espelhada = new T.PerspectiveCamera();
  espelhada.matrixAutoUpdate = espelhada.matrixWorldAutoUpdate = false;

  const piso = new T.Mesh(
    new T.PlaneGeometry(16, 16).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { t: { value: imagem.texture }, f: { value: 0 }, tam: { value: new T.Vector2() } },
      vertexShader: `
        varying vec3 w;
        void main(){
          w = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: DESFOCADO,
    }),
  );
  piso.position.y = 0.003;
  piso.renderOrder = -1.5;
  piso.frustumCulled = false;
  piso.visible = false;
  cena.add(piso);

  function espelharCamera() {
    camera.updateMatrixWorld();
    espelhada.matrixWorld.copy(ESPELHA).multiply(camera.matrixWorld).multiply(ESPELHA);
    espelhada.matrixWorldInverse.copy(espelhada.matrixWorld).invert();
    espelhada.projectionMatrix.copy(camera.projectionMatrix);
    espelhada.projectionMatrix.elements[9] *= -1;
    espelhada.projectionMatrixInverse.copy(espelhada.projectionMatrix).invert();
  }

  return {
    dimensionar(largura, altura) {
      imagem.setSize(Math.max(2, Math.round(largura / 2)), Math.max(2, Math.round(altura / 2)));
      piso.material.uniforms.tam.value.set(largura, altura);
    },
    desenhar(forca) {
      piso.visible = forca > 0.01;
      piso.material.uniforms.f.value = forca;
      if (!piso.visible) return;
      espelharCamera();

      const escondidos = cena.children.filter((o) => o !== carro && !o.isLight && o.visible);
      const intensidade = contraluz.intensity;
      contraluz.intensity = 0; // sem sombra própria, acenderia o para-barro no reflexo
      for (const o of escondidos) o.visible = false;

      renderer.setRenderTarget(imagem);
      renderer.clear();
      renderer.render(cena, espelhada);
      renderer.setRenderTarget(null);

      contraluz.intensity = intensidade;
      for (const o of escondidos) o.visible = true;
    },
  };
}
