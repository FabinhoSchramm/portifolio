import { U } from "./uniformes.js";

// Esconde o cenário atrás da coluna de texto. esmaece: expressão GLSL que multiplica a opacidade.
export function foraDoTexto(material, esmaece) {
  material.transparent = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLivre = U.livre;
    shader.uniforms.uDir = U.dir;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec4 uLivre; uniform vec2 uDir;")
      .replace("#include <opaque_fragment>", `diffuseColor.a *= ${esmaece};\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => esmaece;
  return material;
}
