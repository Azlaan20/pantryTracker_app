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
test("duplicate registration, invalid login and reset link", async ({
  page,
  request,
}) => {
  test.skip(!!process.env.PANTRY_URL, "Only use the Auth emulator");
  const email = randomUUID() + "@example.com";
  const password = randomUUID() + "Aa2!";
  await page.goto("http://127.0.0.1:3100");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const credentials = async (pass) => {
    await page.getByPlaceholder("Email").fill(email);
    await page.getByPlaceholder("Password").fill(pass);
  };
  await click("Create an account");
  await credentials(password);
  await click("Sign Up");
  await click("Logout");
  await click("Create an account");
  await credentials(password);
  await click("Sign Up");
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "already registered",
  );
  await click("Already have an account?");
  await credentials(password + "wrong");
  await click("Login");
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "Forgot password?",
  );
  await click("Forgot password?");
  await expect(page.getByPlaceholder("Email")).toHaveValue(email);
  await click("Send reset link");
  await expect(page.getByRole("status")).toContainText("check your inbox");
  const response = await request.get(
    "http://127.0.0.1:9099/emulator/v1/projects/demo-pantry/oobCodes",
  );
  const codes = (await response.json()).oobCodes;
  const reset = codes.find(
    (c) => c.email === email && c.requestType === "PASSWORD_RESET",
  );
  expect(!!reset).toBe(true);
  const next = randomUUID() + "Bb2!";
  const result = await request.post(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=demo-key",
    { data: { oobCode: reset.oobCode, newPassword: next } },
  );
  expect(result.ok()).toBe(true);
  await click("Back to login");
  await credentials(next);
  await click("Login");
  await expect(page.getByText("Inventory Items")).toBeVisible();
});
