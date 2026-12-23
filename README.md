# Crossgrain

See where a 3D print snaps before you print it.

![The coat hook on the home page, coloured by stress](docs/home-1440.png)

A 3D print is a stack of layers, and it usually splits between them. Crossgrain takes a part, works out the stress inside it, and shows which layer lets go and at what weight. Then it helps you fix it: turn the part so the layers run the strong way, or print only the weak zone solid.

It runs entirely in the browser. No account, no upload, no server.

**These are estimates.** In our test against real broken parts the model was off by up to a factor of two. Do not use it for anything that holds a person, hangs overhead, or would hurt someone if it broke.

## Try it

1. On the home page, drag the white ball under the hook until it snaps. Pick "On its side" and pull again.
2. Go to Check a part. Choose one of five parts or open your own STL, then click where it is held and where it is pulled.
3. "Find a better way up" compares every direction. "Fill it" finds the smallest zone worth printing solid.
4. "Take it away" gives you the turned STL, a second STL to load as a slicer modifier, and a one-page sheet.

There are two more tools. Trace turns a photo of a snapped flat part, with a ruler beside it, into a new STL. Printer lets you break small test strips with a bottle of water and uses the results in place of the typical layer strength.

To run it, see [RUN.md](RUN.md).

## How the model works

The part is cut into about 14,000 cubes. Cells near the surface are walls. The rest carry the infill, with stiffness and strength scaled by density to the power 1.5. A finite element solver (8-node bricks with incompatible modes, conjugate gradients, geometric multigrid) runs in a Web Worker for a unit pull along each axis. Any other pull is a mix of those three, so dragging the cord needs no new solve.

Every cube is then asked two questions:

- Does the pull across the layers, combined with the slide along them, beat the layer bond?
- Does the largest stretch or squeeze beat the plastic itself?

The first cube to fail sets the breaking weight. Only the first question depends on print direction, so thousands of directions can be compared from one solve. The chosen direction is solved again with its own walls and skins.

To strengthen a part, the most loaded cubes are made solid, the part is solved again, and this repeats at several sizes. The suggestion is the lightest zone with 90% of the possible gain.

The colours follow the ones engineers see when clear plastic is stressed between polarising filters. They are computed from the visible spectrum but used as a plain pull and squash scale.

## How well it works

`npm run validate` reruns all of this and writes the numbers shown on the Proof page.

### Checked against data it was not fitted to

Kuznetsov and co-workers printed a peg on a plate 16 ways, five copies each, and broke all 80. Crossgrain was given the shape, walls, infill and one layer strength (50.5 MPa) from the same lab's earlier bend tests. No strength number was changed after seeing the result.

| | |
| --- | --- |
| Builds within a factor of 2 | 16 of 16 (worst 1.96) |
| Builds within a factor of 1.5 | 11 of 16 |
| Typical miss | 1.37 times |
| Average bias | 1.00 |
| Rank correlation | 0.78 |
| Predicted too strong | 8 of 16 |

The average bias looks better than the model is, because two opposite errors cancel. Sharp-cornered pegs with 60% infill were predicted too strong, up to 701 N against a measured 357 N. Rounded pegs with 20% infill were predicted too weak, down to 321 N against 620 N. The cubes blur a sharp corner, and the simple infill rule does not capture how a rounded corner carries load into the walls.

Two caveats. How the peg was clamped and pushed was read from the paper's figure. And after this test we set the everyday limit (one fifth of the breaking weight) and the width of the range from these same misses, so those two have no separate check.

### Not an independent check

- PLA pulled at five angles to the layers (Vanaei et al.): the 0° and 90° values are inputs, and the shear ratio of 0.75 was chosen with the middle points in view. The curve is still up to 36% too low in the middle, which errs on the careful side.
- PETG and ASA layer strengths use one maker's published ratios. No whole-part test was found for either.
- The typical PLA layer bond is the median of published values.

### Checked against theory

- A bending beam deflects 96 to 98% of the textbook value, and its stress is within 0.1%.
- Around a hole, the stress peak is 2.07 to 2.65 times the pull, against 3.10 at the true edge. It matches theory for the centre of the nearest cube. Peaks at small notches are therefore too low.
- With finer cubes the solid hook's breaking weight falls: going from about 17,000 to 65,000 cubes takes off 8% printed on its back and 20% on its side. The app uses about 14,000, so expect the same direction of error.

### Left out

Creep, heat, sunlight, moisture, repeated loads, impacts, crushing under screws, and strand direction inside a layer. We have not printed and broken any parts ourselves. The modifier file has not been tried in a real slicer. Support volume is a rough estimate.

## Tests

- `npm test`: 23 unit tests of the solver, strength rules, tracing, calibration and file export.
- `npm run e2e`: 15 browser tests that use the pages with a mouse, a keyboard, a phone-sized screen and reduced motion.

The browser tests ran in headless Chromium only. Safari, Firefox and real phones are untested.

## Code

- `app/src/core` has the physics and geometry, with no page code in it: `fem.js`, `voxel.js`, `strength.js`, `analyse.js`, `reinforce.js`, `mesh.js`, `trace.js`, `printer.js`.
- `app/src/stage.js` and `rig.js` draw the part and let you pull on it.
- `app/src/pages` has one file per page.
- `app/scripts` has the validation run and the saved solutions for the sample parts.
- [IDEA.md](IDEA.md) covers the other ideas we weighed up and what already exists.

## Data and licences

Only published numbers were used. No dataset files, photos or figures from these sources are in this repository.

| Source | Used for | Licence |
| --- | --- | --- |
| Kuznetsov et al. 2019, [Polymers 11(5) 760](https://doi.org/10.3390/polym11050760) | Peg tests | CC BY 4.0 |
| Kuznetsov et al. 2018, [Polymers 10(3) 313](https://doi.org/10.3390/polym10030313) | Bond strength for the peg test | CC BY 4.0 |
| Vanaei et al. 2023, [Machines 11(12) 1086](https://doi.org/10.3390/machines11121086) | PLA strength at five angles | CC BY 4.0 |
| [PMC8309656](https://pmc.ncbi.nlm.nih.gov/articles/PMC8309656/) | Its table of earlier PLA layer strengths | CC BY |
| CNC Kitchen test results | Six breaking loads for PLA, PETG and ASA, quoted with credit | Not openly licensed |
| Prusament PLA and PETG, Bambu Lab ASA data sheets | Strength figures, quoted | Manufacturer documents |

Crossgrain's code is MIT licensed. three.js and Vite are MIT. The Funnel Display and Funnel Sans fonts are under the SIL Open Font License.

The five sample parts, the broken bracket picture and the icon were made for this project.

## References

- Umetani and Schmidt 2013, [Cross-sectional structural analysis for 3D printing optimization](https://doi.org/10.1145/2542355.2542361)
- Ulu et al. 2015, Enhancing the structural performance of additively manufactured objects through build orientation optimization, Journal of Mechanical Design 137. Source of the squeeze to stretch strength ratio.
- Perroni-Scharf et al. 2025, [SustainaPrint](https://doi.org/10.1145/3746059.3747640)
- Wyman, Sloan and Shirley 2013, Simple analytic approximations to the CIE XYZ color matching functions, JCGT 2(2)

## AI use

Claude, an AI model by Anthropic, was used throughout: research, code, tests, design and these documents.
