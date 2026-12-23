import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
});

test("controls follow the current frame and its capabilities", async ({
  page,
}) => {
  const button = (name: RegExp) => page.getByRole("button", { name });
  const frame = page.frameLocator("iframe").locator("main");
  await button(/Pause/).click();
  await expect(frame).toContainText("Paused");
  await button(/Next/).click();
  await expect(frame).toContainText("iframe-app:next");
  await expect(page.locator(".log-list")).toContainText("Command final");
  await button(/Clock/).click();
  await expect(page.locator(".app-copy")).toContainText("The clock");
  await expect(button(/Next/)).toBeDisabled();
  await expect(button(/Pause/)).toBeDisabled();
  await button(/Carousel/).click();
  await button(/Pause/).click();
  await expect(frame).toContainText("Paused");
  const before = await frame.innerText();
  await button(/Next/).click();
  await expect(frame).not.toHaveText(before);
  await button(/Previous/).click();
  await expect.poll(() => frame.innerText()).toBe(before);
  await button(/Resume/).click();
  await expect(frame).toContainText("Auto");
});

test("silent page stays displayed; messages from another window are ignored", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Unresponsive" }).click();
  await expect(page.frameLocator("iframe").locator("main")).toContainText(
    "Silent",
  );
  await page.evaluate(() =>
    window.postMessage(
      { version: 1, type: "iframe-app:info" },
      location.origin,
    ),
  );
  await expect(
    page.getByText("No protocol response", { exact: true }),
  ).toBeVisible({ timeout: 8000 });
  await expect(page.locator(".log-list")).not.toContainText("Rejected message");
  await expect(page.frameLocator("iframe").locator("main")).toBeVisible();
});

for (const mode of ["malformed", "wrong-id", "duplicate"])
  test(`device handles ${mode} replies`, async ({ page }) => {
    await page
      .getByLabel("App URL")
      .fill(`/samples/misbehaving.html?mode=${mode}&delay=10#not-for-the-log`);
    await page.getByRole("button", { name: /Load app/ }).click();
    await expect(page.locator(".app-copy")).toContainText("Misbehaving");
    await page.getByRole("button", { name: /Next/ }).click();
    const log = page.locator(".log-list");
    if (mode === "malformed")
      await expect(log).toContainText("Rejected message");
    if (mode === "wrong-id")
      await expect(log).toContainText("Command timed out", { timeout: 13000 });
    if (mode === "duplicate") await expect(log).toContainText("Command final");
    await expect(log.getByText(/Command final/)).toHaveCount(
      mode === "duplicate" ? 1 : 0,
    );
    await expect(log).not.toContainText("not-for-the-log");
  });
