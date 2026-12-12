# Fractal Growth Lab

Live artifact: https://claude.ai/artifact/DEghkvdX52h9oELRi9PaKx
Artifact slug: 6316ccf3-d806-4c7e-ab64-45c7fe39faff
Files: `index.html` (the lab) and `tests/run-tests.mjs` (Node tests).

This is a separate lab from Bonsai Trunk Lab (`claude/bonsai-trunk-lab.md`). Its focus is 3D. To change it in a later session, revise this artifact with the slug above: read the current page first, then republish it. Run the tests after any change to the model or the schema.

## Summary so far (2026-12-10)

**Why a new lab.** Trunk Lab is a parametric rig with three separate code paths: trunk, branch and twig. A branch cut off and scaled up is a bent rod with a few sticks, not a tree. The fractal sample (`fractal01.png`) is the opposite: every subtree is an exact scaled copy. All tips end at the same depth, and the outermost paths curl into spirals because the same turn adds up at every fork.

**The model.** One recursive branch rule is used at every level. It has two kinds of rules:
- **Relative rules**, measured in the parent's own frame: fork angle, leader lean, length ratios, Leonardo radius ratio, and the turn between forks (planar, golden angle, 90° opposite pairs or random). These make the tree self-similar.
- **Absolute rules**, measured in world space: gravity bends old wood by its lever arm, light lifts young tips, and self-pruning kills shaded low branches. These break the exact copy and remove the spirals.

Noise comes on top: angle and length jitter, bud death toward the tips, and a wobble along each segment. Each branch draws from its own seeded random stream, keyed by its path in the tree. A noise slider therefore scales the same random draws instead of reshuffling the tree, and a cut branch regrows the same way.

**Is a branch a mini tree?** The "cutting" panel stands a primary branch upright and compares it with the whole tree using Horton–Strahler measures: bifurcation ratio, length ratio and fork angles, plus the spread of fork angles and of tip depth.
- **Exact fractal:** identical numbers and zero spread, so a perfect copy.
- **Noisy presets:** ratios within about 10–15%, so statistically a mini tree with its own shape. This is the target.

**Rendering.** Plain WebGL 2 with no libraries; the tree model is pure JavaScript that runs in Node.
- **Bark:** an instanced tube per segment. The fragment shader draws one of seven bark kinds (see below), wrapping round the stem without a seam.
- **Foliage:** instanced screen-space ribbons for needles, leaves and buds, never thinner than about one pixel.
- **Shadow:** the tree squashed onto the ground through a stencil.
- **Robustness:** drawing always uses the last valid engine settings, so a species that fails to resolve can't freeze the view. Breeding history read back from browser storage is escaped before it reaches the page.

**Needle rules.**
- **Where:** only on the youngest shoots, counting one generation as one year. Older wood is bare, which is what forms pads.
- **Bundles:** 2 needles (black pine) to 5 (white pine), spiralling round the shoot at the golden angle.
- **Angle by age:** young needles hug the shoot; older ones open to 45–60°.
- **Colour by age:** yellow-green this year, dark blue-green later, and part of the oldest year yellowing before it drops.

**Self-pruning (`world.prune`, 0–0.9).** Real trees in a stand lose their lower branches to shade.
- **The rule:** a side branch whose base sits below `prune` × the estimated tree height becomes a short dead stub, with a small random spread on the threshold. The height is estimated from the leader's length series, because the real height isn't known while the tree grows.
- **Stubs:** they carry no foliage, don't count as young wood for needles, and can't be cut in the cutting panel.
- **Effects:** the readout counts them, and at 0 nothing changes.

**Taper findings.**
- **The old staircase:** the radius used to drop only 6% along a segment and then 21% in a step at every fork.
- **Continuous taper:** each segment narrows to its leader's start radius, so an axis has no step, and side branches start at 0.618 × the segment's start radius, so the Leonardo rule still holds. **Decided: all trees use continuous taper.**
- **Joint domes:** a sphere at every segment end fills the bends and rounds the tips. The result reads **like a flower or herb stem** rather than wood. **Decided: herbs and flowers get domes, trees don't.** Both are class defaults (`wood.taper`, `wood.domes`), not top-of-panel toggles.
- **Leader floor:** with more than 3 children per fork, the side branches used to take nearly all of the parent's area, leaving the leader about 6% of the radius, so every such tree stopped growing at about 35 cm. The side ratio is now capped so the leader always keeps at least 40% of the radius (`LEAD_MIN`), and the panel advises when the cap applies. Trees with 2–3 children are unchanged.
- **Still open:**
  - Branch collars, so side branches don't just pierce the trunk.
  - A bottom-up pipe model (r^Δ = Σ r_child^Δ) so wood above dead buds isn't oversized.
  - Swept tubes per axis for thick wood.

