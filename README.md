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

This section covers only what reaches the GPU and what it does with it. The page around the canvas is left out.

### Layout

Each canvas has its own WebGL 2 context: one for the tree, one for the cutting. Both come from `makeRenderer(canvas)` in `src/render/renderer.js`, with `antialias` and `stencil` on and `alpha` off. The renderer has four shader programs and draws everything from three small shared meshes plus a disc. Every branch segment and every foliage card is an **instance** of one of those meshes. No textures, images or framebuffers are used: bark detail is computed in the fragment shader.

| Draws | Program | Shared mesh | Draw call | Instances |
|---|---|---|---|---|
| Bark | `BARK_VS` + `BARK_FS` | open cylinder: 2 rings of `S + 1` vertices, `S` sides (6–10, set in the panel) | `drawElementsInstanced`, triangles | one per segment |
| Joint domes | `DOME_VS` + `BARK_FS` | low sphere, `S` sides × `max(4, round(0.6 S))` stacks | `drawElementsInstanced`, triangles | one per segment end, only when `wood.domes` is on |
| Foliage | `FOL_VS` + `FOL_FS` | 10-vertex strip, 5 pairs along the card | `drawArraysInstanced`, triangle strip | one per needle, leaf or bud |
| Ground | `G_VS` + `G_FS` | 50-vertex fan | `drawArrays` | one |

The model reaches the GPU as world coordinates in centimetres, y up, with the trunk base at the origin.

### Frame

`upload()` runs only when the tree is rebuilt. A redraw happens only when something has changed. It sets uniforms and makes 2 to 7 draw calls. The minimum is ground and bark, with shadow, domes and foliage off:

1. **Clear** colour, depth and stencil.
2. **Ground disc** at height `gy` (the lowest point of the tree, or 0), radius `0.55 R`. Depth test off.
3. **Shadow pass**, when ground shadow is on: bark, domes and foliage again, with `uFlat = 1`. Stencil `EQUAL 0`, `INCR` and alpha blending, so each ground pixel darkens once however many branches overlap above it.
4. **Lit pass**: bark, domes and foliage with depth test and depth writes on.

### Instance buffers

`upload(scene, colourOf, texOf)` packs the model into one interleaved `Float32Array` per mesh (`STATIC_DRAW`). The highlight flag lives in its own `DYNAMIC_DRAW` buffer, so marking the cut branch rewrites one float per instance and leaves the geometry alone.

**Bark**: 14 floats per segment.

