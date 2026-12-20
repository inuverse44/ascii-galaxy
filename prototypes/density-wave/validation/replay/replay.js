const canvas = document.querySelector("canvas");
const context = canvas.getContext("2d");
const image = context.createImageData(canvas.width, canvas.height);
const pixels = Array.from({length: canvas.width * canvas.height}, (_, i) => {
  const x = (i % canvas.width + 0.5 - canvas.width / 2) / 15;
  const y = (canvas.height / 2 - Math.floor(i / canvas.width) - 0.5) / 15;
  const r2 = x * x + y * y;
  const r = Math.sqrt(r2);
  return r >= 2 && r < 10 ? [1 + 2 * Math.floor((r - 2) * 4), (x * x - y * y) / r2, 2 * x * y / r2] : null;
});
const slider = document.querySelector("input");
const output = document.querySelector("output");
const button = document.querySelector("button");
const select = document.querySelector("select");
const status = document.querySelector("#status");
let timer;
function stop() {
  clearInterval(timer);
  timer = undefined;
  button.textContent = "Play";
}
try {
  const response = await fetch("frames.json");
  if (!response.ok) throw new Error("Snapshot HTTP error");
  const frames = await response.json();
  if (!frames.active?.length || frames.active.length !== frames.frozen?.length) throw new Error("Invalid snapshot data");
  function draw() {
    const frame = frames[select.value][Number(slider.value)];
    output.value = Number(frame[0]).toFixed(2);
    slider.setAttribute("aria-valuetext", output.value);
    const data = image.data;
    for (let i = 0; i < pixels.length; i++) {
      const p = pixels[i];
      let contrast = 0;
      if (p) contrast = 2 * (frame[p[0]] * p[1] + frame[p[0] + 1] * p[2]) / 100000;
      const a = Math.min(1, Math.abs(contrast) / 0.16);
      const rgb = contrast >= 0 ? [247, 164, 97] : [91, 159, 239];
      for (let channel = 0; channel < 3; channel++) data[i * 4 + channel] = Math.round(16 + a * (rgb[channel] - 16));
      data[i * 4 + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  }
  slider.max = frames.active.length - 1;
  slider.addEventListener("input", () => {stop(); draw();});
  select.addEventListener("change", draw);
  button.addEventListener("click", () => {
    if (timer !== undefined) return stop();
    if (slider.value === slider.max) slider.value = 0;
    button.textContent = "Pause";
    draw();
    timer = setInterval(() => {
      slider.value = Number(slider.value) + 1;
      draw();
      if (slider.value === slider.max) stop();
    }, 110);
  });
  document.querySelector("fieldset").disabled = false;
  status.textContent = "Use Play or scrub to compare the same time in both runs.";
  draw();
} catch {
  status.textContent = "Could not load snapshots. Serve this folder over HTTP and reload.";
}
