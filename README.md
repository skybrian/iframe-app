# iframe-app

A small protocol for discovering and controlling web apps in iframes. The
[protocol v1 specification](spec/protocol.md) is the contract. Hosts and apps
can implement it independently, in any language. The optional TypeScript
package provides message schemas, not a UI or a messaging framework.

## Try it locally

```sh
bun install --frozen-lockfile
bun run serve
```

Open [the test device](http://127.0.0.1:8030/) and press **Next**. Watch the
position change in Diagnostics and compare the completion time with the round
trip in the inspector. Switch to Clock to check that unsupported controls are
disabled. The [sample index](http://127.0.0.1:8030/samples/) lists standalone
pages to embed in your own host. Restart the server after editing sources.

### Test an app

Allow the device origin `http://127.0.0.1:8030` in your development app's
parent-origin check and CSP `frame-ancestors`. Paste your app URL into the
device. Use HTTPS or a loopback HTTP URL. The device sends discovery on frame
load; if the app takes longer than five seconds, try **Refresh info**.

Use a trusted device instance and test data. Anyone operating the host can
read the URL, including its fragment. The device does not save submitted URLs
or include them in its message log. The input, browser tools and app itself
can still expose them. The iframe is not a sandbox for untrusted code.

### Test a host

Samples accept messages from their own origin by default. To authorize one
additional parent, rebuild with its exact origin, not its full URL:

```sh
TRUSTED_HOST_ORIGIN=http://localhost:4000 bun run serve
```

Embed a page under `http://127.0.0.1:8030/samples/`:

| Page | What to check |
| --- | --- |
| `diagnostics.html` | Timestamped commands, position, playback. Try `?capabilities=navigation,pause` to disable completion or `?capabilities=` for no controls. |
| `clock.html` | Live clock with metadata only. |
| `carousel.html` | Pause, step manually, resume. `?interval=3000` sets the advance interval in milliseconds. |
| `unresponsive.html` | A page with no protocol. Discovery times out but the page stays visible. |
| `misbehaving.html` | Send tracked navigation. Set `?mode=wrong-id&delay=100` or use `malformed` (default), `duplicate`, or `delayed`. Delay is in milliseconds. |

## Use the schemas

In a Bun project, install a pinned Git revision and commit your lockfile:

```sh
bun add 'github:skybrian/iframe-app#<commit-or-tag>' valibot
```

Replace the placeholder with an existing commit or release tag. The root
exports TypeScript directly. For a host, check the sender **before** parsing:

```ts
import * as v from 'valibot';
import { AppMessageSchema, type HostMessage } from '@skybrian/iframe-app';

// frame is the intended iframe; appOrigin comes from its configured URL.
let pending: string | undefined;
window.addEventListener('message', event => {
  if (event.origin !== appOrigin || event.source !== frame.contentWindow) return;
  const result = v.safeParse(AppMessageSchema, event.data);
  if (!result.success) return;
  const reply = result.output;
  if (reply.type !== 'iframe-app:info' || reply.requestId !== pending) return;
  pending = undefined;
  showInfo(reply.info); // render as text, not HTML
});
frame.addEventListener('load', () => {
  pending = crypto.randomUUID();
  const query: HostMessage = {version: 1, type: 'iframe-app:getInfo', requestId: pending};
  frame.contentWindow?.postMessage(query, appOrigin);
});
```

This illustrates discovery only. In production, also expire pending requests,
reset state on navigation and remove listeners on teardown. See the
[test device](apps/test-device/src/index.tsx) for a complete host.

On the app side, install a listener before `load`. Require an embedded window,
`event.source === window.parent` and an explicitly allowed `event.origin`.
Parse with `HostMessageSchema`, answer `getInfo` with an `AppMessage` echoing
the request ID, and target only the verified parent origin. Advertise only
controls you implement. See the [sample listener](apps/sample-apps/src/protocol.ts)
and [clock](apps/sample-apps/src/clock.tsx). Neither schema checks origins,
request correlation or message ordering.

## Verification

```sh
bun test
bun run typecheck
# Browser tests also need Node.js 22 and Chromium:
bun x playwright install chromium --only-shell
bun run test:browser
```

Playwright starts a test server on `http://127.0.0.1:8031`. To exercise another
app, authorize that origin and supply `IFRAME_APP_URL` in the environment.
Run `bun run test:browser -g external` for just that check. It verifies
discovery, sends Next and Previous if advertised, and checks correlated
completion if supported. It cannot verify what an external app renders.
Use a disposable URL: browser diagnostics or failure artifacts can contain
sensitive content. The built-in tests also check the host, including recovery
from missing replies, bad messages and incorrect origins.

## Build and release

`bun run build` writes static files to `dist/`. Serve that directory at the
root of a dedicated HTTPS origin. Set `TRUSTED_HOST_ORIGIN` at build time if
needed; allow the intended parents to frame the samples. `HOST` and `PORT`
configure the local server only. Do not expose the development server publicly.

Before a release, run all checks, review the specification against the schemas
and examples, and tag the tested commit with a semantic version such as
`v0.1.0`. Publish the tag and release notes, not an npm package. Consumers
upgrade independently by updating their pinned revision. Package versions are
separate from the numeric wire version; incompatible message changes require
a new wire version. Document migration steps before retiring an old one.