| Loc | Attribute | Floats | From the model |
|---|---|---|---|
| 1 | `iA` | 3 | segment start `s.a` |
| 2 | `iB` | 3 | segment end `s.b` |
| 3 | `iR` | 2 | radius at start and end, `s.ra`, `s.rb` |
| 4 | `iC` | 3 | bark colour, `colourOf(s, D)` |
| 5 | `iS` | 2 | distance along the axis at start and end, `s.sa`, `s.sb` (cm, the bark texture's v) |
| 6 | `iX` | 1 | bark texture strength, `texOf(s)`: 0 on thin wood up to 1 on thick wood, halved for `smooth` |
| 7 | `iH` | 1 | highlight, from the separate buffer |

**Domes**: 12 floats per segment end, with the highlight buffer shared with bark.

| Loc | Attribute | Floats | From the model |
|---|---|---|---|
| 1 | `iP` | 3 | segment end `s.b` |
| 2 | `iT` | 3 | segment direction |
| 3 | `iR` | 1 | end radius `s.rb` |
| 4 | `iC` | 3 | bark colour |
| 5 | `iS` | 1 | distance along the axis at the end, `s.sb` |
| 6 | `iX` | 1 | bark texture strength |

**Foliage**: 11 floats per card, with its own highlight buffer at location 6.

| Loc | Attribute | Floats | From the model |
|---|---|---|---|
| 1 | `iP` | 3 | base point `f.b` |
| 2 | `iT` | 3 | tip point `f.t` |
| 3 | `iW` | 1 | width `f.w` (cm) |
| 4 | `iC` | 3 | colour `f.c` |
| 5 | `iK` | 1 | kind: 0 needle, 1 leaf, 2 bud |

In bytes, that is 108 per segment (bark, dome and highlight together) and 48 per foliage card. At the foliage cap of 160,000 cards, the foliage buffers come to about 7.7 MB.

### Uniforms

| Uniform | Used by | Meaning |
|---|---|---|
| `uVP` | all | projection × view |
| `uL` | bark, domes, foliage | sun direction, fixed: `normalize(-0.5, 0.75, 0.55)` |
| `uFlat` | bark, domes, foliage | 1 in the shadow pass, 0 in the lit pass |
| `uGy` | bark, domes, foliage | ground height the shadow is flattened onto |
| `uShadow` | bark, foliage FS | shadow colour and alpha |
| `uHl` | bark, foliage FS | highlight colour for the cut branch |
| `uReview` | bark, foliage FS | 1 replaces colours with flat clay and green, so form reads clearly |
| `uSky`, `uGnd` | bark FS | hemisphere light colours |
| `uTexOn` | bark FS | bark map on or off |
| `uKind` | bark FS | bark kind: 0 pine plates, 1 grey, 2 birch, 3 oak, 4 beech, 5 cherry, 6 plane |
| `uExt` | bark VS | 0.45 without domes (tube ends overlap so bends show no gaps), 0 with domes |
| `uDisc` | ground VS | disc centre x, z, radius, height |
| `uHalf`, `uPx`, `uMin` | foliage VS | half the viewport in pixels, pixels per unit at depth 1, minimum half-width (0.5 × device pixel ratio) |

### Shaders

**Camera.** The eye orbits the centre of the tree's bounding sphere (radius `R`) at a distance that fits the sphere in view. Perspective runs from an 8° to a 50° field of view, set by the perspective slider. Below 0.03 it switches to orthographic. Near and far planes come from `R`. The device pixel ratio is capped at 2.

**Bark tube** (`BARK_VS`). The vertex shader builds each tube's frame from its own axis: `T` is the segment direction, `N = normalize(cross(T, up))` and `B = cross(T, N)`. The ring vertex at angle `a` sits at `N cos a + B sin a` times the radius, which is interpolated from `iR.x` to `iR.y` along the tube. Domes use the same frame, so the bark carries on across a joint, and they sit at 0.992 of the radius to avoid z-fighting.

**Planar shadow.** In the shadow pass, the same vertex shaders slide each vertex along the sun direction onto the plane `y = gy`. The fragment shaders then return `uShadow`, with no lighting. There's no shadow map.

**Procedural bark** (`BARK_FS`). u runs round the stem and v is distance along the axis in centimetres, so the pattern keeps its size from trunk to twig. The stem holds a whole number of plates, `max(3, round(2πr / 1.1))`, and every noise is periodic in u, so the seam doesn't show. The building blocks are Voronoi edge distance (plates and furrows), Voronoi cell id (the plane tree's patches), periodic value noise (beech mottling) and jittered dashes (birch and cherry lenticels). `uKind` picks how they combine. Kinds 0 and 1 share the plate pattern; grey is weaker only because `iX` is halved.

**Lighting.** Bark uses a hemisphere term (`mix(uGnd, uSky, n.y)`) plus warm Lambert from the sun. Cherry adds a tight highlight, `pow(df, 8)`. Foliage has no normals: a card is lit by how square it stands to the sun, `sqrt(1 − (dir · L)²)`, plus a little extra for cards pointing up.

**Foliage ribbons** (`FOL_VS`). Each card is projected to the screen first. The vertex shader takes the base and tip into clip space and finds the card's direction in pixels. It then pushes the strip's two edges out perpendicular to that, in screen space, by a half-width of `max(w · uPx / clip.w · 0.5, uMin)`. A card is therefore never thinner than about one pixel at any zoom. The width along the card follows a profile per kind: a needle tapers (`1 − 0.75x`), a leaf swells and narrows (`sin(πx)^0.7`), and a bud rounds off (`1 − 0.5x²`). In the fragment shader needles get a pale base and a lighter dry tip, and leaves a brighter midrib.
