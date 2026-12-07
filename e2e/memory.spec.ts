import { expect, type Page, test } from "@playwright/test";

/**
 * Repeats full publish → published → reset cycles and checks that the JS heap and the
 * DOM do not keep growing. Chromium only: it uses the DevTools protocol.
 */
test("does not accumulate memory over repeated publish cycles", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Uses the Chrome DevTools Protocol");
  test.setTimeout(90_000);

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");

  const measure = async () => {
    await cdp.send("HeapProfiler.collectGarbage");
    const { metrics } = await cdp.send("Performance.getMetrics");
    const value = (name: string) => metrics.find((metric) => metric.name === name)?.value ?? 0;
    return {
      heap: value("JSHeapUsedSize"),
      nodes: value("Nodes"),
      listeners: value("JSEventListeners"),
    };
  };

  const cycle = async (p: Page) => {
    await p.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(
      p.getByRole("region", { name: "Announcements" }).getByRole("button", {
        name: /^Service Maintenance Notice.*Published/,
      }),
    ).toBeVisible({ timeout: 15_000 });
    await p.getByRole("button", { name: "Reset simulator" }).click();
    await expect(p.getByRole("button", { name: "Publish", exact: true })).toBeVisible();
  };

  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto("/");
  await page.getByLabel("Scenario for new publications").selectOption("success");
  await expect(page.getByRole("button", { name: "Publish", exact: true })).toBeVisible();

  // Warm up so lazily created objects (fonts, JIT code, caches) are not counted as growth.
  await cycle(page);
  const before = await measure();
  for (let round = 0; round < 4; round += 1) await cycle(page);
  const after = await measure();

  expect(after.nodes - before.nodes).toBeLessThanOrEqual(50);
  expect(after.listeners - before.listeners).toBeLessThanOrEqual(10);
  // Measured growth is ~50 kB per cycle and shrinks over time: V8 compiled code and the
  // browser's own (capped) performance-entry buffers, not app objects. A leak of per-poll
  // or per-cycle objects would grow far faster than this bound.
  expect(after.heap - before.heap).toBeLessThan(1_000_000);
});
