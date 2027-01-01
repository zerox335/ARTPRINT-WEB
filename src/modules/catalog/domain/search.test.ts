import { catalogFilter, matchesSearch, searchTerms } from "./search";
describe("catalog search", () => {
  it("matches all words and synonyms", () => {
    expect(matchesSearch(["Mug cerámico", "blanco"],"taza blanco")).toBe(true);
    expect(matchesSearch(["Carcasa iPhone 11"],"mug")).toBe(false);
    expect(matchesSearch(["Camiseta", "SKU BLU-XL"],"camisa BLU-XL")).toBe(true);
  });
  it("normalizes untrusted query values and bounds input", () => {
    expect(catalogFilter(["mug","shirt"])).toBeUndefined();
    expect(catalogFilter("  ")).toBeUndefined();
    expect(searchTerms("a b c d e f g")).toHaveLength(6);
  });
});
