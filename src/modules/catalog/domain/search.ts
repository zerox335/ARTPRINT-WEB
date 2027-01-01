const aliases: Record<string, string[]> = {
  termo: ["termo", "botella", "botilito", "caramañola", "lata metálica"],
  termos: ["termo", "botella", "botilito", "caramañola", "lata metálica"],
  lamina: ["lámina","lamina"], laminas: ["lámina","lamina"], lampara: ["lámpara","lampara"],
  carnet: ["carnet","carné"], carnets: ["carnet","carné"], retablos: ["retablo"],
  camisa: ["camisa", "camiseta"], camisetas: ["camisa", "camiseta"],
  taza: ["taza", "mug", "pocillo"], tazas: ["taza", "mug", "pocillo"],
  mugs: ["mug", "taza", "pocillo"], mug: ["mug", "taza", "pocillo"],
  carcasa: ["carcasa", "funda", "case"], fundas: ["carcasa", "funda", "case"],
};

export const searchTerms = (value?: string) => (value ?? "").trim().slice(0, 100).replace(/(\d)\s*[x×X]\s*(?=\d)/g,"$1 ").toLocaleLowerCase("es").split(/\s+/).filter(Boolean).slice(0, 6).map(word => aliases[word] ?? [word]);
export function matchesSearch(fields: (string | undefined)[], query?: string) {
  const corpus = fields.filter(Boolean).join(" ").toLocaleLowerCase("es");
  return searchTerms(query).every(terms => terms.some(term => corpus.includes(term)));
}
export function catalogFilter(value: unknown, max = 100): string | undefined {
  return typeof value === "string" ? value.trim().slice(0,max) || undefined : undefined;
}
