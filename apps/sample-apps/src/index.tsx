import { render } from "preact";
const items = [
  [
    "diagnostics",
    "TV-readable protocol diagnostics; inspect commands, playback, position, and capabilities.",
  ],
  ["clock", "Metadata-only app with no advertised controls."],
  [
    "carousel",
    "Automatic carousel with host next/previous/pause/resume controls.",
  ],
  ["unresponsive", "A page that renders but never answers discovery."],
  [
    "misbehaving",
    "Configurable malformed, delayed, or wrong-request-ID completion replies.",
  ],
];
render(
  <main style="font:20px system-ui;max-width:900px;margin:5vh auto;padding:20px">
    <h1>iframe-app samples</h1>
    <p>
      Examples for exercising discovery, control, playback, and error handling.
    </p>
    <ul>
      {items.map(([name, description]) => (
        <li style="margin:24px 0">
          <a href={`/samples/${name}.html`} style="font-size:26px">
            {name}
          </a>
          <p>{description}</p>
        </li>
      ))}
    </ul>
    <p>
      Test options: carousel accepts <code>?interval=3000</code>. Misbehaving
      accepts <code>?mode=malformed|wrong-id|duplicate|delayed</code> and{" "}
      <code>?delay=1000</code>. Diagnostics accepts{" "}
      <code>?capabilities=navigation,pause,commandDone</code>.
    </p>
  </main>,
  document.querySelector("#app")!,
);
