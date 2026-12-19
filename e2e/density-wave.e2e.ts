import { expect, test } from "@playwright/test";

const landing = "http://127.0.0.1:5175/ascii-galaxy/";

for (const viewport of [{ width: 1440, height: 900 }, { width: 320, height: 844 }]) {
  test(`the density-wave landing draws and stays silent at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    const media: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => {
      if (request.resourceType() === "media") media.push(request.url());
    });
    await page.goto(landing + "?n=320");
    const sky = page.getByRole("img", { name: /Self-gravitating disk/ });
    await expect(sky).toBeVisible();
    const initial = await sky.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
    await expect.poll(() => sky.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())).not.toBe(initial);
    await expect(page.getByText(/No spiral shape is imposed/)).toBeVisible();
    expect(await page.evaluate(() => "frameTimes" in window)).toBe(false);
    expect(media).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("reduced motion draws a still that survives resizing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(landing + "?measure&n=320");
  const sky = page.getByRole("img", { name: /Self-gravitating disk/ });
  const frameCount = () => page.evaluate(() => Reflect.get(window, "frameTimes").length as number);
  await expect.poll(frameCount).toBe(1);
  const initial = await sky.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(await sky.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())).toBe(initial);
  await page.setViewportSize({ width: 320, height: 844 });
  await expect.poll(frameCount).toBe(2);
  expect(await sky.evaluate((canvas: HTMLCanvasElement) => {
    const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    return pixels.some((value, index) => index % 4 === 0 && value < 250);
  })).toBe(true);
});

test("settings change the actual gravity and count and Escape closes the sidebar", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(landing + "?measure&still&n=480&gravity=1.03");
  const toggle = page.getByRole("button", { name: "Simulation settings" });
  const panel = page.getByRole("complementary", { name: "Simulation settings" });
  await expect(panel).toBeHidden();
  await toggle.focus();
  await toggle.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(panel).toBeVisible();

  const state = () => page.evaluate(() => Reflect.get(window, "simulationState")());
  const before = await state();
  const gravity = panel.getByRole("slider", { name: "Gravity" });
  await expect(gravity).toHaveValue("1.05");
  expect(before.gravity).toBe(1.05);
  await gravity.press("Home");
  await expect.poll(state).toMatchObject({ gravity: 0, count: 480, firstStar: before.firstStar });
  await panel.getByRole("slider", { name: "ASCII star count" }).press("Home");
  await expect.poll(state).toMatchObject({ gravity: 0, count: 32 });

  const first = (await state()).firstStar;
  await panel.getByRole("button", { name: "Resume" }).click();
  await expect.poll(async () => (await state()).firstStar).not.toEqual(first);
  await panel.getByRole("button", { name: "Pause" }).click();
  await panel.getByRole("button", { name: "Reset disk" }).click();
  await expect.poll(state).toMatchObject({ firstStar: first });
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(toggle).toBeFocused();
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 320, height: 844 }]) {
  test(`opens the published validation results from the settings at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(landing + "?still");
    const link = page.getByRole("link", { name: "Validation Results" });
    await expect(link).toBeHidden();
    await page.getByRole("button", { name: "Simulation settings" }).press("Enter");
    await expect(link).toBeVisible();
    await link.press("Enter");
    await expect(page).toHaveURL(landing + "validation/index.html");
    await expect(page.getByRole("heading", { level: 1, name: "Validation Results" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByText("These results do not validate the animation.")).toBeVisible();
    await expect(page.getByRole("table")).toContainText("0.1401–0.1423");
    await expect.poll(() => page.locator("main img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1406);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await page.getByRole("link", { name: "Back to the simulation" }).click();
    await expect(page).toHaveURL(landing + "index.html");
    await expect(page.getByRole("button", { name: "Simulation settings" })).toBeVisible();
  });
}
