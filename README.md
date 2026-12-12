[![Live WebGL Demo](https://img.shields.io/badge/Live_Demo-WebGL-0A6CB1?style=for-the-badge&logo=webgl&logoColor=white&labelColor=000000)](https://dynnamitt.github.io/fractal_flora-js/)
# Fractal Growing trees

![Bare wood, one tree per flora class: conifer, broadleaf, shrub, herb, experimental](docs/logo.png)

A WebGL 2 tree generator built on one recursive branch rule. The rule's relative settings make the tree self-similar; world-space gravity, light and seeded noise make it look grown. Species can be crossbred by graft, blend or mutation.

No libraries, no build step, no dependencies.

## Run

Open `index.html` in a browser. It works straight from `file://`.

## Test

```sh
node tests/run-tests.mjs
```

The tests run the pure core in Node, with no browser or GPU. They check the species schema, deterministic growth (golden signatures), crossbreeding, and a self-similarity check: in the exact fractal, a primary branch has the same Horton–Strahler ratios as the whole tree.

## Layout

| Path | What |
|---|---|
| `index.html` | Markup, plus the stylesheet and script tags in load order |
| `src/core/` | Pure model: math, tree growth, species schema, crossbreeding, species library |
| `src/render/` | WebGL renderer and shaders |
| `src/app.js` | UI: the panel is generated from the schema |
| `tests/run-tests.mjs` | Node tests |

## Input

The only way into the core is a **species spec**: a small nested object. Seed and view settings are not part of it.

### Layout

```js
{
  id, name, class,          // class: conifer | broadleaf | shrub | herb | experimental | reference
  lineage?,                 // set by crossbreeding
  form:    { … },           // relative rules: fork angle, ratios, generations
  world:   { … },           // absolute rules: gravity, light, self-pruning
  noise:   { … },           // seeded jitter, bud death, wobble
  wood:    { … },           // joint domes, taper
  bark:    { kind },        // a variant: which fields exist depends on kind
  foliage: { kind, … },     // a variant: needles | leaves | mixed | none
}
```

Every module and field is optional. A spec lists only what makes the species itself, and everything left out falls back to a default. This is the whole wild pine:

```js
{ id: 'wildpine', name: 'Pine in the wild', class: 'conifer',
  form:    { depth: 10, kids: 3, trunkLen: 16, baseR: 3, minR: 0.03, angle: 50, deflect: 0, lenLead: 0.86, lenSide: 0.65, radSide: 0.5 },
  world:   { gravity: 0.25, light: 1.0, prune: 0.55 },
  noise:   { jitter: 11, death: 0.22, wobble: 0.12 },
  foliage: { years: 3, len: 3.4, density: 5, spread: 58 } }
```

Values resolve in layers, bottom-up: **core → class → species → you** (the edits made in the panel). Each value remembers which layer set it.

### Validation

The rule: the schema is strict about *which fields exist*, and soft about *which values are natural*. An alien crossbreed never needs a hole in the structure, only unusual values.

**Fields are declared once**, in `src/core/schema.js`, with type, hard range, default, tier and label:

```js
const F = (type, hard, def, tier, label, o) => Object.assign({ type, hard, def, tier, label }, o || {});

form: { fields: {
  depth: F('int', [1, 12],  8,  'primary', 'Generations (max)'),
  angle: F('num', [0, 120], 55, 'primary', 'Fork angle θ', { unit: '°', step: 1 }),
  … } }
```

The panel, the checks and the crossbreeding operators all read this table. `bark` and `foliage` are **variants**: `fieldsOf(module, kind)` returns only the active kind's fields, so `foliage.years` exists for needles but not for leaves.

**Each check produces one of three kinds of finding:**

| Finding | Raised when | Effect |
|---|---|---|
| **Error** | unknown module; field that doesn't exist for the active kind; wrong type; value outside the hard range | blocks growth |
| **Warning** | value outside the class's natural range; a kind the class doesn't expect; a rule across fields (the leader cap, below) | advice only |
| **Alien trait** | value outside the natural range of *every* natural class, or a kind no natural class has | advice only; listed as tags |

**The entry points:**

```js
const r = resolve(spec, userEdits);
// → { R, prov, errors, warnings, alien, info }
//   R     the fully resolved spec: every field of every active variant
//   prov  'form.angle' → 'core' | 'class' | 'species' | 'you'
//   info  notes, e.g. lower-layer fields dropped when a higher layer switches a variant's kind

grow(spec, seed, { user, colour });   // resolve, throw on any error, build the tree
toEngine(R, seed, colour);            // the only place the engine's flat parameter set is made
```

Real messages, from `resolve()`:

```js
resolve({ class: 'broadleaf', foliage: { years: 3 } }).errors
// ['species: foliage.years only exists for foliage kind needles or mixed, and this one is leaves.']

resolve({ class: 'conifer', form: { depth: 40 } }).errors
// ['species: form.depth = 40 is outside the hard range 1–12.']

resolve({ class: 'conifer', form: { angle: 100 } })
// warnings: ['form.angle = 100 is outside the natural conifer range 40–90.']
// alien:    ['form.angle = 100 (no natural class goes there)']
```

**The leader cap** is a rule across two fields. With `kids` children per fork, the `kids − 1` side branches share the parent's cross-section with the leader. The side radius ratio is therefore capped at `sqrt((1 − 0.4²) / (kids − 1))`, so the leader keeps at least 40% of the radius (`LEAD_MIN`). A higher `radSide` is clamped and raises a warning.

### Fields

Detail-tier fields have good defaults and sit under "Fine detail, good defaults" in the panel.

#### `form`: relative rules, measured in the parent branch's own frame

| Field | Type | Hard range | Default | Tier | Meaning |
|---|---|---|---|---|---|
| `depth` | int | 1 – 12 | 8 | primary | Generations (max) |
| `kids` | int | 2 – 8 | 2 | primary | Children per fork |
| `phyllo` | enum | `planar` `golden` `decussate` `random` | `golden` | primary | Azimuth from fork to fork |
| `angle` | num | 0 – 120 ° | 55 | primary | Fork angle θ |
| `deflect` | num | 0 – 1 | 0.15 | primary | Leader leans away (0 straight, 1 symmetric Y) |
| `lenSide` | num | 0.3 – 1 | 0.618 | primary | Side length ratio |
| `lenLead` | num | 0.3 – 1 | 0.82 | primary | Leader length ratio |
| `radSide` | num | 0.3 – 0.707 | 0.618 | primary | Side radius ratio (Leonardo) |
| `trunkLen` | num | 2 – 40 cm | 16 | detail | First segment length |
| `baseR` | num | 0.1 – 8 cm | 4 | detail | Base radius |
| `curl` | num | −60 – 60 ° | 0 | detail | Extra turn per generation |
| `minR` | num | 0.02 – 1 cm | 0.06 | detail | Stop below radius |

#### `world`: absolute rules, measured against gravity and light

| Field | Type | Hard range | Default | Tier | Meaning |
|---|---|---|---|---|---|
| `gravity` | num | −0.5 – 1.5 | 0.9 | primary | Gravity droop on old wood |
| `light` | num | −1 – 1.5 | 0.7 | primary | Light lift on young tips |
| `prune` | num | 0 – 0.9 | 0 | primary | Self-pruning: bare trunk below this share of the height |

#### `noise`: each branch has its own seeded stream, so an amount scales the same draws

| Field | Type | Hard range | Default | Tier | Meaning |
|---|---|---|---|---|---|
| `jitter` | num | 0 – 30 ° | 9 | primary | Angle jitter |
| `death` | num | 0 – 0.9 | 0.3 | primary | Bud death toward the tips |
| `lenNoise` | num | 0 – 0.5 | 0.15 | detail | Length jitter (log σ) |
| `wobble` | num | 0 – 0.5 | 0.12 | detail | Wobble along each segment |

#### `wood`

| Field | Type | Hard range | Default | Tier | Meaning |
|---|---|---|---|---|---|
| `domes` | bool | | false | primary | Joint domes (soft stems) |
| `taper` | enum | `continuous` `stepped` | `continuous` | detail | Taper |

#### `bark`: variant, no fields yet

`kind`: `plates` `smooth` `birch` `oak` `beech` `cherry` `plane`. Core default: `smooth`.

#### `foliage`: variant

`kind`: `needles` `leaves` `mixed` (needle and leaf fields together) `none`. Core default: `none`.

Needles (`needles`, `mixed`):

| Field | Type | Hard range | Default | Tier | Meaning |
|---|---|---|---|---|---|
| `years` | int | 1 – 5 | 3 | primary | Years of needles kept |
| `fascicle` | int | 1 – 5 | 2 | primary | Needles per bundle |
| `len` | num | 0.5 – 8 cm | 3.2 | primary | Needle length |
| `density` | num | 1 – 20 | 7 | detail | Bundles per cm of shoot |
| `spread` | num | 10 – 85 ° | 50 | detail | Needle spread on older shoots |
| `buds` | bool | | true | detail | Buds at shoot tips |

Leaves (`leaves`, `mixed`):

| Field | Type | Hard range | Default | Tier | Meaning |
|---|---|---|---|---|---|
| `perTip` | int | 0 – 16 | 7 | primary | Leaves per tip |
| `size` | num | 0.3 – 5 cm | 2.2 | primary | Leaf length |

### Classes

A class adds a sparse layer of defaults, natural ranges and the variant kinds it expects. `experimental` and `reference` have none of these, so nothing in them is ever outside a natural range.

| | conifer | broadleaf | shrub | herb |
|---|---|---|---|---|
| **Defaults** | bark `plates`, foliage `needles`, gravity 0.9, light 0.7 | bark `smooth`, foliage `leaves`, gravity 0.35, light 0.55 | bark `smooth`, foliage `leaves` (5 per tip, 1.4 cm), trunkLen 4, kids 3, angle 30, baseR 1.5, gravity 0.3, light 0.6 | domes on, bark `smooth`, foliage `leaves` (3 per tip, 1.2 cm), depth 6, baseR 0.5, trunkLen 6, minR 0.02, gravity 0.15, light 0.8 |
| `form.kids` | 2 – 3 | 2 – 3 | 2 – 4 | 2 – 8 |
| `form.angle` | 40 – 90 | 20 – 70 | 15 – 60 | 10 – 60 |
| `form.curl` | −5 – 5 | −5 – 5 | −8 – 8 | −10 – 10 |
| `form.depth` | 4 – 10 | 5 – 12 | | 2 – 8 |
| `form.trunkLen` | | | 2 – 10 | |
| `form.baseR` | | | | 0.1 – 1.5 |
| `world.gravity` | 0.2 – 1.5 | 0 – 1.2 | 0 – 1 | 0 – 0.8 |
| `world.light` | 0 – 1.2 | 0 – 1.2 | 0 – 1.2 | 0 – 1.5 |
| **Bark** | `plates` | all seven | `smooth` `beech` `cherry` | `smooth` |
| **Foliage** | `needles` `none` | `leaves` `none` | `leaves` `none` | `leaves` `none` |

Every natural class gives a range for the alien levers (`kids`, `angle`, `curl`, `gravity`, `light`), so "outside all of them" is a clean definition of an alien trait.

## Output

![Output: the model is uploaded once per rebuild into one instance buffer per mesh; each redraw draws four shared meshes as instances, in a shadow pass and a lit pass](docs/output.svg)

- **Instancing:** every segment, joint and foliage card is an instance of one of three small shared meshes. `upload()` packs the model into those instance buffers only when the tree is rebuilt. A redraw only sets uniforms and makes 2 to 7 draw calls.
- **No textures:** bark patterns are computed in the fragment shader and wrap round the stem without a seam. Foliage ribbons are widened on screen, so they stay at least one pixel wide at any zoom.
- **Shadow:** the same geometry is flattened onto the ground along the sun direction, and the stencil makes overlaps darken only once. There's no shadow map.
- **Source:** `src/render/renderer.js` (buffers, passes, camera) and `src/render/shaders.js` (GLSL).