**Panel layout (decided).** Only the important set stays visible at the top: the species picker, reset your edits, new seed, noise off, the view toggles (leaves and needles, bark map, review colours, ground shadow, rotate animation, off by default) and ring sides (6–10). Everything else is in groups that start collapsed:
- **Class and checks:** class picker, seed box and the status (valid / advice / alien traits / where values came from). Its header shows a short status: ok, a count of advice, a count of alien traits, or invalid.
- **View:** colour-by and perspective.
- The species modules: Form, World, Natural noise, Wood, Bark, Foliage.

## Species schema (decided and built, 2026-12-10)

**Goal.** As the lab splits into flora classes, the core must only be reached through one clear input schema: no parameter outside its context, and detail parameters with obvious, good defaults. At the same time some species must be free to be experimental alien crossbreeds.

**The resolution of that paradox.** The schema is strict about *which parameters exist* (structure, per variant). It is soft about *which values are allowed* (per class). Aliens live in the values and in variant choices; they never need a hole in the structure.

**Shape of a species.** A small nested spec. Seed and view settings are not part of it.
```
{ id, name, class, lineage?,
  form:    { depth, kids, phyllo, angle, deflect, lenSide, lenLead, radSide | trunkLen, baseR, curl, minR },
  world:   { gravity, light, prune },
  noise:   { jitter, death | lenNoise, wobble },
  wood:    { domes | taper },
  bark:    { kind: plates | smooth | birch | oak | beech | cherry | plane },   // variants, no settings yet
  foliage: { kind: needles, years, fascicle, len | density, spread, buds }
         | { kind: leaves,  perTip, size }
         | { kind: mixed,   ...needle and leaf fields }         // the chimera variant
         | { kind: none } }
```
Fields after `|` are the detail tier: never required, collapsed under "Fine detail, good defaults".

**Field table.** Every field is declared once: type (int, num, enum, bool), hard range, default, tier, label, unit, and a `scale` flag for lengths and ratios (these blend geometrically). The panel is generated from it, so needle sliders don't exist when foliage is leaves.

**Layers.** Values resolve bottom-up: core defaults → class defaults → species → your edits. Each value carries its provenance, shown as a tag on its row (you / species / class / core); clicking "you" undoes that one edit. A class change also counts as your edit. If a higher layer switches a variant's kind, the lower layers' fields for the old kind are dropped, with an info note.

**Three kinds of finding.**
- **Errors (strict, block growth):** an unknown module, a field that doesn't exist for the active kind (the message names the kind it belongs to), a wrong type, or a value outside the hard range.
- **Warnings (advice):** a value outside the class's natural range, a variant kind the class doesn't expect, or a rule across fields (so far: the side ratio capped by the leader floor). Same rule as the bonsai rules earlier: advice, not a block. The panel draws the natural range as a darker band on each slider; the full slider is the hard range.
- **Alien traits:** a value outside the natural range of *every* natural class, or a kind no natural class has. Every natural class gives a natural range for the alien levers (kids, light, gravity, curl, depth), so this definition is clean.

**Classes.**
- **Natural classes:** conifer (plate bark only); broadleaf tree (all seven bark kinds); shrub (smooth, beech or cherry); herb or flower (smooth bark, domes on, up to 8 kids for umbels).
- **Experimental:** no natural ranges; its alien traits are listed as tags.
- **Reference:** test fixtures such as the exact fractal, not a plant.

**Alien levers in the hard ranges:** kids 2–8 (the engine spreads K−1 side branches evenly round the leader; K ≤ 3 grows exactly as before), gravity down to −0.5, light down to −1 (tips that seek the ground), curl ±60°, and mixed foliage.

**Crossbreeding.** Operators work on two resolved (valid) parents, so the child is valid by construction:
- **Graft:** each whole module comes from parent A or B.
- **Blend t:** numbers mix (geometric for scale fields); kinds and enums follow a seeded coin weighted by t, never an average.
- **Mutate:** seeded nudges inside the hard ranges; kinds and enums flip rarely.
- The child keeps its parents' class only if both share it and it stays inside that class's natural ranges; otherwise it becomes experimental. `lineage` records the operator, parents and settings. Bred species are saved as sparse specs (only what differs from core and class) in the viewer's browser; the current spec can be copied as JSON.

**Entry point.** `grow(spec, seed, {user, colour})` resolves, refuses a spec with errors, and builds. Inside, `toEngine()` is the only place the engine's flat parameter set is made; the engine itself still reads flat names.

