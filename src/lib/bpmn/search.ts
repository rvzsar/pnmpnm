export interface SearchEntry {
  id: string;
  name: string;
  type: string;
  typeLabel: string;
  documentation?: string;
}

const DEFAULT_LIMIT = 50;

/**
 * Filters the cached diagram index for a query. The index itself is built by
 * the editor controller on diagram changes; this function only scores plain
 * data, so it stays cheap enough to run per keystroke.
 */
export function searchEntries(
  entries: readonly SearchEntry[],
  query: string,
  limit = DEFAULT_LIMIT
): SearchEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const matches: Array<{ entry: SearchEntry; score: number }> = [];
  for (const entry of entries) {
    const score = scoreEntry(entry, needle);
    if (score > 0) matches.push({ entry, score });
  }

  matches.sort(
    (a, b) =>
      b.score - a.score ||
      a.entry.name.localeCompare(b.entry.name, 'ru') ||
      a.entry.id.localeCompare(b.entry.id)
  );

  return matches.slice(0, limit).map((match) => match.entry);
}

function scoreEntry(entry: SearchEntry, needle: string): number {
  const name = entry.name.toLowerCase();
  const id = entry.id.toLowerCase();
  const type = entry.typeLabel.toLowerCase();
  const documentation = (entry.documentation ?? '').toLowerCase();

  if (name === needle) return 100;
  if (name.startsWith(needle)) return 80;
  if (name.includes(needle)) return 60;
  if (id.startsWith(needle)) return 50;
  if (id.includes(needle)) return 40;
  if (type.startsWith(needle)) return 30;
  if (type.includes(needle)) return 20;
  if (documentation.includes(needle)) return 10;
  return 0;
}
