import { render } from "preact";
import { installProtocol, sendCommandDone } from "./protocol";
const commands: { at: string; text: string }[] = [];
let playing = true,
  position = 0;
const requested = new URLSearchParams(location.search)
  .get("capabilities")
  ?.split(",")
  .filter(Boolean) ?? ["navigation", "pause", "commandDone"];
const capabilities = [...new Set(requested)].filter(
  (c) => c !== "commandDone" || requested.includes("navigation"),
);
const app = document.querySelector("#app")!;
function draw() {
  render(
    <main style="font:clamp(14px,2.4vw,22px) system-ui;background:#101923;color:#eaf3f8;min-height:100vh;box-sizing:border-box;padding:clamp(12px,3vw,32px)">
      <header style="font-size:12px;color:#8bc7d8">
        IFRAME APP / DIAGNOSTICS
      </header>
      <h1 style="font-size:clamp(27px,5vw,58px);margin:8px 0">
        Protocol monitor
      </h1>
      <section style="display:flex;gap:clamp(12px,3vw,36px);flex-wrap:wrap">
        <article>
          <small>PLAYBACK</small>
          <h2 style="margin:4px 0">{playing ? "Playing" : "Paused"}</h2>
        </article>
        <article>
          <small>POSITION</small>
          <h2 style="margin:4px 0">{position}</h2>
        </article>
        <article>
          <small>CAPABILITIES</small>
          <h2 style="margin:4px 0;font-size:clamp(14px,2.4vw,22px)">
            {capabilities.join(" · ")}
          </h2>
        </article>
      </section>
      <h2 style="font-size:1em;margin:12px 0 4px">
        Incoming commands <small>({commands.length})</small>
      </h2>
      <ol style="margin:0;padding-left:22px;max-height:22vh;overflow:auto">
        {commands
          .slice(-12)
          .reverse()
          .map((c) => (
            <li>
              {c.at} — {c.text}
            </li>
          ))}
      </ol>
    </main>,
    app,
  );
}
installProtocol(
  () => ({
    title: "Protocol diagnostics",
    description: "Live view of host commands and app capabilities.",
    capabilities,
  }),
  (message, origin) => {
    const started = performance.now();
    if (
      message.type === "iframe-app:next" &&
      capabilities.includes("navigation")
    )
      position++;
    else if (
      message.type === "iframe-app:previous" &&
      capabilities.includes("navigation")
    )
      position = Math.max(0, position - 1);
    else if (
      message.type === "iframe-app:pause" &&
      capabilities.includes("pause")
    )
      playing = false;
    else if (
      message.type === "iframe-app:resume" &&
      capabilities.includes("pause")
    )
      playing = true;
    else return;
    if (commands.length === 100) commands.shift();
    commands.push({ at: new Date().toLocaleTimeString(), text: message.type });
    draw();
    if (
      (message.type === "iframe-app:next" ||
        message.type === "iframe-app:previous") &&
      message.requestId &&
      capabilities.includes("commandDone")
    )
      sendCommandDone(origin, message.requestId, started);
  },
);
draw();