**Tests (`tests/run-tests.mjs` in the artifact, 1,382 checks, all passing).** Save `index.html` one folder above it and run `node tests/run-tests.mjs`. It checks:
- every built-in species resolves with zero errors, and every natural one with zero warnings;
- the five original presets grow exactly as before the schema (golden signatures at seed 7);
- the same spec and seed give the same tree twice;
- five strictness cases each give exactly one error;
- 2–8 children per fork: the leader keeps 40%, trees with 4+ children grow past 40 cm, and the cap is advised;
- every ordered pair of the 11 species × graft, blend at t = 0.2/0.5/0.8 and mutate × 2 seeds: 660 children, all valid, finite and under the node cap;
- the exact fractal's cut branch matches the whole tree;
- the wild pine at seeds 7, 11 and 23 has its crown above 25% of the height, has stubs, and carries no foliage on them; prune 0 gives no stubs;
- every bark kind resolves for a broadleaf tree.

## The current species

| Species | Class | What it reads as | Note |
|---|---|---|---|
| Bonsai pine, needles | conifer | A styled bonsai pine with pads | Spec is empty: it is the core and conifer defaults |
| Five-needle white pine, whorled | conifer | A white-pine bonsai, blue-grey needles | |
| **Pine in the wild** | conifer | Tall, slightly leaning bare trunk; dense needle crown in the top 40% | New. Whorls of 3, light 1.0, prune 0.55 |
| Ancient broadleaf bonsai (maple) | broadleaf | An ancient bonsai | Renamed from "Broadleaf maple, opposite pairs" (id `maple` kept) |
| **Maple, wild** | broadleaf | Rounded crown on a short clear trunk, opposite pairs | New. Prune 0.2 |
| Broadleaf, wild | broadleaf | A general broadleaf tree in the wild; the best all-round preset | Renamed from "fractal01 + natural noise" (id `noisy` kept) |
| **Birch, wild** | broadleaf | Slender white trunk with dark dashes, light airy crown | New. Birch bark, prune 0.3. Hanging twigs still missing |
| Branching herb | herb | A soft-stemmed herb; shows the herb class defaults (domes on) | |
| Alien: needle-leaf umbel chimera | experimental | Five children per fork, needles and leaves together | Alien trait: mixed foliage |
| Alien: ground-seeker | experimental | Weeping, curling; young tips turn toward the ground | Alien traits: light −0.8, curl 20° |
| fractal01: exact fractal | reference | The reference fractal (`fractal01.png`) | A test fixture, not a plant |

Saved species ids were kept, so species bred in a browser before the renames still find their parents.

## Bark kinds (built)

Each kind is a branch in the bark fragment shader, chosen by a uniform. Every kind fades to plain colour on thin wood, and young shoots keep their own colour (birch twigs stay brown). Any settings a kind needs later (dash density, ridge depth) become fields of that variant only.

| Bark | Look | How it's drawn |
|---|---|---|
| Pine plates | Dark red-brown plates, deep furrows | Voronoi edge distance, cells stretched along the stem |
| Grey-brown, smooth | The same plates at half strength | |
| Birch | Chalk white, short dark horizontal dashes, a black fissured base | Dashes in a jittered grid; Voronoi fissures fading out over the lowest 5–20 cm |
| Oak | Grey-brown, long deep vertical ridges | Voronoi cells stretched far along the stem, strong furrow darkening |
| Beech | Smooth silver-grey, faint mottling | Large-scale value noise that wraps round the stem |
| Cherry | Red-brown with pale horizontal lenticel bands and a sheen | Long thin dashes in a grid, plus a tight highlight |
| Plane tree | Patches of cream, olive and grey | Voronoi cells, each given one of three colours, with soft edges |
| Shaggy (hickory) | Long peeling strips | Not built yet: long Voronoi strips with lifted, lighter edges |

Still missing for birch: the black diamond patches under each branch, which need the shader to know where branches leave the stem.

## Preset catalogue for the widest flora

These are starting points, not tuned values. They are written as changes to the main settings. ✚ marks a feature the lab doesn't have yet.

### Conifers

