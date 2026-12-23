import { expect, test, type Page } from "@playwright/test";
import { createServer } from "node:http";
import * as v from "valibot";
import {
  AppMessageSchema,
  type HostMessage,
} from "../../packages/protocol/src/index";
declare global {
  interface Window {
    recordReply(data: unknown): void;
  }
}

// A minimal parent independent of the test device UI. Keep credentials out of
// test names, page addresses, assertion output and Playwright attachments.
async function embed(
  page: Page,
  app: string,
  parent = "/samples/unresponsive.html",
) {
  await page.goto(parent);
  const origin = new URL(app).origin;
  const received: unknown[] = [];
  await page.exposeFunction("recordReply", (message: unknown) => {
    received.push(message);
  });
  await page.evaluate(
    ({ app, origin }) =>
      new Promise<void>((resolve) => {
        const frame = document.createElement("iframe");
        window.addEventListener("message", (event) => {
          if (event.source === frame.contentWindow && event.origin === origin) {
            window.recordReply(event.data);
          }
        });
        frame.onload = () => resolve();
        frame.referrerPolicy = "no-referrer";
        frame.src = app;
        document.body.append(frame);
      }),
    { app, origin },
  );
  const send = (message: unknown) =>
    page.evaluate(
      ({ origin, message }) => {
        document
          .querySelector("iframe")!
          .contentWindow!.postMessage(message, origin);
      },
      { origin, message },
    );
  async function reply(requestId: string) {
    await expect
      .poll(() => received.length, { timeout: 10000 })
      .toBeGreaterThan(0);
    const result = v.safeParse(AppMessageSchema, received.shift());
    if (!result.success) throw new Error("Invalid app message");
    if (result.output.requestId !== requestId)
      throw new Error("Mismatched reply id");
    return result.output;
  }
  return { send, reply, received };
}

const discover = {
  version: 1,
  type: "iframe-app:getInfo",
  requestId: "discover",
} satisfies HostMessage;
const external = process.env.IFRAME_APP_URL;
for (const name of [
  "diagnostics",
  "clock",
  "carousel",
  ...(external ? ["external"] : []),
]) {
  test(`v1 discovery and advertised navigation: ${name}`, async ({
    page,
    baseURL,
  }) => {
    const app =
      name === "external"
        ? external!
        : new URL(`/samples/${name}.html`, baseURL).href;
    const { send, reply } = await embed(page, app);
    await send(discover);
    const info = await reply("discover");
    if (info.type !== "iframe-app:info") throw new Error("Expected info");
    const caps = info.info.capabilities;
    if (name !== "external" && name !== "clock")
      expect(caps).toContain("commandDone");
    if (name === "clock") expect(caps).toEqual([]);
    if (!caps.includes("navigation")) return;
    for (const action of ["next", "previous"] as const) {
      const tracked = caps.includes("commandDone");
      await send({
        version: 1,
        type: `iframe-app:${action}`,
        ...(tracked ? { requestId: action } : {}),
      } satisfies HostMessage);
      if (!tracked) continue;
      let result = await reply(action);
      if (
        result.type === "iframe-app:commandDone" &&
        result.stage === "preview"
      )
        result = await reply(action);
      expect(
        result.type === "iframe-app:commandDone" &&
          result.stage === "final" &&
          result.status === "ok",
      ).toBe(true);
    }
  });
}

test("malformed and future requests produce no replies before a valid query", async ({
  page,
  baseURL,
}) => {
  const { send, reply } = await embed(
    page,
    new URL("/samples/diagnostics.html", baseURL).href,
  );
  await send({ ...discover, requestId: "" });
  await send({ ...discover, version: 2, requestId: "future" });
  await send(discover);
  expect((await reply("discover")).type).toBe("iframe-app:info");
});

test("an unauthorized parent cannot discover the sample", async ({
  page,
  baseURL,
}) => {
  const server = createServer((_, res) =>
    res.end("<!doctype html><title>Parent</title>"),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing port");
  const { send, received } = await embed(
    page,
    new URL("/samples/diagnostics.html", baseURL).href,
    `http://127.0.0.1:${address.port}/`,
  ).finally(() => server.close());
  await expect(page.frameLocator("iframe").locator("main")).toBeVisible();
  await send(discover);
  // Observe a bounded silence window; this sample normally answers immediately.
  await page.waitForTimeout(350);
  expect(received).toHaveLength(0);
});
