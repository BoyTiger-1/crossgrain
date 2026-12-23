# Why this idea

## The problem

A desktop 3D print is a stack of thin layers, and the joint between two layers is much weaker than the plastic itself. In published PLA tests the difference is often two to one or more. A coat hook printed lying on its back puts those joints right across the arm. Printed on its side, the same hook with nearly the same plastic holds about twice as much in our model.

The slicer, the program that prepares every print, does not show this. It shows time and grams. So people find out by breaking the part, and then print it again, usually solid, which costs more plastic and may still have the layers the wrong way round.

CONTEXT counted more than a million entry-level printers shipped in the first quarter of 2025 alone ([TCT Magazine](https://www.tctmagazine.com/tariffs-fears-push-entry-level-3d-printer-shipments-in-q1-to-1-million/)).

## Who it is for

People who print things to use: replacement parts, hooks, brackets, handles. School workshops, libraries and repair cafes where one person prints for many. They have an STL and a slicer, and most have never opened a simulation program.

## Ideas we compared

| Idea | Useful to | Why we did or did not pick it |
| --- | --- | --- |
| **Predict where a print snaps, then turn it or fill only the weak zone** | Anyone with a 3D printer | Picked. The physics can run in a browser, there are open break tests to check against, and the result is a file you can print today. |
| Concrete curing and strength from weather | Small builders | Real need, but contractor apps for concrete maturity already exist, and a wrong answer could collapse something. |
| Phone battery ageing from charging habits | Everyone | No way to check a prediction for one person's phone. Many battery entries exist. |
| Cardboard furniture strength in damp air | Shelters, schools | Close second. Board properties vary so much that every user would need lab data first. |
| How thin a food wrapper can be | Packaging designers | Good open permeability data, but almost nobody watching a demo could use it. |
| Ice pack and cool box planner | Vaccine and food transport | Safety critical, and guidance already comes from health agencies. |
| Earth brick mix from a jar test | Self builders | Lovely physics, but the strength step from soil mix to brick has very wide scatter. |
| Glue joint calculator | Makers | The classic solution is a formula. A page with a formula is not a product. |
| Clay pot cooler designer | Hot, dry regions | Several calculators exist and the main limit is humidity, not material. |

## What already exists

We looked for this before building it. None of the ingredients is new on its own.

- [Umetani and Schmidt (2013)](https://dl.acm.org/doi/10.1145/2542355.2542361) showed cross-section analysis for choosing a print direction, later patented by Autodesk.
- Ulu, Korkmaz, Yay, Ozdoganlar and Kara (2015, Journal of Mechanical Design 137) used finite elements and a surrogate model to find the strongest build direction. It is a research method, with no public tool that we found.
- Teton Smart Slice was a paid plug-in for the Cura slicer that tuned settings to a load. Its listing said it was unavailable when we checked.
- Stratasys and Novineer sell strength simulation for industrial printers.
- Strecs3D is a free desktop program that varies infill, but you must bring a stress result from other simulation software.
- [SustainaPrint](https://hcie.csail.mit.edu/research/SustainaPrint/sustainaprint.html) (MIT, 2025) prints weak zones in a stronger filament and includes a home test kit.
- IsItPrintable runs in the browser and checks if a model can be printed, not if it will hold.

What we did not find is one free page that takes an STL or a photo of a broken part, solves the stress on the user's own device, compares every print direction, gives back a file for the weak zone, and can be corrected with the user's own test strips. We also did not find a similar Devpost entry. Our search was a few days of looking, not proof that none exists.

## Why a judge may not have seen it

Most materials entries stop at a dashboard of properties or a model trained on a table. This one takes a part you can hold, breaks it on the screen, and shows how wrong it was on 80 real pegs a lab broke.
