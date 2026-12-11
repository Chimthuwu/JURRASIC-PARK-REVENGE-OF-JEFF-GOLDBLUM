// Every number that changes how the game feels, with its limits. Saved values live in
// tuning.json at the project root. Volley OS's tuning panel edits only what is listed here.
export async function createTuning(schema, url = './tuning.json') {
  let saved = {};
  try { const reply = await fetch(url); if (reply.ok) saved = await reply.json(); } catch { /* defaults */ }
  const values = {};
  const fits = (key, value) => {
    const field = schema[key];
    if (!field) return false;
    if (typeof field.value === 'boolean') return typeof value === 'boolean';
    return Number.isFinite(value) && value >= (field.min ?? -Infinity) && value <= (field.max ?? Infinity);
  };
  for (const [key, field] of Object.entries(schema)) values[key] = fits(key, saved[key]) ? saved[key] : field.value;
  return {
    values,
    schema: () => Object.entries(schema).map(([key, field]) => ({ key, label: field.label || key, type: typeof field.value === 'boolean' ? 'boolean' : 'number',
      value: values[key], default: field.value, min: field.min, max: field.max, step: field.step })),
    set(key, value) { if (!fits(key, value)) return false; values[key] = value; return true; },
    reset() { for (const [key, field] of Object.entries(schema)) values[key] = field.value; },
  };
}
