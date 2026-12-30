import sharp from "sharp";
import { normalizeCatalogImage } from "../domain/catalog-image";
import { readUpload, ReserveFull, saveUpload } from "./image-reserve";

const mock = vi.hoisted(() => ({
  put: vi.fn(), get: vi.fn(), create: vi.fn(), query: vi.fn(), execute: vi.fn(),
}));
vi.mock("./storage", () => ({ objectStorage: () => ({ put: mock.put, get: mock.get }) }));
vi.mock("@/src/infrastructure/database/prisma", () => {
  const tx = { uploadedAsset: { create: mock.create }, $executeRaw: mock.execute, $queryRaw: mock.query };
  return { prisma: { ...tx, $transaction: (fn: (client: typeof tx) => unknown) => fn(tx) } };
});

const data = { storageKey: "originals/image.webp", originalName: "image.webp", mimeType: "image/webp", sizeBytes: 1, sha256: "test", status: "READY" } as const;
describe("image reserve", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mock.create.mockImplementation(({ data }) => ({ ...data, id: "asset" }));
  });
  it.each(["SignatureDoesNotMatch", "InvalidAccessKeyId"])("preserves the optimized mockup after %s", async name => {
    const bytes = await sharp({ create: { width: 90, height: 80, channels: 4, background: "#ffffff00" } }).png().toBuffer();
    const image = await normalizeCatalogImage(new File([Uint8Array.from(bytes)], "img.jpg", { type: "image/jpeg" }));
    mock.put.mockRejectedValue(Object.assign(new Error(), { name }));
    mock.query.mockResolvedValueOnce([{ used: BigInt(0) }]).mockResolvedValueOnce([{ body: image.bytes }]);
    const asset = await saveUpload({ ...data, sizeBytes: image.sizeBytes, userId: "admin" }, image.bytes, true);
    expect(asset.storageKey).toBe("reserve/" + data.storageKey);
    expect(mock.execute).toHaveBeenLastCalledWith(expect.anything(), "asset", true, image.bytes);
    expect(await readUpload(asset)).toEqual({ contentType: "image/webp", bytes: image.bytes });
    expect(mock.get).not.toHaveBeenCalled();
  });
  it("limits guest storage before creating a record", async () => {
    mock.put.mockRejectedValue(Object.assign(new Error(), { name: "SignatureDoesNotMatch" }));
    mock.query.mockResolvedValue([{ used: BigInt(16 * 1024 * 1024) }]);
    await expect(saveUpload(data, Buffer.from("x"), false)).rejects.toBeInstanceOf(ReserveFull);
    expect(mock.create).not.toHaveBeenCalled();
  });
  it("keeps S3 as primary and surfaces unrelated failures", async () => {
    const asset = await saveUpload(data, Buffer.from("x"), false);
    await readUpload(asset);
    expect(mock.get).toHaveBeenCalledWith(data.storageKey);
    mock.put.mockRejectedValue(new Error("unexpected"));
    await expect(saveUpload(data, Buffer.from("x"), true)).rejects.toThrow("unexpected");
    expect(mock.execute).not.toHaveBeenCalled();
  });
});
