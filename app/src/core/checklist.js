// What to look at before pressing print and before handing it over, taken from this job's own settings.
export function checklist({ walls, infill, zoned, sum, layer = .2, filament = 'the filament' }) {
  return [
    { id: 'up', when: 'before', text: 'It lies on the bed exactly like the picture. Auto-rotate is off.' },
    { id: 'set', when: 'before', text: `${walls} walls, ${infill}% infill, ${layer} mm layers.` },
    ...(zoned ? [{ id: 'zone', when: 'before', text: 'The solid zone is loaded as a modifier at 100% infill.' }] : []),
    { id: 'sup', when: 'before', text: sum && sum.support > 2000 ? 'Supports are on.' : 'Supports are off, or only under small overhangs.' },
    ...(sum && sum.contact < 100 ? [{ id: 'brim', when: 'before', text: 'A brim is on. It has very little touching the bed.' }] : []),
    { id: 'roll', when: 'before', text: `${filament} is loaded and dry. Damp filament bonds badly.` },
    { id: 'first', when: 'before', text: 'The first layer stuck down all the way round.' },
    { id: 'look', when: 'after', text: 'No gaps, splits or shifted layers when you bend the light across it.' },
    { id: 'load', when: 'after', text: 'Loaded slowly to its everyday weight, close to the floor, and nothing creaked.' },
  ];
}
