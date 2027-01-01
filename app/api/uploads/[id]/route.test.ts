const mocks = vi.hoisted(() => ({ findAsset: vi.fn(), publicAsset: vi.fn(), currentUser: vi.fn(), guestHash: vi.fn(), proof: vi.fn(), getObject: vi.fn() }));
vi.mock("@/src/infrastructure/database/prisma", () => ({ prisma: { uploadedAsset: { findFirst: mocks.findAsset }, designProof: { findFirst: mocks.proof } } }));
vi.mock("@/src/modules/files/infrastructure/storage", () => ({ objectStorage: () => ({ get: mocks.getObject }) }));
vi.mock("@/src/modules/files/application/public-catalog-asset", () => ({ isPublicCatalogAsset: mocks.publicAsset }));
vi.mock("@/src/modules/identity/infrastructure/session", () => ({ currentUser: mocks.currentUser }));
vi.mock("@/src/modules/files/application/asset-access", async (importOriginal) => ({ ...await importOriginal<typeof import("@/src/modules/files/application/asset-access")>(), guestAssetHash: mocks.guestHash }));
import { GET } from "./route";
const request = new Request("https://example.com/api/uploads/private");
const context = { params: Promise.resolve({ id: "private" }) };
describe("private upload route", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findAsset.mockResolvedValue({ id: "private", userId: "owner", guestTokenHash: null, storageKey: "private-file" });
    mocks.publicAsset.mockResolvedValue(false);
    mocks.getObject.mockResolvedValue({ bytes: new Uint8Array([1, 2]), contentType: "image/png" });
  });
  it("does not read storage for a stranger", async () => {
    mocks.currentUser.mockResolvedValue({ id: "stranger", role: "CUSTOMER" });
    expect((await GET(request, context)).status).toBe(404);
    expect(mocks.getObject).not.toHaveBeenCalled();
  });
  it("serves the owner without public caching", async () => {
    mocks.currentUser.mockResolvedValue({ id: "owner", role: "CUSTOMER" });
    const response = await GET(request, context);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
});
