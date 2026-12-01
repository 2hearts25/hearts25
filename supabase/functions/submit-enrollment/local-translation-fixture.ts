/** The existing exact-match synthetic translator, shared with the backend benchmark. */
export function createLocalFixtureTranslator(config: string, lang: string, attempt: number) {
  const fixtures = JSON.parse(config);
  return ({ field, record, sourceHash, text }: { field: string; record: number | null; sourceHash: string; text: string }) => {
    const row = fixtures[lang]?.[field]?.find((entry: any) => entry.text === text);
    if (!row || (row.failFirst && attempt === 0)) throw new Error("Fixture unavailable");
    return { field, record, sourceHash, english: row.english, sourceLanguage: row.language, version: "synthetic-v1", ...(row.uncertain === true ? { uncertain: true } : {}) };
  };
}
