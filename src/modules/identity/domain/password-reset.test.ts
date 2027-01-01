import {createResetToken,resetPasswordSchema,resetTokenSchema,tokenDigest} from "./password-reset";
describe("password recovery secrets",()=>{
  it("creates a random token and stores only its digest",()=>{
    const token=createResetToken();
    expect(resetTokenSchema.safeParse(token).success).toBe(true);
    expect(tokenDigest(token)).not.toBe(token);
    expect(createResetToken()).not.toBe(token);
  });
  it("enforces password length and complexity without bcrypt truncation",()=>{
    expect(resetPasswordSchema.safeParse("NewPassword123").success).toBe(true);
    expect(resetPasswordSchema.safeParse("weak").success).toBe(false);
    expect(resetPasswordSchema.safeParse("Aa1"+ "é".repeat(40)).success).toBe(false);
  });
});
