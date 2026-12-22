import { expect, test } from "bun:test";

test("protocol examples are valid JSON messages for v1", async () => {
  const spec = await Bun.file(new URL("../spec/protocol.md", import.meta.url)).text();
  const examples = [...spec.matchAll(/^```json\n([\s\S]*?)^```$/gm)];
  expect(examples.length).toBeGreaterThan(0);
  for (const [, text] of examples) {
    const message = JSON.parse(text);
    expect(message.version).toBe(1);
    expect(message.type).toMatch(/^iframe-app:/);
  }
});
