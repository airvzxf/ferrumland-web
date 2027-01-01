// What every page must do, on a computer and on a phone.

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const names = ["", "privacy", "terms", "credits"];
const paths = names.flatMap((name) => [`/${name}`, `/es/${name}`]);

const openAll = (page) =>
  page.evaluate(() => document.querySelectorAll("details").forEach((details) => (details.open = true)));

for (const path of paths) {
  test(`${path} loads clean`, async ({ page, baseURL }) => {
    const problems = [];
    page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("request", (request) => request.url().startsWith(baseURL) || problems.push(`outside: ${request.url()}`));

    const response = await page.goto(path);
    expect(response.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", path.startsWith("/es/") ? "es" : "en");

    // Every image, also the ones that wait for the reader to scroll.
    const broken = await page.evaluate(async () => {
      const images = [...document.images];
      for (const image of images) image.loading = "eager";
      const results = await Promise.allSettled(images.map((image) => image.decode()));
      return images.filter((_, i) => results[i].status === "rejected").map((image) => image.src);
    });
    expect(broken).toEqual([]);
    expect(await page.context().cookies()).toEqual([]);
    expect(problems).toEqual([]);
  });

  test(`${path} is accessible`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    await openAll(page);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(", ")}`)).toEqual([]);
  });

  test(`${path} fits in narrow and wide screens`, async ({ page }) => {
    await page.goto(path);
    await openAll(page);
    for (const width of [320, 390, 700, 900, 1420, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const wide = await page.evaluate(() =>
        [document.documentElement, ...document.querySelectorAll("h1, h2, h3, p, .button, details")]
          .filter((element) => element.scrollWidth > element.clientWidth + 1 && element.clientWidth > 0)
          .map((element) => element.textContent.trim().slice(0, 40)),
      );
      expect(wide, `at ${width} pixels`).toEqual([]);
    }
  });
}
