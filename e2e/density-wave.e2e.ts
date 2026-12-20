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
    return pixels.some((value, index) => index % 4 === 0 && value > 100);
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
  await page.getByRole("button", { name: "Play simulation" }).click();
  await expect.poll(async () => (await state()).firstStar).not.toEqual(first);
  await page.getByRole("button", { name: "Pause simulation" }).click();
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
    await expect(page.getByRole("table", { name: "Linear mode, in the paper’s dimensionless units" })).toContainText("0.1401–0.1423");
    const particleCounts = page.getByRole("table", { name: /Worst radius change and passing spiral windows/ });
    await expect(particleCounts).toBeVisible();
    for (const [count, change] of [["3,072", "8.8%"], ["6,144", "5.3%"], ["12,288", "4.6%"]]) {
      const row = particleCounts.getByRole("row").filter({ has: page.getByRole("rowheader", { name: count, exact: true }) });
      await expect(row.getByRole("cell")).toHaveText([change, "0"]);
    }
    await expect.poll(() => page.locator("main img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1406);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await page.getByRole("link", { name: "Back to the simulation" }).click();
    await expect(page).toHaveURL(landing + "index.html");
    await expect(page.getByRole("button", { name: "Simulation settings" })).toBeVisible();
  });
}

test("a seeded disk retains diverse, stable colors and glyphs after evolving", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    let callback: FrameRequestCallback | undefined;
    let glyphs: { glyph: string; ink: string; x: number; y: number }[] = [];
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    window.requestAnimationFrame = next => { callback = next; return 1; };
    CanvasRenderingContext2D.prototype.fillText = function (glyph, x, y, maxWidth) {
      if (this.canvas.id === "sky") glyphs.push({ glyph, ink: String(this.fillStyle), x, y });
      fillText.call(this, glyph, x, y, maxWidth);
    };
    Reflect.set(window, "probeFrame", (at: number) => {
      glyphs = [];
      const run = callback;
      callback = undefined;
      run?.(at);
      return glyphs;
    });
  });
  await page.goto(landing + "?n=160&seed=19");
  const { first, late, visible } = await page.evaluate(() => {
    const probe = Reflect.get(window, "probeFrame");
    const first = probe(0);
    let late = first;
    for (let frame = 1; frame <= 480; frame++) late = probe(frame * 50);
    const visible = late.filter(({ x, y }: { x: number; y: number }) => x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight);
    return { first, late, visible };
  });
  type Mark = { glyph: string; ink: string; x: number; y: number };
  const identity = (marks: Mark[]) => marks.map(mark => mark.glyph + mark.ink).sort();
  expect(late).not.toEqual(first);
  expect(identity(late)).toEqual(identity(first));
  expect(new Set(visible.map((mark: Mark) => mark.glyph)).size).toBeGreaterThanOrEqual(6);
  expect(new Set(visible.map((mark: Mark) => mark.ink)).size).toBe(3);
});

test("the dot grid moves with the simulated disk and is static when paused or reduced", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.addInitScript(() => {
    let callback: FrameRequestCallback | undefined;
    let dots: number[][] = [];
    const arc = CanvasRenderingContext2D.prototype.arc;
    window.requestAnimationFrame = next => { callback = next; return 1; };
    CanvasRenderingContext2D.prototype.arc = function (x, y, radius, start, end, anticlockwise) {
      if (this.canvas.id === "sky") dots.push([x, y]);
      arc.call(this, x, y, radius, start, end, anticlockwise);
    };
    Reflect.set(window, "dotsAt", (at: number) => {
      dots = [];
      const run = callback;
      callback = undefined;
      run?.(at);
      return dots;
    });
  });
  await page.goto(landing + "?n=160&seed=19&gravity=0");
  const frames = await page.evaluate(() => {
    const dotsAt = Reflect.get(window, "dotsAt");
    const first = dotsAt(0);
    let later = first;
    for (let frame = 1; frame <= 65; frame++) later = dotsAt(frame * 50);
    return { first, later };
  });
  expect(frames.first.length).toBeGreaterThan(600);
  expect(frames.later).not.toEqual(frames.first);
  await page.getByRole("button", { name: "Simulation settings" }).click();
  await page.getByRole("button", { name: "Pause simulation" }).click();
  const paused = await page.evaluate(() => {
    const dotsAt = Reflect.get(window, "dotsAt");
    return [dotsAt(3400), dotsAt(5000)];
  });
  expect(paused[0].length).toBeGreaterThan(600);
  expect(paused[1]).toEqual([]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  const reduced = await page.evaluate(() => {
    const dotsAt = Reflect.get(window, "dotsAt");
    return [dotsAt(0), dotsAt(3000)];
  });
  expect(reduced[0]).toEqual(frames.first);
  expect(reduced[1]).toEqual([]);
});

