import { NextRequest } from "next/server";
import sharp from "sharp";
import { POST } from "./route";

const { user, put, create } = vi.hoisted(() => ({
  user: vi.fn(), put: vi.fn(), create: vi.fn(),
}));
vi.mock("@/src/modules/identity/infrastructure/session", () => ({ currentUser: user }));
vi.mock("@/src/modules/files/infrastructure/storage", () => ({ objectStorage: () => ({ put }) }));
vi.mock("@/src/infrastructure/database/prisma", () => ({ prisma: { uploadedAsset: { create } } }));
vi.mock("@/src/shared/env", () => ({ env: { DEMO_MODE: "false", DATABASE_URL: "postgresql://test", STORAGE_DRIVER: "s3", NEXT_PUBLIC_APP_URL: "http://localhost:3000" } }));

async function request() {
  const bytes = await sharp({ create: { width: 160, height: 200, channels: 4, background: "white" } }).png().toBuffer();
  const form = new FormData();
  form.set("purpose", "catalog");
  form.set("file", new File([Uint8Array.from(bytes)], "wrong-name.jpg", { type: "image/jpeg" }));
  return new NextRequest("http://localhost:3000/api/uploads", { method: "POST", body: form });
}

describe("administrator catalog upload endpoint", () => {
  beforeEach(() => { vi.clearAllMocks(); });
  it("refuses an anonymous catalog conversion", async () => {
    user.mockResolvedValue(null);
    expect((await POST(await request())).status).toBe(401);
    expect(put).not.toHaveBeenCalled();
  });
  it("refuses conversion privileges to a customer", async () => {
    user.mockResolvedValue({ id: "user", role: "CUSTOMER" });
    expect((await POST(await request())).status).toBe(403);
    expect(put).not.toHaveBeenCalled();
  });
  it("stores a correctly converted image for an admin", async () => {
    user.mockResolvedValue({ id: "admin", role: "ADMIN" });
    create.mockImplementation(async ({ data }) => ({ id: "asset-1", ...data }));
    const response = await POST(await request());
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ asset: { id: "asset-1", mimeType: "image/webp", width: 160, height: 200 } });
    expect(put).toHaveBeenCalledWith(expect.objectContaining({ contentType: "image/webp" }));
    expect(create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: "admin", mimeType: "image/webp", originalName: "wrong-name.jpg" }) });
  });
});
