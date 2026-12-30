// What happens only once: headers, short addresses, languages and buttons.

import { expect, test } from "@playwright/test";

test("the headers protect the site", async ({ request }) => {
  const headers = (await request.get("/")).headers();
  expect(headers["content-security-policy"]).toContain("default-src 'none'");
  expect(headers["strict-transport-security"]).toContain("max-age=");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
});

for (const path of ["/", "/privacy", "/terms", "/credits", "/es/", "/es/privacy"]) {
  test(`${path} does not let Cloudflare add its analytics`, async ({ request }) => {
    expect((await request.get(path)).headers()["cache-control"]).toContain("no-transform");
  });
}

test("a page that does not exist says so, and leads home", async ({ page }) => {
  const response = await page.goto("/es/nothing-here");
  expect(response.status()).toBe(404);
  await page.getByRole("link", { name: "Climb back" }).click();
  await expect(page.locator("h1")).toHaveText("Ferrumland");
});

for (const [path, target] of [
  ["/github", "https://github.com/airvzxf/ferrumland"],
  ["/youtube", "https://www.youtube.com/@ferrumland"],
  ["/discord", "https://discord.com/invite/STNGUWn52K"],
  ["/es/discord", "https://discord.com/invite/STNGUWn52K"],
  ["/issues", "https://github.com/airvzxf/ferrumland/issues"],
  ["/download", "https://github.com/airvzxf/ferrumland/releases/latest"],
  ["/es/download", "https://github.com/airvzxf/ferrumland/releases/latest"],
]) {
  test(`${path} is a short address`, async ({ request }) => {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status()).toBe(302);
    expect(response.headers().location).toBe(target);
  });
}

test("security.txt is where researchers look for it", async ({ request }) => {
  const response = await request.get("/.well-known/security.txt");
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain("Contact: https://github.com/airvzxf/ferrumland/security/advisories/new");
});

for (const name of ["", "privacy", "terms", "credits"]) {
  test(`/${name} changes language and comes back`, async ({ page }) => {
    await page.goto(`/${name}`);
    await page.getByRole("link", { name: "Español" }).click();
    await expect(page).toHaveURL(`/es/${name}`);
    await page.getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(`/${name}`);
  });
}

test("the button copies the commands", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByRole("button", { name: "Copy" }).click();
  await expect(page.locator(".copy")).toHaveText("Copied");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/^git lfs install\n[\s\S]*cargo run --release --bin veloren-voxygen\n$/);
});

test("the island marks the layer on screen", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const depth = page.getByRole("navigation", { name: "Parts of the page" });
  await expect(depth.locator("[aria-current]")).toHaveText("Peak");
  // The visible part of this layer: the rest of its box is cut away.
  await depth.getByRole("link", { name: "Under the rock" }).click({ position: { x: 42, y: 60 } });
  await expect(depth.locator("[aria-current]")).toHaveText("Under the rock");
});
