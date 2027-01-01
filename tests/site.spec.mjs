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
  ["/download", "/#download"],
  ["/es/download", "/es/#download"],
]) {
  test(`${path} is a short address`, async ({ request }) => {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status()).toBe(302);
    expect(response.headers().location).toBe(target);
  });
}

const windows = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0";

for (const [agent, name, file] of [
  [windows, "Windows", /-windows-x86_64\.zip$/],
  [
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/19.0 Safari/605.1.15",
    "macOS",
    /\.dmg$/,
  ],
  ["Mozilla/5.0 (X11; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0", "Linux", /-linux-x86_64\.tar\.xz$/],
  [
    "Mozilla/5.0 (X11; Ubuntu; Linux aarch64; rv:150.0) Gecko/20100101 Firefox/150.0",
    "Linux on ARM",
    /-aarch64\.tar\.xz$/,
  ],
]) {
  test.describe(`on ${name}`, () => {
    test.use({ userAgent: agent });

    test("one button downloads the file of the system, and the rest are in a list", async ({ page }) => {
      await page.goto("/download");
      await expect(page).toHaveURL("/#download");
      const download = page.locator("#download");
      const button = download.locator(".button:visible");
      await expect(button).toHaveCount(1);
      await expect(button).toContainText(`Download for ${name} `);
      await expect(button).toHaveAttribute("href", file);
      await expect(download.locator(".version")).toContainText(/Ferrumland \d+\.\d+\.\d+/);

      const others = download.locator(".systems");
      await expect(others.locator("li:visible")).toHaveCount(0);
      await others.getByText("Other systems").click();
      await expect(others.getByRole("link")).toHaveCount(3);
      await expect(others.getByRole("link", { name, exact: true })).toHaveCount(0);
    });
  });
}

for (const [name, options] of [
  [
    "an iPhone",
    { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148" },
  ],
  ["an Android phone", { userAgent: "Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 Chrome/150.0.0.0 Mobile" }],
  ["an unknown system", { userAgent: "Mozilla/5.0 (X11; FreeBSD amd64; rv:150.0) Gecko/20100101 Firefox/150.0" }],
  ["a browser without scripts", { userAgent: windows, javaScriptEnabled: false }],
]) {
  test.describe(`on ${name}`, () => {
    test.use(options);

    test("the page offers the files of every system", async ({ page }) => {
      await page.goto("/");
      const download = page.locator("#download");
      await expect(download.getByText("Choose your system")).toBeVisible();
      await expect(download.locator(".button:visible")).toHaveCount(0);
      await expect(download.locator(".systems").getByRole("link")).toHaveCount(4);
      await expect(download.getByText("not for phones")).toBeVisible({ visible: name.includes("hone") });
    });
  });
}

test("the table leads to each version, its files and its changes", async ({ page }) => {
  await page.goto("/es/");
  const versions = page.locator(".versions");
  await expect(versions.getByRole("link")).toHaveText(["Todas las versiones en GitHub"]);
  await versions.getByText("Ver más versiones").click();
  for (const row of await versions.locator("tbody tr").all()) {
    const version = (await row.getByRole("rowheader").textContent()).match(/\d+\.\d+\.\d+/)[0];
    await expect(row.getByRole("link", { name: "Windows" })).toHaveAttribute("href", new RegExp(`/v${version}/.*zip$`));
    await expect(row.getByRole("link", { name: "Qué cambió" })).toHaveAttribute(
      "href",
      new RegExp(`/tag/v${version}$`),
    );
  }
});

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
