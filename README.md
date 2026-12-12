# Fractal Growth Lab

![Bare wood, one tree per flora class: conifer, broadleaf, shrub, herb, experimental](docs/logo.png)

A WebGL 2 tree generator built on one recursive branch rule. The rule's relative settings make the tree self-similar; world-space gravity, light and seeded noise make it look grown. You can cut off any primary branch and measure it against the whole tree (Horton–Strahler), and crossbreed species by graft, blend or mutation.

No libraries, no build step, no dependencies.

## Run

Open `index.html` in a browser. It works straight from `file://`.

## Test

```sh
node tests/run-tests.mjs
```

The tests run the pure core in Node, with no browser or GPU. They check the species schema, deterministic growth (golden signatures), crossbreeding and the mini-tree measure.

## Layout

| Path | What |
|---|---|
| `index.html` | Markup, plus the stylesheet and script tags in load order |
| `src/core/` | Pure model: math, tree growth, measures, species schema, crossbreeding, species library |
| `src/render/` | WebGL renderer and shaders |
| `src/app.js` | UI: the panel is generated from the schema |
| `tests/run-tests.mjs` | Node tests |
| `start-fractal-growth-lab.md` | Design log: decisions, preset catalogue, next steps |
| `unzipped-artifact/` | The original single-file version, kept as a frozen reference |

## Species

A species is a small nested spec: `form`, `world`, `noise`, `wood`, `bark`, `foliage`. Values are layered core → class → species → your edits. The flora classes are conifer, broadleaf, shrub and herb, plus experimental for alien crossbreeds and reference for test fixtures. See `start-fractal-growth-lab.md` for the schema and the species list.
