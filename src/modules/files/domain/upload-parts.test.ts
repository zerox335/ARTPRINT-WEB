import { expectedPartSize, partCount, PART_BYTES, UPLOAD_LIMIT } from "./upload-parts";
describe("bounded upload parts", () => {
  it("splits full-size originals without truncation", () => {
    expect(partCount(UPLOAD_LIMIT)).toBe(4);
    expect(Array.from({length:4},(_,i)=>expectedPartSize(UPLOAD_LIMIT,i)).reduce((a,b)=>a+b)).toBe(UPLOAD_LIMIT);
  });
  it("rejects invalid and extra parts", () => {
    expect(expectedPartSize(PART_BYTES,1)).toBe(0);
    expect(expectedPartSize(UPLOAD_LIMIT+1,0)).toBe(0);
    expect(expectedPartSize(10,-1)).toBe(0);
  });
});
