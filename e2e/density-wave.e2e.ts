import { expect } from "e2e";
import { describe, test } from "@e2e-dev/web";

describe("ASCII Galaxy density-wave landing", () => {
  const skyLocator = (screen: { getByRole: (role: "img", name: RegExp) => any }) =>
    screen.getByRole("img", /Self-gravitating disk/);

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 320, height: 844 },
  ]) {
    test(`draws, animates, and stays silent at ${viewport.width}px`, async ({ app, browser, screen }) => {
      await browser.setViewport(viewport);
      await browser.addInitScript(() => {
        (window as unknown as { __errors: string[] }).__errors = [];
        window.addEventListener("error", event => {
          (window as unknown as { __errors: string[] }).__errors.push(event.message);
        });
        window.addEventListener("unhandledrejection", event => {
          (window as unknown as { __errors: string[] }).__errors.push(String(event.reason));
        });
      });

      await app.open("/ascii-galaxy/?n=320");
      const sky = skyLocator(screen);
      await sky.waitFor();
      const initial = await browser.evaluate(() => (document.getElementById("sky") as HTMLCanvasElement).toDataURL());

      await expect
        .poll(() => browser.evaluate(() => (document.getElementById("sky") as HTMLCanvasElement).toDataURL()))
        .not.toBe(initial);
      await expect(screen.getByText(/Spiral arms form from gravity alone/)).toBeVisible();
      const debug = await browser.evaluate(() => ({
        hasFrameTimes: "frameTimes" in window,
        errors: (window as unknown as { __errors: string[] }).__errors,
        media: performance
          .getEntriesByType("resource")
          .filter(entry => (entry as PerformanceResourceTiming).initiatorType === "audio" || (entry as PerformanceResourceTiming).initiatorType === "video")
          .map(entry => entry.name),
      }));
      expect(debug).toEqual({ hasFrameTimes: false, errors: [], media: [] });
    });
  }

  test("reduced motion draws a still frame that survives resizing", async ({ app, browser }) => {
    await browser.emulateMedia({ reducedMotion: "reduce" });
    await app.open("/ascii-galaxy/?measure&n=320");
    await expect.poll(() => browser.evaluate(() => (window as unknown as { frameTimes: number[] }).frameTimes.length)).toBe(1);
    const initial = await browser.evaluate(() => (document.getElementById("sky") as HTMLCanvasElement).toDataURL());
    await browser.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const afterWait = await browser.evaluate(() => (document.getElementById("sky") as HTMLCanvasElement).toDataURL());

    await browser.setViewport({ width: 320, height: 844 });
    await expect.poll(() => browser.evaluate(() => (window as unknown as { frameTimes: number[] }).frameTimes.length)).toBe(2);
    const hasBrightPixels = await browser.evaluate(() => {
      const canvas = document.getElementById("sky") as HTMLCanvasElement;
      const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
      return pixels.some((value, index) => index % 4 === 0 && value > 100);
    });

    expect(afterWait).toBe(initial);
    expect(hasBrightPixels).toBe(true);
  });

  test("settings update gravity, count, and reset, and Escape closes the sidebar", async ({ app, browser, screen }) => {
    await browser.setViewport({ width: 320, height: 844 });
    await app.open("/ascii-galaxy/?measure&still&n=480&gravity=1.03");
    const toggle = screen.getByRole("button", "Simulation settings");
    const panel = screen.getByRole("complementary", "Simulation settings");
    const readState = () =>
      browser.evaluate(() => (window as unknown as { simulationState: () => { gravity: number; count: number; firstStar: number[] } }).simulationState());

    await toggle.focus();
    await toggle.press("Enter");
    await panel.waitFor();
    const before = await readState();

    const gravity = panel.getByRole("slider", "Gravity");
    await gravity.press("Home");
    await expect.poll(readState).toMatchObject({ gravity: 0, count: 480, firstStar: before.firstStar });
    await panel.getByRole("slider", "ASCII star count").press("Home");
    await expect.poll(readState).toMatchObject({ gravity: 0, count: 32 });

    const first = (await readState()).firstStar;
    await screen.getByRole("button", "Paused. Play simulation").tap();
    await expect.poll(async () => (await readState()).firstStar).not.toEqual(first);
    await screen.getByRole("button", "Playing. Pause simulation").tap();
    await panel.getByRole("button", "Reset disk").tap();
    await expect.poll(readState).toMatchObject({ firstStar: first });
    await browser.keyboard.press("Escape");

    expect(before.gravity).toBe(1.05);
    await expect(panel).toBeHidden();
    await expect(toggle).toBeFocused();
  });

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 320, height: 844 },
  ]) {
    test(`opens validation results without horizontal overflow at ${viewport.width}px`, async ({ app, browser, screen }) => {
      await browser.setViewport(viewport);
      await app.open("/ascii-galaxy/?still");
      await screen.getByRole("button", "Simulation settings").press("Enter");
      const link = screen.getByRole("link", "Validation Results");
      await link.waitFor();
      await link.press("Enter");

      await expect(browser).toHaveURL(/\/ascii-galaxy\/validation\/index\.html$/);
      await expect(screen.getByRole("heading", "Validation Results", { level: 1 })).toBeVisible();
      await expect(screen.getByText("These results do not validate the animation.")).toBeVisible();
      await expect(screen.getByRole("table", "Linear mode, in the paper’s dimensionless units")).toContainText("0.1401–0.1423");

      const particleTable = screen.getByRole("table", /Worst radius change and passing spiral windows/);
      for (const [count, change] of [
        ["3,072", "8.8%"],
        ["6,144", "5.3%"],
        ["12,288", "4.6%"],
      ] as const) {
        const row = particleTable.getByRole("row").filter({ has: screen.getByRole("rowheader", count) });
        const cells = await row.getByRole("cell").allTextContents();
        expect(cells).toEqual([change, "0"]);
      }

      const spiralTable = screen.getByRole("table", /Live polar-mesh self-gravity/);
      await expect(spiralTable).toContainText("0.354");
      const retentionTable = screen.getByRole("table", /Worst retention measurements/);
      const retentionRow = retentionTable.getByRole("row").filter({
        has: screen.getByRole("rowheader", "0, 2, 3, 4", { exact: true }),
      });
      expect(await retentionRow.getByRole("cell").allTextContents()).toEqual(["52.4%", "65.2%", "10.9%", "5 / 11"]);
      await expect(screen.getByRole("heading", "The earlier pairwise halo model")).toBeVisible();
      await expect.poll(() => browser.evaluate(() => (document.querySelector("main img") as HTMLImageElement).naturalWidth)).toBe(1406);
      const layout = await browser.evaluate(() => ({
        lang: document.documentElement.getAttribute("lang"),
        scrollWidth: document.documentElement.scrollWidth,
      }));
      expect(layout.lang).toBe("en");
      expect(layout.scrollWidth).toBeLessThanOrEqual(viewport.width);

      await screen.getByRole("link", "← Back to the simulation").tap();
      await expect(browser).toHaveURL(/\/ascii-galaxy\/index\.html$/);
      await expect(screen.getByRole("button", "Simulation settings")).toBeVisible();
    });
  }

  test("seeded disk keeps diverse, stable glyphs and colors after evolving", async ({ app, browser }) => {
    await browser.setViewport({ width: 1440, height: 900 });
    await browser.addInitScript(() => {
      let callback: FrameRequestCallback | undefined;
      let glyphs: { glyph: string; ink: string; x: number; y: number }[] = [];
      const fillText = CanvasRenderingContext2D.prototype.fillText;
      window.requestAnimationFrame = next => {
        callback = next;
        return 1;
      };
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

    await app.open("/ascii-galaxy/?n=160&seed=19");
    const result = await browser.evaluate(() => {
      const probe = Reflect.get(window, "probeFrame") as (at: number) => { glyph: string; ink: string; x: number; y: number }[];
      const first = probe(0);
      let late = first;
      for (let frame = 1; frame <= 240; frame++) late = probe(frame * 50);
      const visible = late.filter(({ x, y }) => x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight);
      return { first, late, visible };
    });

    const identity = (marks: { glyph: string; ink: string }[]) => marks.map(m => m.glyph + m.ink).sort();
    expect(result.late).not.toEqual(result.first);
    expect(identity(result.late)).toEqual(identity(result.first));
    expect(new Set(result.visible.map(m => m.glyph)).size).toBeGreaterThanOrEqual(6);
    expect(new Set(result.visible.map(m => m.ink)).size).toBe(3);
  });

  test("dot grid follows the simulated disk and stays static when paused or reduced", async ({ app, browser, screen }) => {
    await browser.setViewport({ width: 390, height: 780 });
    await browser.addInitScript(() => {
      let callback: FrameRequestCallback | undefined;
      let dots: number[][] = [];
      const arc = CanvasRenderingContext2D.prototype.arc;
      window.requestAnimationFrame = next => {
        callback = next;
        return 1;
      };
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

    await app.open("/ascii-galaxy/?n=160&seed=19&gravity=0");
    const frames = await browser.evaluate(() => {
      const dotsAt = Reflect.get(window, "dotsAt") as (at: number) => number[][];
      const first = dotsAt(0);
      let later = first;
      for (let frame = 1; frame <= 65; frame++) later = dotsAt(frame * 50);
      return { first, later };
    });

    await screen.getByRole("button", "Playing. Pause simulation").tap();
    const paused = await browser.evaluate(() => {
      const dotsAt = Reflect.get(window, "dotsAt") as (at: number) => number[][];
      return [dotsAt(3400), dotsAt(5000)];
    });

    await browser.emulateMedia({ reducedMotion: "reduce" });
    await browser.reload();
    const reduced = await browser.evaluate(() => {
      const dotsAt = Reflect.get(window, "dotsAt") as (at: number) => number[][];
      return [dotsAt(0), dotsAt(3000)];
    });

    expect(frames.first.length).toBeGreaterThan(600);
    expect(frames.later).not.toEqual(frames.first);
    expect(paused[0]!.length).toBeGreaterThan(600);
    expect(paused[1]).toEqual([]);
    expect(reduced[0]).toEqual(frames.first);
    expect(reduced[1]).toEqual([]);
  });

  test("dark matter halo mist toggles visibility only and hides at zero gravity", async ({ app, browser, screen }) => {
    await browser.setViewport({ width: 320, height: 844 });
    await browser.emulateMedia({ reducedMotion: "reduce" });
    await app.open("/ascii-galaxy/?still&measure");
    await screen.getByRole("button", "Simulation settings").press("Enter");
    const checkbox = screen.getByRole("checkbox", "Show dark matter halo");
    const picture = () => browser.evaluate(() => (document.getElementById("sky") as HTMLCanvasElement).toDataURL());
    const readState = () =>
      browser.evaluate(() => ({
        simulation: (window as unknown as { simulationState: () => unknown }).simulationState(),
        measurement: (window as unknown as { equilibriumMeasurement: () => unknown }).equilibriumMeasurement(),
      }));

    const haloStatus = browser.locator("#halo-status");

    await expect.poll(() => browser.evaluate(() => (window as unknown as { frameTimes: number[] }).frameTimes.length)).toBeGreaterThan(0);
    const original = await picture();
    const paused = await readState();

    await checkbox.press("Space");
    await expect(haloStatus).toHaveText("Halo visible.");
    await expect.poll(picture).not.toBe(original);
    const withHalo = await readState();

    await checkbox.press("Space");
    await expect.poll(picture).toBe(original);
    const withoutHalo = await readState();

    await screen.getByRole("slider", "Gravity").press("Home");
    await checkbox.press("Space");
    await expect(haloStatus).toHaveText("Halo hidden at Gravity 0. Raise Gravity to show it.");
    await expect.poll(picture).toBe(original);

    await screen.getByRole("slider", "Gravity").press("ArrowRight");

    expect(withHalo).toEqual(paused);
    expect(withoutHalo).toEqual(paused);
    await expect(haloStatus).toHaveText("Halo visible.");
    await expect.poll(picture).not.toBe(original);
  });

  for (const viewport of [
    { width: 1440, height: 900, tapPoint: { x: 1430, y: 450 } },
    { width: 320, height: 844, tapPoint: { x: 160, y: 337 } },
  ]) {
    test(`tapping outside settings dismisses the menu without reaching the canvas at ${viewport.width}px`, async ({
      app,
      browser,
      screen,
    }) => {
      await browser.setViewport({ width: viewport.width, height: viewport.height });
      await app.open("/ascii-galaxy/?measure&still&n=32");
      await browser.evaluate(() => {
        const canvas = document.getElementById("sky")!;
        canvas.dataset.pointerDown = "0";
        canvas.addEventListener("pointerdown", () => {
          canvas.dataset.pointerDown = "1";
        });
      });

      const toggle = screen.getByRole("button", "Simulation settings");
      const panel = screen.getByRole("complementary", "Simulation settings");
      const before = await browser.evaluate(() => (window as unknown as { simulationState: () => unknown }).simulationState());

      await toggle.tap();
      await panel.waitFor();
      await panel.getByRole("slider", "Gravity").focus();
      await screen.tapAt(viewport.tapPoint);

      await expect(panel).toBeHidden();
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(toggle).toBeFocused();
      const after = await browser.evaluate(() => ({
        pointerDown: document.getElementById("sky")!.dataset.pointerDown,
        state: (window as unknown as { simulationState: () => unknown }).simulationState(),
      }));
      expect(after.pointerDown).toBe("0");
      expect(after.state).toEqual(before);
    });
  }

  for (const viewport of [
    { width: 320, height: 580 },
    { width: 390, height: 780 },
    { width: 667, height: 375 },
    { width: 768, height: 800 },
  ]) {
    test(`settings dock leaves galaxy center visible at ${viewport.width}x${viewport.height}`, async ({
      app,
      browser,
      screen,
    }) => {
      await browser.setViewport(viewport);
      await app.open("/ascii-galaxy/?measure&still&n=32");
      const toggle = screen.getByRole("button", "Simulation settings");
      const panel = screen.getByRole("complementary", "Simulation settings");
      const before = await browser.evaluate(() => (window as unknown as { simulationState: () => unknown }).simulationState());

      await toggle.tap();
      await panel.waitFor();
      const bounds = await panel.boundingBox();
      const validation = panel.getByRole("link", "Validation Results");
      await validation.scrollIntoView();

      expect(bounds!.y).toBeGreaterThan(viewport.height * 0.5);
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height);
      await expect(validation).toBeInViewport();
      const after = await browser.evaluate(() => (window as unknown as { simulationState: () => unknown }).simulationState());
      expect(after).toEqual(before);
    });
  }

  test("playback control toggles running state and disables under reduced motion", async ({ app, browser, screen }) => {
    await browser.setViewport({ width: 768, height: 800 });
    await app.open("/ascii-galaxy/?measure&still&n=32");
    const first = () =>
      browser.evaluate(() => (window as unknown as { simulationState: () => { firstStar: number[] } }).simulationState().firstStar);
    const original = await first();

    await screen.getByRole("button", "Paused. Play simulation").press("Enter");
    await screen.getByRole("button", "Playing. Pause simulation").waitFor();
    await expect.poll(first).not.toEqual(original);
    await screen.getByRole("button", "Playing. Pause simulation").press("Enter");
    await screen.getByRole("button", "Paused. Play simulation").waitFor();
    const stopped = await first();
    await browser.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    const afterWait = await first();

    await browser.emulateMedia({ reducedMotion: "reduce" });

    expect(afterWait).toEqual(stopped);
    await expect(screen.getByRole("button", "Paused by reduced-motion preference")).toBeDisabled();
  });

  test("settings update rotation speed, brightness, sparkle chance, and multi-select star colors", async ({ app, browser, screen }) => {
    await browser.setViewport({ width: 1440, height: 900 });
    await app.open("/ascii-galaxy/?measure&still&n=240&seed=19");
    const toggle = screen.getByRole("button", "Simulation settings");
    const panel = screen.getByRole("complementary", "Simulation settings");
    const picture = () => browser.evaluate(() => (document.getElementById("sky") as HTMLCanvasElement).toDataURL());
    const readState = () =>
      browser.evaluate(() =>
        (window as unknown as {
          simulationState: () => {
            playbackRate: number;
            maxBrightness: number;
            sparkleChance: number;
            starColors: string[];
          };
        }).simulationState(),
      );

    await toggle.tap();
    await panel.waitFor();
    const initialPic = await picture();
    const initial = await readState();
    expect(initial.playbackRate).toBe(0.35);
    expect(initial.maxBrightness).toBe(1);
    expect(initial.sparkleChance).toBe(0.15);
    expect(initial.starColors).toEqual(["star", "star-cool", "star-warm"]);

    await panel.getByRole("slider", "Rotation speed").press("Home");
    await panel.getByRole("slider", "Max brightness").press("Home");
    await panel.getByRole("slider", "Sparkle chance").press("End");
    await expect.poll(readState).toMatchObject({ playbackRate: 0.05, maxBrightness: 0.2, sparkleChance: 1 });
    await expect.poll(picture).not.toBe(initialPic);

    await panel.getByRole("checkbox", "Gold").click();
    await panel.getByRole("checkbox", "Ivory").click();
    await panel.getByRole("checkbox", "Blue").click();
    await panel.getByRole("checkbox", "Coral").click();
    await expect.poll(readState).toMatchObject({ starColors: ["star-gold"] });

    // Last remaining color stays checked.
    await panel.getByRole("checkbox", "Gold").click();
    await expect.poll(readState).toMatchObject({ starColors: ["star-gold"] });

    await panel.getByRole("checkbox", "Violet").click();
    await expect.poll(readState).toMatchObject({ starColors: ["star-gold", "star-violet"] });
  });

  test("measured spiral replay starts still and compares active vs frozen runs", async ({ app, browser, screen }) => {
    await browser.setViewport({ width: 320, height: 844 });
    await app.open("/ascii-galaxy/validation/index.html");
    await screen.getByRole("link", /Watch the measured two-arm pattern grow/).tap();

    const playback = screen.getByRole("button", "Play");
    const slider = screen.getByRole("slider", "Simulation time");
    await playback.waitFor();
    const picture = () => browser.evaluate(() => (document.querySelector("canvas") as HTMLCanvasElement).toDataURL());
    const initial = await picture();

    await slider.press("End");
    const time = await slider.inputValue();
    const evolved = await picture();

    await screen.getByRole("combobox", "Run").selectOption({ value: "frozen" });
    const frozenTime = await slider.inputValue();
    const frozenPic = await picture();
    await playback.tap();
    await screen.getByRole("button", "Pause").waitFor();
    await screen.getByRole("button", "Pause").tap();
    const scrollWidth = await browser.evaluate(() => document.documentElement.scrollWidth);

    expect(evolved).not.toBe(initial);
    expect(frozenTime).toBe(time);
    expect(frozenPic).not.toBe(evolved);
    await expect(playback).toBeVisible();
    expect(scrollWidth).toBeLessThanOrEqual(320);
  });
});
