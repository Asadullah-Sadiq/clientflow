import { test, expect } from "@playwright/test";

// All API requests are mocked; no real client data is changed.
async function mockApi(page, stage, failFirst = false) {
  let listCalls = 0;
  let writes = 0;
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/session") return route.fulfill({ json: { stage } });
    if (path === "/api/clients" && request.method() === "GET") {
      listCalls += 1;
      if (failFirst && listCalls === 1)
        return route.fulfill({ status: 500, json: { message: "Test error" } });
      return route.fulfill({ json: { items: [] } });
    }
    if (request.method() !== "GET") writes += 1;
    return route.fulfill({
      status: 500,
      json: { message: "Unexpected request" },
    });
  });
  return () => writes;
}

test("anonymous visitors are sent to login", async ({ page }) => {
  await mockApi(page, "anonymous");
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Email")).toBeVisible();
});

test("empty dashboard rejects a blank client name", async ({ page }) => {
  const writes = await mockApi(page, "full");
  await page.goto("/dashboard");
  await expect(page.getByText("No clients yet.")).toBeVisible();
  await page.getByRole("button", { name: "Add client" }).click();
  await page.getByLabel("Name (required)").fill("   ");
  await page.getByRole("button", { name: "Save client" }).click();
  await expect(page.getByRole("alert")).toHaveText("Enter a client name.");
  expect(writes()).toBe(0);
});

test("a failed client list can be retried", async ({ page }) => {
  await mockApi(page, "full", true);
  await page.goto("/dashboard");
  await expect(page.getByRole("alert")).toContainText(
    "Could not refresh the client list.",
  );
  await page.getByRole("button", { name: "Retry loading clients" }).click();
  await expect(page.getByText("No clients yet.")).toBeVisible();
});
