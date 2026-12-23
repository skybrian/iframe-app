import { render } from "preact";
import { installProtocol, query, sendCommandDone } from "./protocol";
const slides = [
  "A calm blue sky",
  "A bright green field",
  "A warm orange sunset",
  "A deep violet night",
];
let index = 0,
  paused = false;
const root = document.querySelector("#app")!;
const interval = Number(query("interval", "3000")) || 3000;
const capabilities = ["navigation", "pause", "commandDone"];
function draw() {
  render(
    <main
      style={`font:clamp(26px,6vw,68px) system-ui;text-align:center;padding:clamp(30px,10vh,90px) 3vw;background:${["#dff4ff", "#e4f6d1", "#ffe4c8", "#e7ddff"][index]};min-height:100vh;box-sizing:border-box`}
    >
      {slides[index]}
      <p style="font-size:clamp(14px,2.5vw,22px)">
        {index + 1} / {slides.length} · {paused ? "Paused" : "Auto"}
      </p>
    </main>,
    root,
  );
}
installProtocol(
  () => ({
    title: "Sample carousel",
    description: "Automatic and host-controlled slides.",
    capabilities,
  }),
  (m, origin) => {
    const started = performance.now();
    if (m.type === "iframe-app:next" && capabilities.includes("navigation"))
      index = (index + 1) % slides.length;
    else if (
      m.type === "iframe-app:previous" &&
      capabilities.includes("navigation")
    )
      index = (index + slides.length - 1) % slides.length;
    else if (m.type === "iframe-app:pause" && capabilities.includes("pause"))
      paused = true;
    else if (m.type === "iframe-app:resume" && capabilities.includes("pause"))
      paused = false;
    else return;
    draw();
    if (
      (m.type === "iframe-app:next" || m.type === "iframe-app:previous") &&
      m.requestId &&
      capabilities.includes("commandDone")
    )
      sendCommandDone(origin, m.requestId, started);
  },
);
setInterval(() => {
  if (!paused) {
    index = (index + 1) % slides.length;
    draw();
  }
}, interval);
draw();
