// "What to do next", worked out from the jobs themselves.
const RANK = { late: 0, soon: 1, done: 2, todo: 3, printing: 4, ask: 5 };
export const daysTo = (due, today) => due ? Math.round((Date.parse(due) - Date.parse(today)) / 864e5) : null;
/** Which rail a job hangs on. A job that has not passed cannot reach the printer. */
export const lane = (j, call) => j.state === 'todo' ? (call === 'go' ? 'print' : 'fix') : j.state;
export function nextUp(jobs, callOf, today) {
  const out = [];
  for (const j of jobs) {
    const d = daysTo(j.due, today), call = callOf(j), when = d === null ? '' : d < 0 ? `${-d} ${d === -1 ? 'day' : 'days'} late` : d === 0 ? 'due today' : d === 1 ? 'due tomorrow' : `due in ${d} days`; let verb, rank;
    if (j.state === 'todo') { verb = { go: 'Print', turn: 'Turn', thicken: 'Thicken', both: 'Turn', no: 'Rethink', never: 'Refuse' }[call] || 'Check'; rank = RANK.todo; }
    else if (j.state === 'printing') { verb = 'Look in on'; rank = RANK.printing; }
    else if (j.state === 'done') { verb = 'Hand over'; rank = RANK.done; }
    else if (j.state === 'out' && j.ask && daysTo(j.ask, today) <= 0) { verb = 'Ask about'; rank = RANK.ask; }
    else continue;
    if (j.state !== 'out' && d !== null) rank = d < 0 ? RANK.late : d <= 1 ? RANK.soon : rank;
    out.push({ id: j.id, verb, name: j.name, who: j.who, when, late: d !== null && d < 0 && j.state !== 'out', rank, d: d ?? 999, call });
  }
  return out.sort((a, b) => a.rank - b.rank || a.d - b.d);
}
