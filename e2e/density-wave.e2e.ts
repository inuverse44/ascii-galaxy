import { expect, test } from "@playwright/test";

const landing = "http://127.0.0.1:5175/";

for (const viewport of [{ width: 1440, height: 900 }, { width: 320, height: 844 }]) {
  test(`the density-wave landing draws and stays silent at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    const media: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => {
      if (request.resourceType() === "media") media.push(request.url());
    });
    await page.goto(landing + "?n=800");
    const sky = page.getByRole("img", { name: /rotating spiral arms/ });
    await expect(sky).toBeVisible();
    const initial = await sky.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
    await expect.poll(() => sky.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())).not.toBe(initial);
    await expect(page.getByText(/not galaxy evolution/)).toBeVisible();
    expect(await page.evaluate(() => "frameTimes" in window)).toBe(false);
    expect(media).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("reduced motion draws a still that survives resizing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(landing + "?measure&t=120&n=800");
  const sky = page.getByRole("img", { name: /rotating spiral arms/ });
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
