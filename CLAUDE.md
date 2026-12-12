# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Fractal Growth Lab: a single-page WebGL 2 tree generator (one recursive branch rule + world-space gravity/light + seeded noise), with no libraries, no build and no package.json. It is published as a claude.ai artifact; `unzipped-artifact/` is a local copy of that artifact's files.

- `fractal-growth-lab.md`: design log with the decisions already made (taper, domes, panel layout, schema, species, bark kinds), the preset catalogue and next steps. Read it before changing behaviour, and don't reopen anything it marks **Decided**.
- Live artifact slug: `6316ccf3-d806-4c7e-ab64-45c7fe39faff`. The live version can be ahead of the local copy, so `read_artifact` before editing and republish both files (`index.html`, `tests/run-tests.mjs`) with the `claude-artifacts` tools.
- Not a git repo.

## Commands

```sh
cd unzipped-artifact
node tests/run-tests.mjs     # all checks (currently 1382); exit code 1 on any failure
```

- There's no way to run a single test. The runner is one script with numbered sections and only prints the failures, so comment out sections while iterating.
- To run the app, open `unzipped-artifact/index.html` in a browser (works from `file://`; fonts load from Google Fonts).
- There's no linter or formatter.

## Architecture

Everything lives in `index.html`: two `<style>` blocks, then three classic `<script>` blocks that share one global scope.

1. **Pure core**, between `//#PURE-START` and `//#PURE-END`. It has no DOM code. The tests cut this block out and run it in `node:vm`, then expose names through the `this.api={...}` line in `tests/run-tests.mjs:14`. Anything the tests need must stay inside the markers and be added to that list.
2. **WebGL renderer**: GLSL strings and `makeRenderer(canvas)` → `{upload(model, barkColour, barkTex), draw(cam, theme, opts)}`. From the core it uses only the vector helpers.
3. **UI**, wrapped in a `{ }` block. The parameter panel is generated from the schema, never hand-written.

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
- `toEngine` maps bark kind `plates→'pine'` and `smooth→'grey'`. The renderer's `TONE` / `KIND_IDX` tables and the bark fragment shader branch use those engine names.
