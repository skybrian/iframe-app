import { render } from "preact";
import { installProtocol, query } from "./protocol";
const mode = query("mode", "malformed"),
  delay = Math.max(0, Number(query("delay", "1000")) || 0);
installProtocol(
  () => ({
    title: "Misbehaving sample",
    description: `Test mode: ${mode}`,
    capabilities: ["navigation", "commandDone"],
  }),
  (m, origin) => {
    if (
      (m.type !== "iframe-app:next" && m.type !== "iframe-app:previous") ||
      !m.requestId
    )
      return;
    const start = performance.now();
    setTimeout(() => {
      const payload = {
        version: 1,
        type: "iframe-app:commandDone",
        requestId: mode === "wrong-id" ? "wrong-id" : m.requestId,
        status: mode === "malformed" ? "invalid" : "ok",
        stage: "final",
        doneMs: performance.now() - start,
      };
      if (mode === "duplicate") window.parent.postMessage(payload, origin);
      window.parent.postMessage(payload, origin);
    }, delay);
  },
);
render(
  <main style="font:clamp(16px,4vw,32px) system-ui;padding:8vw;background:#fff0d7;color:#5e2608;min-height:100vh;box-sizing:border-box">
    Misbehaving protocol test
    <p>
      mode={mode} · delay={delay}ms
    </p>
    Send Next to trigger a response.
  </main>,
  document.querySelector("#app")!,
);
