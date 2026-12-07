import { devices, expect, type Page, test } from "@playwright/test";

const MOCK_STORAGE_KEY = "announcement-workspace:mock-service:v1";

const item = (page: Page, title: string) =>
  page.getByRole("navigation", { name: "Announcements" }).getByRole("button", {
    name: new RegExp(`^${title}`),
  });

const setScenario = (page: Page, scenario: string) =>
  page.getByLabel("Scenario for new publications").selectOption(scenario);

/**
 * Test-only check of the simulator's records, to prove that no duplicate operation
 * was created. The app itself never reads this storage.
 */
const recordedOperations = (page: Page, announcementId: string) =>
  page.evaluate(
    ([key, id]) => {
      const raw = sessionStorage.getItem(key);
      const state = raw ? (JSON.parse(raw) as { operations: { announcementId: string }[] }) : null;
      return state?.operations.filter((operation) => operation.announcementId === id).length ?? 0;
    },
    [MOCK_STORAGE_KEY, announcementId] as const,
  );

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Publish", exact: true })).toBeVisible();
});

test("publishes and survives a refresh while processing", async ({ page }) => {
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(item(page, "Service Maintenance Notice")).toHaveAccessibleName(/Processing/);

  await page.reload();

  await expect(item(page, "Service Maintenance Notice")).toHaveAccessibleName(/Processing/);
  await expect(page.getByRole("button", { name: "Publish", exact: true })).toHaveCount(0);
  await expect(item(page, "Service Maintenance Notice")).toHaveAccessibleName(/Published/, {
    timeout: 10_000,
  });
  expect(await recordedOperations(page, "ann-101")).toBe(1);
});

test("recovers a lost response after a refresh without a duplicate", async ({ page }) => {
  await setScenario(page, "lost-response");
  await item(page, "New Feature Launch").click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(item(page, "New Feature Launch")).toHaveAccessibleName(/Outcome unknown/);

  await page.reload();

  // The selection is restored and the existing operation is followed, not restarted.
  await expect(page.getByRole("heading", { name: "New Feature Launch" })).toBeVisible();
  await expect(item(page, "New Feature Launch")).toHaveAccessibleName(/Published/, {
    timeout: 10_000,
  });
  expect(await recordedOperations(page, "ann-102")).toBe(1);
});

test("a double click creates only one publication", async ({ page }) => {
  await page.getByRole("button", { name: "Publish", exact: true }).dblclick();
  await expect(item(page, "Service Maintenance Notice")).toHaveAccessibleName(
    /Submitting|Processing/,
  );
  expect(await recordedOperations(page, "ann-101")).toBe(1);
});

test("follows several announcements at once, out of order", async ({ page }) => {
  await setScenario(page, "overlapping");
  for (const title of [
    "Service Maintenance Notice",
    "New Feature Launch",
    "Support Hours Update",
  ]) {
    await item(page, title).click();
    await page.getByRole("button", { name: "Publish", exact: true }).click();
  }
  await expect(item(page, "New Feature Launch")).toHaveAccessibleName(/Published/, {
    timeout: 6_000,
  });
  await expect(item(page, "Service Maintenance Notice")).toHaveAccessibleName(/Processing/);
  await expect(item(page, "Service Maintenance Notice")).toHaveAccessibleName(/Published/, {
    timeout: 15_000,
  });
  await expect(item(page, "Support Hours Update")).toHaveAccessibleName(/Published/);
});

test.describe("on a phone", () => {
  // Device settings without `defaultBrowserType`, which cannot change inside a file.
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

  test("picking an announcement reveals its details", async ({ page }) => {
    await item(page, "Support Hours Update").click();
    const details = page.getByRole("region", { name: "Announcement details" });
    await expect(details).toBeFocused();
    await expect(details).toBeInViewport();
    await expect(page.getByRole("heading", { name: "Support Hours Update" })).toBeInViewport();
  });
});
