async function loadRefsData() {
  if (typeof process !== 'undefined' && process.versions?.node) {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const filePath = path.resolve('src/data/theory_refs.json');
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  }
  const resp = await fetch(new URL('./theory_refs.json', import.meta.url));
  if (!resp.ok) throw new Error(`Failed to load theory_refs.json: ${resp.status}`);
  return resp.json();
}

const rawList = await loadRefsData();

export const THEORY_REFS = Object.freeze(
  rawList.map((item) => Object.freeze({ ...item }))
);
