import { ownsAsset } from "./asset-access";
describe("asset ownership", () => {
  it("never treats an old ownerless upload as public", () => {
    expect(ownsAsset({ userId: null, guestTokenHash: null }, "user")).toBe(false);
  });
  it("restricts guest files to the same browser token", () => {
    const asset = { userId: null, guestTokenHash: "token" };
    expect(ownsAsset(asset, "user", "different")).toBe(false);
    expect(ownsAsset(asset, "user", "token")).toBe(true);
  });
  it("does not allow a guest token to override a registered owner", () => {
    expect(ownsAsset({ userId: "owner", guestTokenHash: "token" }, "other", "token")).toBe(false);
    expect(ownsAsset({ userId: "owner", guestTokenHash: null }, "owner")).toBe(true);
  });
});
