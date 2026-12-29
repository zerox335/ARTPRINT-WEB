vi.mock("@/src/shared/env", () => ({ env: { OPENAI_API_KEY: "test-key", OPENAI_MODEL: "gpt-4.1-mini", WHATSAPP_AI_ENABLED: "true" } }));
import { classifyIntent, minimizeForAi } from "./ai-intent";

describe("AI intent privacy and output constraints", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("redacts common email, phone and URL data", () => {
    const safe = minimizeForAi("Mi correo test@example.com, teléfono +57 300 123 4567, https://example.com/private");
    expect(safe).not.toContain("test@example.com"); expect(safe).not.toContain("123 4567"); expect(safe).not.toContain("example.com/private");
  });
  it("uses structured output without storage and rejects invented SKU", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: '{"intent":"PRODUCT","sku":"MADE-UP"}' }] }] })));
    vi.stubGlobal("fetch", fetchMock);
    expect(await classifyIntent("mug", [{ sku: "MUG-01", name: "Taza" }])).toBeUndefined();
    const request = JSON.parse(fetchMock.mock.calls[0]?.[1].body);
    expect(request).toMatchObject({ store: false, text: { format: { type: "json_schema", strict: true } } });
    expect(request.input).toContain("MUG-01");
  });
});