| Preset | Form | Starting settings | Needs |
|---|---|---|---|
| Pine in the wild (**built**) | Tall straight leader; bare lower trunk; crown high up; tips turned up | as built: kids 3, angle 50, lenLead 0.86, lenSide 0.65, radSide 0.5, gravity 0.25, light 1.0, prune 0.55, death 0.22 | ✚ trunk scale for a 10–25 m tree |
| Spruce / fir | Narrow cone; branches in whorls, drooping with upturned tips | kids 3, angle 75–85, deflect 0, lenLead 0.9, lenSide 0.5, gravity 0.9, light 0.5, golden azimuth, needles 1 per bundle, short (1.5–2.5 cm), dense, 5+ years | ✚ the leader always dominates (excurrent); ✚ needle years above 5 |
| Larch | Cone like spruce but airy; needles in tufts on short shoots; yellow in autumn | as spruce, gravity 0.6, death 0.3; needle bundles of 20–40 | ✚ short-shoot tufts; ✚ a season colour setting |
| Cedar | Wide, layered, flat-topped tiers | kids 3, angle 80, lenSide 0.75, gravity 0.3, light 0.3, flat pads | ✚ a pad flattening setting |
| Juniper / cypress | Dense flame shape or a gnarled bonsai; scale foliage | high wobble 0.3, jitter 15, death 0.4 | ✚ scale-leaf foliage; ✚ deadwood (jin and shari) |

### Broadleaf trees

| Preset | Form | Starting settings | Needs |
|---|---|---|---|
| Oak | Wide crown, crooked heavy limbs, low first fork | kids 2, angle 45, deflect 0.6, lenLead 0.72, lenSide 0.72, wobble 0.25, jitter 14, gravity 0.4, light 0.4, oak bark | ✚ lobed leaf shape |
| Birch (**built**, first version) | Slender, light crown, thin hanging twigs | as built: angle 32, deflect 0.25, lenLead 0.86, gravity 0.5, light 0.2, prune 0.3, birch bark | ✚ gravity that acts on young wood (hanging twigs) |
| Weeping willow | Arching limbs, curtains of hanging shoots | as birch, very long thin end shoots, strong droop on young wood, narrow leaves | ✚ droop on young wood; ✚ narrow leaf shape |
| Beech | Smooth grey trunk, dense layered crown | kids 2, angle 40, deflect 0.35, phyllo random, death 0.2, many leaves, beech bark | |
| Wild maple (**built**) | Rounded crown, opposite pairs | as built: angle 40, deflect 0.4, gravity 0.25, light 0.6, prune 0.2, death 0.2 | |
| Cherry | Spreading vase shape, horizontal bark bands | kids 2, angle 50, deflect 0.7, light 0.5, cherry bark | ✚ blossom foliage |
| Acacia / umbrella thorn | Flat-topped umbrella over a bare trunk | kids 2, angle 55, deflect 0.8, light 1.2 (flattens the top), lenLead 0.7, prune 0.5 | ✚ fine compound leaves |
| Olive | Gnarled, twisting trunk, silver-grey foliage | wobble 0.35, jitter 16, death 0.35, grey-green leaves | ✚ twisted, hollowed trunk |
| Baobab | Very thick short trunk, stubby crown | baseR high, trunkLen high, depth 5, angle 60 | ✚ swollen trunk profile (pipe model plus extra girth) |
| Plane tree | Tall, wide crown, patchy bark | kids 2, angle 45, deflect 0.5, prune 0.3, plane bark | ✚ large palmate leaves |

### Shrubs, herbs and flowers (where joint domes suit)

| Preset | Form | Starting settings | Needs |
|---|---|---|---|
| Shrub | Many stems from the ground, round | trunkLen very low, kids 3 at the base, angle 30, death 0.2 | ✚ several stems from the base |
| Umbel (Queen Anne's lace, fennel) | Rays from one point, flat flower heads | kids 5–8 at each node (the leader floor keeps it growing), angle 25, equal lengths, domes on, flowers at tips | ✚ flower foliage |
| Branching herb / stem plant | Soft, rounded joints, leaves along the stem | domes on, continuous taper on, wobble 0.15, leaves along shoots instead of at the tips | ✚ leaves along the stem (a first herb species exists, with leaves at tips) |
| Palm, tree fern | No branching; a crown of fronds | depth 0–1, one axis | ✚ frond foliage (out of scope for the branch rule) |

## Next steps

1. **Hanging twigs:** a droop that acts on young wood, for birch and weeping willow.
2. More species from the catalogue that need no new features: oak, beech, cherry, plane tree, acacia.
3. The taper items still open: collars, the pipe model, and swept tubes for thick wood.
4. Birch diamond patches under branches, and the shaggy bark kind.
5. Schema follow-ups:
   - Let the engine read the nested spec directly, so `toEngine()` and the flat names can go.
   - Per-generation rule overrides (`form.byGen[n]`), so a tree can switch its rule partway up; an experimental-first lever.
