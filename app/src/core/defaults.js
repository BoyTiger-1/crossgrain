export const SHELL = { wall: 1.2, skin: 1.0, infill: 0.15 };
export const BEAD = 0.4; // one wall line, mm
export const shellOf = (walls, infill) => ({ wall: walls * BEAD, skin: 1.0, infill: infill / 100 });
/** Everyday limit as a share of the expected breaking load. See the Limits page for the reasoning. */
export const EVERYDAY = 0.2;
/** Typical miss of the model on whole parts it had never seen (Proof page). */
export const MISS = 1.37;
