# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Fractal Growth Lab: a WebGL 2 tree generator (one recursive branch rule + world-space gravity/light + seeded noise), with no libraries, no build and no package.json. Local development only for now; it will become a GitHub repo.

- `unzipped-artifact/` is the last published claude.ai artifact (a single-file `index.html` plus its tests), kept as a **locked reference: never edit it**. All work happens in the root `index.html`, `src/` and `tests/`.
- `fractal-growth-lab.md`: design log with the decisions already made (taper, domes, panel layout, schema, species, bark kinds), the preset catalogue and next steps. Read it before changing behaviour, and don't reopen anything it marks **Decided**. Its artifact slug and the "republish the artifact" workflow describe the old single-file setup.

## Commands

```sh
node tests/run-tests.mjs     # all checks (currently 1382); exit code 1 on any failure
```

- There's no way to run a single test. The runner is one script with numbered sections and only prints the failures, so comment out sections while iterating.
- To run the app, open `index.html` in a browser. It uses classic scripts, so it works from `file://`; fonts load from Google Fonts.
- There's no linter or formatter.

## Architecture

`index.html` holds only markup. `src/styles.css` holds the styles, and the scripts load as classic `<script src>` tags that **share one global scope**: nothing is imported or exported, so a top-level name in one file is visible to the files after it, and declaring the same top-level `const` in two files breaks the page.

1. **Pure core**, `src/core/`: `math` → `tree` → `measure` → `schema` → `breed` → `species`. No DOM code. The tests concatenate these files and run them in `node:vm`, then expose names through the `this.api={...}` line in `tests/run-tests.mjs:14`. **The load order lives in two places**, the `<script>` tags in `index.html` and the `CORE` list in `tests/run-tests.mjs`, so keep them in step when you add a core file. A name the tests need must also go in the `api` list.
2. **WebGL renderer**, `src/render/`: GLSL strings in `shaders.js`, and `makeRenderer(canvas)` → `{upload(model, barkColour, barkTex), draw(cam, theme, opts)}` in `renderer.js`. From the core it uses only the vector helpers.
3. **UI**, `src/app.js`, wrapped in a `{ }` block so its names stay local. The parameter panel is generated from the schema, never hand-written. It also owns the bark colour tables (`TONE`, `KIND_IDX`, `barkColour`, `barkTex`), because `barkTex` reads the UI state.

### Data flow (the core's only entrance is the schema)

```
species spec (sparse, nested) ─┐
your edits U ──────────────────┼─ resolve() ─→ R (+ prov, errors, warnings, alien, info)
class defaults ────────────────┘        │
                                   toEngine(R, seed, colour) ─→ flat engine params E
                                        │
                                   build(E) ─→ model {nodes, segs, fol, primaries, bounds…}
                                        │            └─ foliage(M, P)
                                   stats(M, id) / cutScene(M, id) / verdict()  (Horton–Strahler readout)
```

- **Schema** (`MODULES`, `NEEDLE_F`, `LEAF_F`, `CLASSES`): every field is declared once with `F(type, hard, def, tier, label, opts)`. `bark` and `foliage` are *variants*: their fields exist only for the active `kind`, and a field of another kind is an error.
- **Layers** resolve core → class → species → you, and `prov` records which layer set each value. Errors (structure, type, hard range) block growth. Warnings (outside a class's natural range, or the `sideMax` leader cap) and alien traits (outside every natural class) are only advice.
- **`toEngine()` is the only place flat engine names are made**: `build()` reads `P.lenSide`, `P.needleYears` and so on, not the nested spec. To add a field: declare it in `MODULES`, map it in `toEngine`, then use it in `build`/`foliage`. The panel row appears on its own. A new "alien lever" needs a natural range in **every** natural class, or the definition of an alien trait breaks.
- **`grow(spec, seed, opts)`** is the public entry: resolve, throw on errors, build.
- **Crossbreeding** (`graft`, `blend`, `mutate`) works on *resolved* parents, then goes through `finish()` → `sparse()`, so children are valid by construction and stored sparse.
- **UI state**: `P` is view state only, `U` is your edits layer, `RS` is the resolve result, `E` is the current engine set, and `GE` is the last *valid* engine set, which drawing always uses so an invalid spec can't freeze the view.

### Determinism and the golden tests

- Every branch draws from its own RNG stream keyed by its path (`hk(parentKey, childIndex)` → `mulberry`). Noise sliders scale the same draws rather than reshuffling the tree.
- Test section 2 pins exact signatures (node/segment/foliage counts and bounds at seed 7) for `pine`, `white`, `maple`, `noisy` and `fractal`. Any new random draw inside an existing stream shifts every tree after it, so give new randomness its **own** stream, salted from the node key: see the self-pruning stub draw, `mulberry(hk(q.key,c+1)^0x5ab1e)`. Update `GOLDEN` only for a deliberate change in behaviour, and say why.
- Hard caps: `MAXN=24000` nodes in `build` and `MAXF=160000` foliage cards in `foliage`. The breeding test checks the node cap.

### Things that look renameable but aren't

- Species `id`s are persistent. Species bred in a browser are kept in `localStorage['fgl-bred-v1']` and point to their parents by id, so rename a species' `name`, never its `id`.
- `toEngine` maps bark kind `plates→'pine'` and `smooth→'grey'`. The `TONE` / `KIND_IDX` tables and the bark fragment shader branch use those engine names.

### Adding a bark kind touches four files

1. `src/core/schema.js`: `MODULES.bark.kinds`, the `kinds.bark` lists in `CLASSES`, and the name mapping in `toEngine` if it differs.
2. `src/render/shaders.js`: a branch in the bark fragment shader, chosen by its `KIND_IDX` number.
3. `src/app.js`: `TONE` and `KIND_IDX`.
4. `tests/run-tests.mjs` section 9 picks up new kinds by itself.
