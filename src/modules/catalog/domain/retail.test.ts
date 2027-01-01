import { readFileSync } from "node:fs";
import { expect,it } from "vitest";
import { matchesSearch } from "./search";

const sql = readFileSync("prisma/migrations/20270101010000_artprint_catalog/migration.sql","utf8");
const items: [string,string,string,[string,number][],string,string][] = JSON.parse(sql.split("$rows$")[1]!);
it("keeps unique retail models and valid editable variants",()=>{
  expect(items.length).toBe(124);
  for(const column of [0,5]) expect(new Set(items.map(row=>row[column])).size).toBe(items.length);
  for(const [,title,,variants,,slug] of items){
    expect(title.length).toBeLessThanOrEqual(120);
    expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(new Set(variants.map(([name])=>name)).size).toBe(variants.length);
    expect(variants.length).toBeGreaterThan(0);
    for(const [,amount] of variants) expect(amount).toBeGreaterThanOrEqual(1000);
  }
});
it("offers both panel thicknesses and separate plain and printed sheets in each size",()=>{
  for(const size of ["10 × 15","20 × 30","30 × 40","40 × 60"]){
    const group=items.filter(row=>row[4]===size);
    expect(group).toHaveLength(3);
    const panel=group.find(row=>row[2].startsWith("mdf"))!;
    expect(panel[3][1]![1]).toBeGreaterThan(panel[3][0]![1]!);
    expect(matchesSearch([panel[1]],size.replace(" × ","x"))).toBe(true);
    expect(group.filter(row=>matchesSearch([row[1]],"lamina"))).toHaveLength(2);
  }
});
