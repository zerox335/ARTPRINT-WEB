const aliases: Record<string, string[]> = {
  camisa: ["camisa", "camiseta"], camisetas: ["camisa", "camiseta"],
  taza: ["taza", "mug", "pocillo"], tazas: ["taza", "mug", "pocillo"],
  mugs: ["mug", "taza", "pocillo"], mug: ["mug", "taza", "pocillo"],
  carcasa: ["carcasa", "funda", "case"], fundas: ["carcasa", "funda", "case"],
};

export const searchTerms = (value?: string) => (value ?? "").trim().slice(0, 100).toLocaleLowerCase("es").split(/\s+/).filter(Boolean).slice(0, 6).map(word => aliases[word] ?? [word]);
export function matchesSearch(fields: (string | undefined)[], query?: string) {
  const corpus = fields.filter(Boolean).join(" ").toLocaleLowerCase("es");
  return searchTerms(query).every(terms => terms.some(term => corpus.includes(term)));
}
export function catalogFilter(value: unknown, max = 100): string | undefined {
  return typeof value === "string" ? value.trim().slice(0,max) || undefined : undefined;
}
