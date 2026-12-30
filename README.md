# Portfólio de Fabio Schramm

https://fabinhoschramm.github.io/portifolio/

Site estático, sem etapa de build: HTML, CSS e módulos JavaScript, com [three.js](https://threejs.org) no 3D.
Sem WebGL, o conteúdo continua completo.

## Rodar

```bash
bun tools/servir.ts   # http://127.0.0.1:4321/portifolio/
```

## Estrutura

| Caminho | Conteúdo |
| --- | --- |
| `index.html` | Página em português, fonte de todos os textos |
| `en.html` | Página em inglês, gerada por `tools/ingles.py` |
| `styles/` | `base`, `interface` (topo e painel), `cenas`, `trajetoria` e `fichas` |
| `js/site.js` | Laço principal: rolagem, velocidade, textos e painel |
| `js/pagina/` | Medidas da rolagem, tour com som e botões |
| `js/carro3d/mundo.js` | Laço do 3D, que liga os módulos da pasta |
| `js/carro3d/cenas.js` | Câmera, luz e cor de cada seção |
| `js/carro3d/cenarios/` | Um arquivo por cenário: cerco, frota, agenda, pista e mapa |
| `js/comum/` | Funções numéricas e idioma |
| `assets/` | Modelos, som, fonte e imagens |
| `tools/` | Servidor local e geradores dos arquivos de `assets/` |
| `pages/` | Redirecionamentos dos endereços antigos |

## Editar

- **Texto:** altere `index.html`, atualize a frase em `tools/traducoes.py` e rode `python tools/ingles.py`.
  Frase sem tradução interrompe a geração.
- **Enquadramento, luz ou cor de uma seção:** `js/carro3d/cenas.js`.
- **Tempo de cada parada do tour:** `ROTEIRO`, em `js/pagina/tour.js`.
- **Modelo do carro, mapa e som:** o comando de cada gerador está no início do arquivo em `tools/`.

Os créditos do modelo do carro, do piloto, do som e do mapa estão na própria página.
