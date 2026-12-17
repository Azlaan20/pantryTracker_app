import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("accounts, reload, search, reorder, concurrent changes and isolation", async ({
  browser,
}) => {
  test.setTimeout(150000);
  const base = process.env.PANTRY_URL || "http://127.0.0.1:3100";
  const password = randomUUID() + "Aa2!";
  const account = () => randomUUID() + "@example.com";
  const a = account(),
    b = account();
  const p = await browser.newPage();
  const q = await browser.newPage();
  async function login(page, email, create = false) {
    await page.goto(base);
    await page.getByPlaceholder("Email").waitFor({ timeout: 30000 });
    if (create) await page.getByText("Create an account").click();
    await page.getByPlaceholder("Email").fill(email);
    await page.getByPlaceholder("Password").fill(password);
    await page
      .getByRole("button", { name: create ? "Sign Up" : "Login", exact: true })
      .click();
    await expect(page.getByText("Inventory Items")).toBeVisible({
      timeout: 15000,
    });
  }
  async function add(page, name) {
    await page.getByText("Add New Item").click();
    await page.getByPlaceholder("Item", { exact: true }).fill(name);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByLabel("Increase " + name)).toBeVisible({
      timeout: 15000,
    });
  }
  await login(p, a, true);
  for (const name of ["Apple", "Bread", "Pear"]) await add(p, name);
  await p.reload();
  await expect(p.locator("li")).toHaveCount(3, { timeout: 15000 });
  const search = p.getByPlaceholder("Search...");
  await search.fill("P");
  await expect(p.locator("li")).toHaveCount(2);
  await p.locator("li").last().dragTo(p.locator("li").first());
  await search.clear();
  await expect(p.locator("li").first()).toContainText("Pear");
  await login(q, a);
  await Promise.all([p, q].map((x) => x.getByLabel("Increase Apple").click()));
  await expect(p.locator("li").filter({ hasText: "Apple" })).toContainText(
    "Quantity: 3",
    { timeout: 20000 },
  );
  await p.getByText("Logout").click();
  await p.getByPlaceholder("Email").waitFor();
  await p.reload();
  await expect(p.getByPlaceholder("Email")).toBeVisible();
  await login(p, b, true);
  await expect(p.getByText("Your pantry is empty")).toBeVisible();
  await add(p, "Apple");
  await expect(p.locator("li")).toContainText("Quantity: 1");
  await p.getByLabel("Decrease Apple").click();
  await expect(p.locator("li")).toHaveCount(0, { timeout: 12000 });
  await expect(q.locator("li").filter({ hasText: "Apple" })).toContainText(
    "Quantity: 3",
  );
  for (const name of ["Apple", "Apple", "Apple", "Bread", "Pear"])
    await q.getByLabel("Decrease " + name).click();
  await expect(q.locator("li")).toHaveCount(0, { timeout: 20000 });
});
