import { render } from "preact";
import { installProtocol } from "./protocol";
const root = document.querySelector("#app")!;
installProtocol(
  () => ({
    title: "The clock",
    description: "A metadata-only sample app.",
    capabilities: [],
  }),
  () => {},
);
function tick() {
  const now = new Date();
  render(
    <main style="display:grid;place-content:center;text-align:center;height:100vh;color:#ccf4db;background:#102b2a;font:clamp(26px,10vw,140px) system-ui;font-variant-numeric:tabular-nums">
      <time>{now.toLocaleTimeString()}</time>
      <small style="font-size:0.42em">
        {now.toLocaleDateString(undefined, { dateStyle: "full" })}
      </small>
    </main>,
    root,
  );
}
tick();
setInterval(tick, 1000);
