import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { render } from "preact";
import * as v from "valibot";
import {
  AppMessageSchema,
  type HostMessage,
  type AppMessage,
} from "../../../packages/protocol/src/index";

type AppInfo = {
  title: string;
  description?: string;
  capabilities: string[];
};
type LogEntry = {
  id: number;
  time: string;
  direction: "host" | "app" | "system";
  label: string;
  detail: string;
  kind?: "ok" | "error" | "pending";
};
type Pending = { type: "info" | "command"; started: number; timer: number };

const samples = [
  ["diagnostics", "Diagnostics", "/samples/diagnostics.html"],
  ["clock", "Clock", "/samples/clock.html"],
  ["carousel", "Carousel", "/samples/carousel.html"],
  ["unresponsive", "Unresponsive", "/samples/unresponsive.html"],
  ["misbehaving", "Misbehaving", "/samples/misbehaving.html"],
] as const;
const discoveryTimeout = 5_000;
const commandTimeout = 10_000;
const maxPending = 40;

function App() {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const pending = useRef(new Map<string, Pending>());
  const serial = useRef(0);
  const [url, setUrl] = useState("/samples/diagnostics.html");
  const [draft, setDraft] = useState("/samples/diagnostics.html");
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [status, setStatus] = useState("Waiting for app");
  const [log, setLog] = useState<LogEntry[]>([]);
  const [ratio, setRatio] = useState("16 / 10");
  const [pendingCount, setPendingCount] = useState(0);
  const [frameKey, setFrameKey] = useState(0);

  const addLog = (
    direction: LogEntry["direction"],
    label: string,
    detail: string,
    kind?: LogEntry["kind"],
  ) => {
    setLog((old) => [
      ...old.slice(-99),
      {
        id: ++serial.current,
        time: new Date().toLocaleTimeString([], { hour12: false }),
        direction,
        label,
        detail,
        kind,
      },
    ]);
  };
  const syncPendingCount = () => setPendingCount(pending.current.size);
  const clearPending = () => {
    for (const item of pending.current.values())
      window.clearTimeout(item.timer);
    pending.current.clear();
    syncPendingCount();
  };
  const currentTarget = () => {
    const frame = frameRef.current;
    if (!frame?.contentWindow) return null;
    try {
      const parsed = new URL(url, window.location.href);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:")
        return null;
      if (parsed.origin === "null") return null;
      return { frame, origin: parsed.origin };
    } catch {
      return null;
    }
  };
  const send = (message: HostMessage, detail?: string) => {
    const target = currentTarget();
    if (!target) {
      addLog(
        "system",
        "Not sent",
        "The app URL is not a valid HTTP(S) URL.",
        "error",
      );
      return false;
    }
    try {
      target.frame.contentWindow!.postMessage(message, target.origin);
      addLog(
        "host",
        message.type.replace("iframe-app:", ""),
        detail ?? "Message sent",
      );
      return true;
    } catch {
      addLog("system", "Not sent", "The frame is not available.", "error");
      return false;
    }
  };
  const newRequestId = (prefix: string) =>
    `${prefix}-${Date.now().toString(36)}-${(++serial.current).toString(36)}`;
  const track = (id: string, type: Pending["type"], timeout: number) => {
    if (pending.current.size >= maxPending) {
      const oldest = pending.current.keys().next().value;
      if (oldest) {
        const previous = pending.current.get(oldest);
        if (previous) window.clearTimeout(previous.timer);
        pending.current.delete(oldest);
      }
    }
    const started = performance.now();
    const timer = window.setTimeout(() => {
      if (!pending.current.has(id)) return;
      pending.current.delete(id);
      syncPendingCount();
      if (type === "info") {
        setStatus("No protocol response");
        addLog(
          "system",
          "Discovery timed out",
          "The frame may still be running; retry discovery if needed.",
          "error",
        );
      } else {
        addLog(
          "system",
          "Command timed out",
          "No completion received. The action was not retried.",
          "error",
        );
      }
    }, timeout);
    pending.current.set(id, { type, started, timer });
    syncPendingCount();
  };
  const discover = () => {
    const id = newRequestId("info");
    for (const [pendingId, request] of pending.current) {
      if (request.type === "info") {
        window.clearTimeout(request.timer);
        pending.current.delete(pendingId);
      }
    }
    syncPendingCount();
    setStatus("Discovering…");
    const sent = send({
      version: 1,
      type: "iframe-app:getInfo",
      requestId: id,
    });
    if (sent) track(id, "info", discoveryTimeout);
  };
  const navigate = (direction: "next" | "previous") => {
    if (!info?.capabilities.includes("navigation")) return;
    const tracked = info.capabilities.includes("commandDone");
    const requestId = tracked ? newRequestId(direction) : undefined;
    const message: HostMessage =
      direction === "next"
        ? {
            version: 1,
            type: "iframe-app:next",
            ...(requestId ? { requestId } : {}),
          }
        : {
            version: 1,
            type: "iframe-app:previous",
            ...(requestId ? { requestId } : {}),
          };
    if (
      send(
        message,
        requestId ? `Message sent · request ${requestId}` : "Message sent",
      ) &&
      requestId
    ) {
      track(requestId, "command", commandTimeout);
    }
  };
  const playback = (action: "pause" | "resume") => {
    if (info?.capabilities.includes("pause"))
      send({ version: 1, type: `iframe-app:${action}` } as HostMessage);
  };
  const loadUrl = (value: string) => {
    const entered = value.trim();
    if (!entered) {
      addLog(
        "system",
        "Invalid URL",
        "Enter an app URL before loading.",
        "error",
      );
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(entered, window.location.href);
    } catch {
      addLog("system", "Invalid URL", "Enter a valid HTTP(S) URL.", "error");
      return;
    }
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(
      parsed.hostname,
    );
    if (
      (parsed.protocol !== "https:" &&
        !(parsed.protocol === "http:" && loopback)) ||
      parsed.username ||
      parsed.password
    ) {
      addLog(
        "system",
        "Invalid URL",
        "Use HTTPS, or HTTP on a loopback address, without embedded credentials.",
        "error",
      );
      return;
    }
    if (
      parsed.origin === window.location.origin &&
      parsed.pathname === window.location.pathname
    ) {
      addLog(
        "system",
        "Invalid URL",
        "The host page cannot be embedded in itself.",
        "error",
      );
      return;
    }
    clearPending();
    setInfo(null);
    setStatus("Loading app…");
    setUrl(parsed.href);
    setDraft(parsed.href);
    setFrameKey((key) => key + 1);
    addLog(
      "system",
      "Navigation",
      "App frame source changed; previous requests retired.",
    );
  };

  useLayoutEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const target = currentTarget();
      if (
        !target ||
        event.source !== target.frame.contentWindow ||
        event.origin !== target.origin
      )
        return;
      const result = v.safeParse(AppMessageSchema, event.data);
      if (!result.success) {
        addLog(
          "system",
          "Rejected message",
          "The app message did not match the protocol schema.",
          "error",
        );
        return;
      }
      const message = result.output as AppMessage;
      if (message.type === "iframe-app:info") {
        const request = pending.current.get(message.requestId);
        if (!request || request.type !== "info") return;
        window.clearTimeout(request.timer);
        pending.current.delete(message.requestId);
        syncPendingCount();
        setInfo(message.info);
        setStatus("Connected");
        addLog(
          "app",
          "Info",
          `${message.requestId} · ${message.info.capabilities.length} capabilities`,
          "ok",
        );
      } else if (message.type === "iframe-app:commandDone") {
        const request = pending.current.get(message.requestId);
        if (!request || request.type !== "command") return;
        const elapsed = Math.max(0, performance.now() - request.started);
        if (message.stage === "final") {
          window.clearTimeout(request.timer);
          pending.current.delete(message.requestId);
          syncPendingCount();
        }
        addLog(
          "app",
          `Command ${message.stage}`,
          `${message.requestId} · ${message.status} · app ${message.doneMs.toFixed(1)} ms · round trip ${elapsed.toFixed(1)} ms`,
          message.status === "error" ? "error" : "ok",
        );
      }
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      clearPending();
    };
  }, [url]);

  const onFrameLoad = () => {
    clearPending();
    setInfo(null);
    setStatus("Discovering…");
    addLog("system", "Frame loaded", "Checking for protocol support.");
    discover();
  };
  const fullscreen = async () => {
    const frame = frameRef.current;
    if (!frame) return;
    try {
      if (document.fullscreenElement === frame) await document.exitFullscreen();
      else await frame.requestFullscreen();
    } catch {
      addLog(
        "system",
        "Fullscreen unavailable",
        "The browser did not allow fullscreen.",
        "error",
      );
    }
  };
  const capabilities = info?.capabilities ?? [];

  return (
    <main class="shell">
      <header class="topbar">
        <a
          class="brand"
          href="#"
          aria-label="Test Device home"
          onClick={(e) => e.preventDefault()}
        >
          <span class="brand-mark">TD</span>
          <span>
            Test Device<small>IFRAME APP LAB</small>
          </span>
        </a>
        <div class="top-meta">
          <span class="live-dot" /> LOCAL SESSION{" "}
          <span class="version">PROTOCOL V1</span>
        </div>
      </header>
      <div class="layout">
        <section class="main-column">
          <div class="intro">
            <div>
              <p class="eyebrow">
                REFERENCE HOST <span>·</span> INTERACTIVE SANDBOX
              </p>
              <h1>Test an embedded app.</h1>
              <p class="lede">
                Load any app, inspect its protocol handshake, and try its
                advertised controls.
              </p>
            </div>
            <div class="status-pill">
              <span
                class={
                  status === "Connected" ? "status-dot connected" : "status-dot"
                }
              />
              {status}
            </div>
          </div>
          <section class="card source-card">
            <div class="card-heading">
              <div>
                <span class="step">01</span>
                <h2>App source</h2>
              </div>
              <span class="subtle">URL is only used for this session</span>
            </div>
            <form
              class="url-form"
              onSubmit={(e) => {
                e.preventDefault();
                loadUrl(draft);
              }}
            >
              <label class="url-field">
                <span class="field-label">URL</span>
                <input
                  data-testid="app-url"
                  aria-label="App URL"
                  value={draft}
                  onInput={(e) => setDraft(e.currentTarget.value)}
                  spellcheck={false}
                  autoComplete="off"
                />
              </label>
              <button
                data-testid="load-app"
                class="button primary"
                type="submit"
              >
                Load app <span aria-hidden="true">↗</span>
              </button>
            </form>
            <div class="samples-row">
              <span class="field-label">SAMPLES</span>
              <div class="sample-buttons">
                {samples.map(([key, name, path]) => (
                  <button
                    data-testid={`sample-${key}`}
                    class={`sample-chip ${url.endsWith(path) ? "selected" : ""}`}
                    type="button"
                    onClick={() => loadUrl(path)}
                    key={key}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
            <p class="privacy-note">
              <span aria-hidden="true">◉</span> No URL persistence or URL
              logging. Referrer is disabled.
            </p>
          </section>
          <section class="card preview-card">
            <div class="card-heading preview-heading">
              <div>
                <span class="step">02</span>
                <h2>Live preview</h2>
              </div>
              <div class="preview-actions">
                <label class="ratio-select">
                  <span class="field-label">ASPECT</span>
                  <select
                    data-testid="aspect-ratio"
                    value={ratio}
                    onChange={(e) => setRatio(e.currentTarget.value)}
                  >
                    <option value="16 / 10">16:10</option>
                    <option value="16 / 9">16:9</option>
                    <option value="4 / 3">4:3</option>
                    <option value="1 / 1">1:1</option>
                    <option value="9 / 16">9:16</option>
                  </select>
                </label>
                <button
                  data-testid="fullscreen-preview"
                  class="icon-button"
                  type="button"
                  aria-label="Fullscreen preview"
                  title="Fullscreen"
                  onClick={fullscreen}
                >
                  ⛶
                </button>
              </div>
            </div>
            <div class="frame-wrap" style={{ aspectRatio: ratio }}>
              <iframe
                data-testid="preview-frame"
                key={frameKey}
                ref={frameRef}
                src={url}
                title={info?.title ?? "Embedded app preview"}
                referrerPolicy="no-referrer"
                onLoad={onFrameLoad}
              />
            </div>
            <div class="frame-footer">
              <span class="frame-indicator" />
              <span>{info ? info.title : "App preview"}</span>
              <span class="footer-spacer" />
              {info ? (
                <span class="origin-chip">
                  {(() => {
                    try {
                      return new URL(url, location.href).host;
                    } catch {
                      return "Local app";
                    }
                  })()}
                </span>
              ) : (
                <span class="subtle">Waiting for discovery</span>
              )}
            </div>
          </section>
          <section class="card controls-card">
            <div class="card-heading">
              <div>
                <span class="step">03</span>
                <h2>Host controls</h2>
              </div>
              <button
                data-testid="refresh-info"
                class="text-button"
                type="button"
                onClick={discover}
              >
                ↻ &nbsp;Refresh info
              </button>
            </div>
            {info ? (
              <>
                <div class="app-summary">
                  <div class="app-icon">⌘</div>
                  <div class="app-copy">
                    <strong>{info.title}</strong>
                    <span>
                      {info.description || "No description provided."}
                    </span>
                  </div>
                  <span class="cap-count">
                    {capabilities.length} CAPABILITIES
                  </span>
                </div>
                <div class="control-grid">
                  <div class="control-group">
                    <span class="field-label">NAVIGATION</span>
                    <div class="button-pair">
                      <button
                        data-testid="nav-previous"
                        class="button control"
                        disabled={!capabilities.includes("navigation")}
                        onClick={() => navigate("previous")}
                      >
                        ← Previous
                      </button>
                      <button
                        data-testid="nav-next"
                        class="button control"
                        disabled={!capabilities.includes("navigation")}
                        onClick={() => navigate("next")}
                      >
                        Next →
                      </button>
                    </div>
                  </div>
                  <div class="control-group">
                    <span class="field-label">PLAYBACK</span>
                    <div class="button-pair">
                      <button
                        data-testid="playback-pause"
                        class="button control"
                        disabled={!capabilities.includes("pause")}
                        onClick={() => playback("pause")}
                      >
                        Ⅱ Pause
                      </button>
                      <button
                        data-testid="playback-resume"
                        class="button control"
                        disabled={!capabilities.includes("pause")}
                        onClick={() => playback("resume")}
                      >
                        ▶ Resume
                      </button>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div class="empty-info">
                <span class="empty-icon">⌁</span>
                <div>
                  <strong>No app information yet</strong>
                  <p>
                    Controls appear after a valid discovery response. The
                    preview remains available without protocol support.
                  </p>
                </div>
                <button class="button secondary" onClick={discover}>
                  Try discovery
                </button>
              </div>
            )}
            <div class="capability-strip">
              <span class="field-label">CAPABILITIES</span>
              {capabilities.length ? (
                <div class="tags">
                  {capabilities.map((cap) => (
                    <span class="tag" key={cap}>
                      {cap}
                    </span>
                  ))}
                </div>
              ) : (
                <span class="subtle">{info ? "None" : "Not discovered"}</span>
              )}
            </div>
          </section>
        </section>
        <aside data-testid="message-log" class="log-card card">
          <div class="log-header">
            <div>
              <span class="eyebrow">INSPECTOR</span>
              <h2>Message log</h2>
            </div>
            <button
              data-testid="clear-log"
              class="icon-button"
              aria-label="Clear message log"
              title="Clear log"
              onClick={() => setLog([])}
            >
              ⌫
            </button>
          </div>
          <div class="log-summary">
            <span>
              <i class="live-dot" /> LIVE
            </span>
            <span>{pendingCount} PENDING</span>
          </div>
          <div class="log-list" aria-live="polite">
            {log.length ? (
              [...log].reverse().map((entry) => (
                <article class="log-entry" key={entry.id}>
                  <div class="log-line">
                    <span class={`direction ${entry.direction}`}>
                      {entry.direction === "host"
                        ? "↑ HOST"
                        : entry.direction === "app"
                          ? "↓ APP"
                          : "· SYSTEM"}
                    </span>
                    <time>{entry.time}</time>
                  </div>
                  <strong class={entry.kind === "error" ? "log-error" : ""}>
                    {entry.label}
                  </strong>
                  <p>{entry.detail}</p>
                </article>
              ))
            ) : (
              <div class="log-empty">
                <span>⌁</span>
                <strong>Listening for messages</strong>
                <p>Protocol events and discovery results appear here.</p>
              </div>
            )}
          </div>
          <div class="log-foot">
            <span class="shield">◇</span> Messages validated against protocol v1
          </div>
        </aside>
      </div>
      <footer class="page-foot">
        <span>
          IFRAME APP PROTOCOL <b>V1</b>
        </span>
        <span>Messages checked by origin, source &amp; schema</span>
      </footer>
    </main>
  );
}

render(<App />, document.getElementById("app")!);