test("the dark matter mist is optional and does not change the paused simulation", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(landing + "?still&measure");
  const canvas = page.getByRole("img", { name: /Self-gravitating disk/ });
  await page.getByRole("button", { name: "Simulation settings" }).press("Enter");
  const field = page.getByRole("checkbox", { name: "Show dark matter halo" });
  const picture = () => canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL());
  const state = () => page.evaluate(() => ({
    simulation: Reflect.get(window, "simulationState")(),
    measurement: Reflect.get(window, "equilibriumMeasurement")()
  }));
  await expect(field).not.toBeChecked();
  await expect(page.getByText(/changes visibility, not gravity/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "frameTimes").length)).toBeGreaterThan(0);
  const original = await picture();
  const paused = await state();
  await field.press("Space");
  await expect(field).toBeChecked();
  await expect(page.locator("#halo-status")).toHaveText("Halo visible.");
  await expect.poll(picture).not.toBe(original);
  expect(await state()).toEqual(paused);
  await field.press("Space");
  await expect(field).not.toBeChecked();
  await expect.poll(picture).toBe(original);
  expect(await state()).toEqual(paused);
  await page.getByRole("slider", { name: "Gravity" }).press("Home");
  await field.press("Space");
  await expect(field).toBeChecked();
  await expect.poll(async () => (await state()).simulation.gravity).toBe(0);
  await expect(page.locator("#halo-status")).toHaveText("Halo hidden at Gravity 0. Raise Gravity to show it.");
  await expect.poll(picture).toBe(original);
  await page.getByRole("slider", { name: "Gravity" }).press("ArrowRight");
  await expect(page.locator("#halo-status")).toHaveText("Halo visible.");
  await expect.poll(picture).not.toBe(original);
});

for (const { name, viewport, hasTouch } of [
  { name: "click", viewport: { width: 1440, height: 900 }, hasTouch: false },
  { name: "tap", viewport: { width: 320, height: 844 }, hasTouch: true },
]) {
  test.describe(`settings dismiss by outside ${name}`, () => {
    test.use({ viewport, hasTouch });
    test("the background closes the menu without reaching the canvas", async ({ page }) => {
      await page.goto(landing + "?measure&still&n=32");
      const toggle = page.getByRole("button", { name: "Simulation settings" });
      const panel = page.getByRole("complementary", { name: "Simulation settings" });
      const background = page.getByRole("img", { name: /Self-gravitating disk/ });
      await background.evaluate(canvas => {
        canvas.dataset.pointerDown = "0";
        canvas.addEventListener("pointerdown", () => { canvas.dataset.pointerDown = "1"; });
      });
      const state = () => page.evaluate(() => Reflect.get(window, "simulationState")());
      const before = await state();

      await toggle.click();
      await expect(panel).toBeVisible();
      const gravity = panel.getByRole("slider", { name: "Gravity" });
      await gravity.focus();
      await expect(panel).toBeVisible();

      if (hasTouch) await page.touchscreen.tap(viewport.width / 2, viewport.height * .4);
      else await page.mouse.click(viewport.width - 10, viewport.height / 2);

      await expect(panel).toBeHidden();
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(toggle).toBeFocused();
      await expect(background).toHaveAttribute("data-pointer-down", "0");
      expect(await state()).toEqual(before);

      await toggle.click();
      await expect(panel).toBeVisible();
      await toggle.click();
      await expect(panel).toBeHidden();
    });
  });
}


for (const viewport of [{ width: 320, height: 580 }, { width: 390, height: 780 }, { width: 667, height: 375 }, { width: 768, height: 800 }]) {
  test(`the settings dock leaves the galaxy center visible at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(landing + "?measure&still&n=32");
    const toggle = page.getByRole("button", { name: "Simulation settings" });
    const panel = page.getByRole("complementary", { name: "Simulation settings" });
    const state = () => page.evaluate(() => Reflect.get(window, "simulationState")());
    const before = await state();
    await toggle.click();
    const bounds = await panel.boundingBox();
    expect(bounds!.y).toBeGreaterThan(viewport.height * .5);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height);
    const validation = panel.getByRole("link", { name: "Validation Results" });
    await validation.scrollIntoViewIfNeeded();
    await expect(validation).toBeInViewport();
    expect(await state()).toEqual(before);
  });
}

test("playback remains accessible and shows the paused state with settings closed", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 800 });
  await page.goto(landing + "?measure&still&n=32");
  const panel = page.getByRole("complementary", { name: "Simulation settings" });
  const play = page.getByRole("button", { name: "Play simulation" });
  await expect(panel).toBeHidden();
  await expect(play).toHaveText("Paused");
  const first = () => page.evaluate(() => Reflect.get(window, "simulationState")().firstStar);
  const original = await first();
  await play.press("Enter");
  const pause = page.getByRole("button", { name: "Pause simulation" });
  await expect(pause).toHaveText("Playing");
  await expect.poll(first).not.toEqual(original);
  await pause.press("Enter");
  await expect(play).toHaveText("Paused");
  const stopped = await first();
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  expect(await first()).toEqual(stopped);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.getByRole("button", { name: "Paused by reduced-motion preference" })).toBeDisabled();
});

test("the measured spiral replay starts still and compares the same time in both runs", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(landing + "validation/index.html");
  await page.getByRole("link", { name: /Watch the measured two-arm pattern grow/ }).click();
  const playback = page.getByRole("button", { name: "Play" });
  await expect(playback).toBeEnabled();
  const slider = page.getByRole("slider", { name: "Simulation time" });
  await expect(slider).toHaveValue("0");
  const canvas = page.getByRole("img", { name: /Two-arm density contrast/ });
  const picture = () => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
  const initial = await picture();
  await slider.press("End");
  const time = await slider.inputValue();
  const evolved = await picture();
  expect(evolved).not.toBe(initial);
  await page.getByRole("combobox", { name: "Run" }).selectOption("frozen");
  await expect(slider).toHaveValue(time);
  expect(await picture()).not.toBe(evolved);
  await playback.click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(playback).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
