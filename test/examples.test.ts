import { describe, expect, test } from "bun:test";
import { safeParse } from "valibot";
import {
  AppMessageSchema,
  HostMessageSchema,
} from "../packages/protocol/src/index";

describe("protocol schemas", () => {
  test("accepts every JSON example in the protocol spec in its correct direction", async () => {
    const spec = await Bun.file(
      new URL("../spec/protocol.md", import.meta.url),
    ).text();
    const blocks = [...spec.matchAll(/^```json\n([\s\S]*?)^```$/gm)].map(
      ([, s]) => JSON.parse(s!),
    );
    expect(blocks.length).toBeGreaterThan(0);
    for (const message of blocks) {
      const schema = [
        "iframe-app:getInfo",
        "iframe-app:next",
        "iframe-app:previous",
        "iframe-app:pause",
        "iframe-app:resume",
      ].includes(message.type)
        ? HostMessageSchema
        : AppMessageSchema;
      expect(safeParse(schema, message).success).toBe(true);
    }
  });
  test("validates constraints and permits ignored extension fields", () => {
    const info = (i: unknown) =>
      safeParse(AppMessageSchema, {
        version: 1,
        type: "iframe-app:info",
        requestId: "q",
        info: i,
        extra: true,
      }).success;
    expect(info({ title: "x", capabilities: [], extra: 1 })).toBe(true);
    expect(info({ title: "  ", capabilities: [] })).toBe(false);
    expect(info({ title: "x", capabilities: ["pause", "pause"] })).toBe(false);
    expect(info({ title: "x", capabilities: ["commandDone"] })).toBe(false);
    for (const requestId of ["", "x".repeat(129)])
      expect(
        safeParse(HostMessageSchema, {
          version: 1,
          type: "iframe-app:getInfo",
          requestId,
        }).success,
      ).toBe(false);
  });
  test("validates completion stages, durations, and marks", () => {
    const msg = (x: object) =>
      safeParse(AppMessageSchema, {
        version: 1,
        type: "iframe-app:commandDone",
        requestId: "n",
        status: "ok",
        stage: "final",
        doneMs: 0,
        ...x,
      }).success;
    expect(msg({ stage: "preview" })).toBe(true);
    expect(msg({ status: "error", stage: "preview" })).toBe(false);
    expect(msg({ doneMs: -1 })).toBe(false);
    expect(msg({ doneMs: Infinity })).toBe(false);
    expect(msg({ marks: { renderStart: 30 } })).toBe(true);
    expect(
      msg({
        marks: Object.fromEntries(
          Array.from({ length: 21 }, (_, i) => [`m${i}`, 1]),
        ),
      }),
    ).toBe(false);
  });
  test("rejects wrong direction and unsupported versions", () => {
    expect(
      safeParse(AppMessageSchema, { version: 1, type: "iframe-app:pause" })
        .success,
    ).toBe(false);
    expect(
      safeParse(HostMessageSchema, { version: 2, type: "iframe-app:pause" })
        .success,
    ).toBe(false);
  });
});
