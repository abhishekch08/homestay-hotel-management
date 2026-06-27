import { expect, test } from "@playwright/test";

test("owner can sign in and see operational dashboard", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await expect(page).toHaveURL(/dashboard/);
  await expect(page.getByRole("heading", { name: /Good morning/ })).toBeVisible();
  await expect(page.getByText("Room status")).toBeVisible();
});

test("staff workflow creates a conflict-checked manual booking", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await page.goto("/bookings/new");
  await page.getByLabel("Guest legal name").fill("Test Guest");
  await page.getByLabel("Phone with country code").fill("+91 90000 00001");
  await page.getByLabel("Check-in").fill("2027-07-10");
  await page.getByLabel("Check-out").fill("2027-07-12");
  await expect(page.getByLabel("Available room")).toBeEnabled();
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page).toHaveURL(/bookings\//);
  await expect(page.getByText("Test Guest")).toBeVisible();
});

test("mobile layout does not overflow and exposes primary navigation", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});
