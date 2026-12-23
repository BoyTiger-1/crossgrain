// Plain colours for the picture: grey-white at rest, amber to red where it is pulled, blue where it is squashed.
const STOPS = [[-1, 0x1f4fb0], [-.55, 0x6f9fd8], [0, 0xe9e5dc], [.42, 0xf3b64a], [.75, 0xe2562a], [1, 0xa1142c]], ch = (h, i) => (h >> (16 - 8 * i)) & 255;
export function heatRGB(s) { s = Math.max(-1, Math.min(1, s)); let k = 1; while (k < STOPS.length - 1 && STOPS[k][0] < s) k++; const [a, A] = STOPS[k - 1], [b, B] = STOPS[k], t = (s - a) / (b - a); return [0, 1, 2].map(i => (ch(A, i) + (ch(B, i) - ch(A, i)) * t) / 255); }
export const heat = s => heatRGB(s).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
export const heatCss = s => '#' + heatRGB(s).map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
