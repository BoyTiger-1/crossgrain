# Crossgrain

Tagline: Will it hold? A workbench for people who 3D print things that other people hang things on.

Tracks: Advanced Manufacturing & 3D Printing, Computational Materials

## Inspiration

Print a coat hook lying on its back and the layers run straight across the arm. Print it on its side and they run along it. Nearly the same plastic, about twice the strength in our model, and the slicer never mentions it. It tells you how many hours and how many grams.

Now think about whoever runs the printers at a school or a library. They print for other people. Somebody asks for six hooks, somebody else sends an STL, and at the end they get the question nobody can answer: how much can I hang on it? We started with a tool that answered that for one part. Then we built the rest of the job around it.

## What it does

Put a part on the bench, say what it has to hold, and click where it is screwed down and where it gets pulled. Crossgrain says one of these: good to go, turn it, thicken it, both, don't print it, or not for this. It gives the reason in a sentence and the lightest fix it found in one button. Pull the part yourself and it comes apart along the layer that failed.

Around that sits a workshop:

- **Jobs.** Who it is for, the load, how many, by when. Tickets move along a rail from "sort out first" to "out in the world".
- **Papers.** A before-you-print checklist, a job card, labels, and a safe-load sheet for the person who takes the part home. The sheet can also be a link, and the link holds the whole sheet, because there is no server.
- **Batch.** Drop a folder of STLs and get a verdict on each.
- **Fixes.** The same part printed several ways, standing on columns as tall as what each can hold every day. The sample shelf bracket goes from 11.1 kg to 28.6 kg at breaking point just by lying on its side. It can also find the smallest weak spot worth printing solid.
- **Parts wall.** Every part that worked, with versions and notes.
- **Printers and breaks.** Print a small strip, hang a bottle from it, pour in water until it snaps, and type in the grams. Or log a part that broke in real life. Both change the layer strength used for that printer with that filament, and the jobs waiting on it are worked out again.

If a flat part is already broken, a photo of the pieces next to a ruler becomes a new model.

Those kilograms are predictions from the model, not test results. If you say someone could get hurt, it refuses.

## How we built it

It is a static site: plain JavaScript modules, three.js for drawing, Vite for the build. There is no server and nothing is uploaded.

The solver is written from scratch. It cuts the part into about 14,000 cubes and solves for the stress using 8-node brick elements, conjugate gradients and multigrid, in a Web Worker. It solves three pulls, one along each axis, and mixes them for any other pull. That is why you can drag the cord in any direction without waiting.

Each cube then gets two checks: is the layer bond giving way, and is the plastic itself giving way? Print direction only affects the first check, so thousands of directions can be compared from one solve. The winner is solved again properly.

Solving takes a few seconds, and a queue of jobs can't wait for that every time. So each solve is boiled down to a handful of numbers: how much load the layers take, how much the plastic takes, volume, height and support. Change the printer, the filament or the load, and every verdict updates at once without solving again.

The workshop lives in IndexedDB with undo, and goes in and out as one file. Every picture of a part is drawn from its real shape, split where the model says it splits. The wood, the cutting mat and the enamel drawers were made in code too.

## Challenges we ran into

The first multigrid solver blew up instead of settling, because it used one fixed damping value everywhere. It now measures a safe value for each grid before it starts.

Finding fair test data was harder than writing the solver. Many papers report a tensile bar and stop there. We found one lab that broke 80 printed pegs in 16 versions and published all the settings, and we kept that set for checking.

Our first version was one clever screen, and it was not much use to someone with nine jobs due. We threw away its pages, kept the solver, and started again from a week in a workshop.

Breaking the hook on screen also went wrong late on. The weakest layer passed behind the screws, so the arm was "snapped" but still hanging in place. Now it looks for the nearest layer that actually lets the arm go, and a test snaps every sample part.

## Accomplishments that we're proud of

All 16 peg versions landed within a factor of two of the real breaking load, 11 of them within 1.5, with a typical miss of 1.37 times. No strength number was adjusted after seeing the results.

That is not a brilliant score and the app says so. Half the predictions were too high. Sharp corners with dense infill came out nearly twice too strong, and rounded corners with light infill came out nearly half too weak. The Manual plots every one of them. The everyday limit in the app is a fifth of the breaking weight because of those misses.

## What we learned

An average can flatter you. Our average error on the pegs is almost exactly zero, which sounds great until you see that it is two large errors cancelling out.

We also learned to keep fitting and checking apart. We have a second chart, PLA pulled at different angles, that looks like validation. It isn't quite, because two of its five points are inputs. The page labels it that way.

## What's next

The first job is to print and break our own hooks and brackets, since every check so far uses someone else's parts, and to sit with someone who runs a makerspace while they use it, which we have not done. After that: try the modifier file in several slicers, find whole-part break tests for PETG and ASA, and handle slow sagging under steady load, which the model leaves out and which matters a lot for PLA.

## Built with

javascript, three.js, webgl, web-workers, vite, node.js, indexeddb, html5, css3, playwright

## Impact and feasibility

More than a million entry-level 3D printers shipped in the first quarter of 2025 alone, according to CONTEXT. Many of them make hooks, brackets and replacement parts. Every part that snaps gets printed twice, and the cautious answer, printing solid, uses plastic where it does nothing. In our hook example, filling only the weak zone gets 89% of the solid strength with 31% less plastic. We have no measurement yet of how much waste this would avoid in real use.

It costs almost nothing to run. The site is static and the work happens on the user's device, so there are no servers to pay for or accounts to manage. A shared version for teams is what we would charge for. It is not built, and docs/BUSINESS.md says which parts of that plan are guesses. The code is MIT licensed.

It is for small everyday parts. It is not for anything that holds a person, hangs overhead, gets hot, or would hurt someone if it broke. That list is the first page of the Manual and is printed on every sheet and label.

## References

- Kuznetsov et al. 2019, Polymers 11(5) 760, https://doi.org/10.3390/polym11050760 (CC BY 4.0), the peg break tests
- Kuznetsov et al. 2018, Polymers 10(3) 313, https://doi.org/10.3390/polym10030313 (CC BY 4.0), layer bond for the peg tests
- Vanaei et al. 2023, Machines 11(12) 1086, https://doi.org/10.3390/machines11121086 (CC BY 4.0), PLA strength by angle
- Table of published PLA layer strengths in https://pmc.ncbi.nlm.nih.gov/articles/PMC8309656/ (CC BY)
- CNC Kitchen layer strength tests; Prusament and Bambu Lab data sheets (figures quoted with credit)
- Umetani and Schmidt 2013, https://doi.org/10.1145/2542355.2542361, earlier work on print direction
- Ulu et al. 2015, Journal of Mechanical Design 137, earlier work on print direction with finite elements
- Perroni-Scharf et al. 2025, SustainaPrint, https://doi.org/10.1145/3746059.3747640, earlier work on strengthening weak zones
- CONTEXT printer shipments, reported at https://www.tctmagazine.com/tariffs-fears-push-entry-level-3d-printer-shipments-in-q1-to-1-million/
