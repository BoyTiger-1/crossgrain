# Crossgrain

A workbench for people who 3D print things that other people hang things on.

![The bench: will it hold?](docs/home.png)

A 3D print is a stack of layers, and it usually splits between them. A slicer tells you hours and grams, never that. Crossgrain works out where a part would let go and at what weight, says what to do about it in plain words, and then carries the job through: who it is for, what to check before printing, and what to tell the person who takes it home.

It is for whoever runs the printers in a school, a library or a small print farm. It runs entirely in the browser. No account, no upload, no server.

**These are estimates.** In our test against real broken parts the model was off by up to a factor of two. **Do not use it for anything that holds a person, hangs overhead, or would hurt someone if it broke.** The app refuses those jobs.

## Try it

1. Hang a wet coat on the hook. It says "Turn it". Press the button, and it holds.
2. Press "See a workshop in use" for a made-up workshop with jobs, parts and filament in it.
3. Open the first job. Fix it, tick the checklist, print the card, the labels and the safe-load sheet.

## What is in it

| Drawer | |
| --- | --- |
| Bench | One part on a stand. Click where it is held and pulled, or have it marked for you. Go, turn it, thicken it, both, or don't print it, with the reason |
| Jobs | Who, what load, how many, by when. Tickets move from "sort out first" to "out in the world". Dates export to a calendar file |
| Parts | A library with versions and notes. Any part saves as one file |
| Batch | Many STLs at once, each with a verdict. Fix all that can be fixed, turn the good ones into jobs |
| Fixes | The same part printed several ways, standing on columns as tall as what each can hold. Limit, grams and minutes. Any angle, or only the weak spot solid |
| Printers | Printers and rolls. Break small strips with a bottle of water, and every job on that printer is worked out again |
| Breaks | Log a real break and compare it with the prediction. Slow breaks between layers teach the printer |
| Manual | What never to print, every validation result including the misses, how it works, and your data in and out |

Also: a photo of a snapped flat part beside a ruler becomes a new STL, a safe-load sheet can be sent as a link that holds the whole sheet, and almost everything can be undone.

To run it, see [RUN.md](RUN.md). For the thinking, see [docs/PRODUCT.md](docs/PRODUCT.md), [docs/BUSINESS.md](docs/BUSINESS.md) and [docs/FIRST_RUN.md](docs/FIRST_RUN.md).

| | |
| --- | --- |
| ![Jobs on the rail](docs/jobs.png) | ![Fixes side by side](docs/fixes.png) |
| ![Testing a printer with water](docs/printers.png) | ![What never to print](docs/manual.png) |

The strips and breaks in our pictures were typed in to show the pages. They are not measurements.

## How the model works

The part is cut into about 14,000 cubes. Cells near the surface are walls. The rest carry the infill, with stiffness and strength scaled by density to the power 1.5. A finite element solver (8-node bricks with incompatible modes, conjugate gradients, geometric multigrid) runs in a Web Worker for a unit pull along each axis. Any other pull is a mix of those three, so dragging the cord needs no new solve.

Every cube is then asked two questions:

- Does the pull across the layers, combined with the slide along them, beat the layer bond?
- Does the largest stretch or squeeze beat the plastic itself?

The first cube to fail sets the breaking weight. Only the first question depends on print direction, so thousands of directions can be compared from one solve. The chosen direction is solved again with its own walls and skins.

To strengthen a part, the most loaded cubes are made solid, the part is solved again, and this repeats at several sizes. The suggestion is the lightest zone with 90% of the possible gain.

The bench colours are a plain scale: blue where the part is squashed, amber to red where it is pulled. A second view borrows the colours engineers see when clear plastic is stressed between polarising filters.

### From a number to a verdict

- The everyday limit is one fifth of the breaking weight. "Good to go" means the load is within it.
- If it is not, the app tries laying the part down another way, then more walls, then more infill, and offers the first that passes. It checks each with its own solve.
- "Someone could get hurt" is always refused, whatever the number.
- Each solve is kept as a small summary, so changing the printer, filament or load gives a new verdict at once.

### How a printer is learned

The layer bond starts at the median of published values with their spread. Each strip and each slow break between layers pulls it towards what was seen, on a log scale. A strip is given 18% noise. A whole part is given more, because it carries the model's own typical miss as well. The spread never drops below 12%. Knocks, long hangs and breaks across the layers are kept as notes and change nothing. The two noise figures are our judgement, not fitted.

Minutes are a rough guess from volume, layer height and flow, for comparing versions. Real times you type in correct them per printer.

## How well it works

`npm run validate` reruns all of this and writes the numbers shown in the Manual.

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

- `npm test`: @UNIT@ unit tests of the solver, strength rules, tracing, verdicts, calibration, checklist, calendar and file export.
- `npm run e2e`: @E2E@ browser tests. They follow a job from request to hand-over, print the papers, open a shared sheet, check a batch with a damaged file in it, log breaks, undo, export and import a workshop, and check every page at four sizes for sideways scroll, unnamed controls and tiny text.

The browser tests ran in headless Chromium only. Safari, Firefox and real phones are untested.

## Code

- `app/src/core` has the physics, geometry and rules, with no page code in it. `fem.js`, `voxel.js`, `strength.js` and `analyse.js` are the solver. `advice.js`, `calibrate.js`, `summary.js` and `estimate.js` turn its results into verdicts.
- `app/src/shop.js` is the workshop: one document in IndexedDB, with undo. `engine.js` connects it to the solver.
- `app/src/stage.js` and `rig.js` draw the part and let you pull on it.
- `app/src/pages` has one file per page.
- `app/scripts` has the validation run, the saved solutions and verdict table for the samples, and the texture generator.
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

Crossgrain's code is MIT licensed. three.js and Vite are MIT. The Rokkitt and Overpass fonts are under the SIL Open Font License.

The five sample parts, the broken latch picture, the textures and the icon were made for this project.

## References

- Umetani and Schmidt 2013, [Cross-sectional structural analysis for 3D printing optimization](https://doi.org/10.1145/2542355.2542361)
- Ulu et al. 2015, Enhancing the structural performance of additively manufactured objects through build orientation optimization, Journal of Mechanical Design 137. Source of the squeeze to stretch strength ratio.
- Perroni-Scharf et al. 2025, [SustainaPrint](https://doi.org/10.1145/3746059.3747640)
- Wyman, Sloan and Shirley 2013, Simple analytic approximations to the CIE XYZ color matching functions, JCGT 2(2)
