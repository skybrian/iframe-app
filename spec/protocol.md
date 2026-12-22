# iframe-app protocol v1

**Draft for review.** A host displays a web app in an iframe. The app owns its
content and rendering. The host can ask what the app supports and translate its
own controls into a small set of commands. Neither side needs to know the other's
implementation, URL structure, or UI.

This document defines the wire contract. **Must** indicates a requirement,
**should** a recommendation, and **may** an option. Examples are illustrative.
Only discovery is required of every v1 app. A page that implements no protocol
can still be displayed, but is not a v1 app.

## Transport and trust

Use `window.postMessage` between the immediate parent and the embedded window.
Send one object per message, not a JSON string. Use only JSON-compatible data:
objects with string keys, arrays, strings, finite numbers, booleans and null.
No transferred objects are needed.

- The host must send to the intended iframe's `contentWindow` with the exact
  expected app origin as `targetOrigin`. It must accept messages only when
  `event.source` is that window **and** `event.origin` matches that origin.
  Bind these checks and all pending requests to each iframe separately.
- An app must accept messages only when embedded, from `window.parent`, and
  only from an origin it authorizes. It must reply to that parent using the
  verified sender origin as `targetOrigin`, including for deferred replies.
- Compare complete origins (scheme, host and effective port), not URL prefixes.
  Never use `*` as a target or trust an origin supplied in message data.
  Opaque origins are unsupported. Use HTTPS outside local development.
  A redirect to a different origin does not authorize that origin.
- Check the sender before processing data. Validate messages before acting;
  treat metadata as untrusted text, never markup. Request IDs are for
  correlation, not authorization. Do not put credentials or secret URLs in
  protocol fields or diagnostic logs.

The app should also restrict framing to intended hosts using CSP
`frame-ancestors`. Framing policy does not replace message checks. A shared
origin is a shared trust boundary: these checks cannot distinguish paths on it.

## Message rules

Every message must have `version` (the number `1`) and `type` (one of the exact
strings below). The tables list **additional** fields. `?` means optional;
omit absent fields rather than sending null. All names are case-sensitive.
String lengths count UTF-16 code units.

A `requestId` is a nonempty string of at most 128 units. The host must choose a
fresh ID per request, including across reloads and retries. Replies must echo it
unchanged. The host must ignore replies of the wrong kind or with no matching
outstanding request (including duplicate terminal replies).

Receivers must ignore unauthorized, malformed, wrong-direction and unknown
messages, including unsupported versions, without replying. Ignore unknown
object fields and unknown capability names. New optional information may be
added within v1; changes that alter existing semantics or require new fields
need a new version. There is no implicit version negotiation.

## Discovery

| Direction | Type | Additional fields |
| --- | --- | --- |
| Host → app | `iframe-app:getInfo` | `requestId` |
| App → host | `iframe-app:info` | `requestId`, `info` object |

1. The app must install its listener by the time the iframe fires `load`.
   The host installs its reply listener before sending `getInfo` on `load`.
2. The app must answer each valid request once with its current metadata and
   capabilities. It may defer the reply while loading metadata, but should not
   wait for all content to render. If metadata is unavailable, use a generic
   app title. `info` means the app can handle its advertised commands.
3. Until a valid reply arrives, the host should display the frame with a
   fallback title and no app controls. Use a finite discovery timeout (suggested
   default: 5 seconds). On expiry retire the ID; the host may query again.
   Silence does not mean the frame failed to render.
4. A new query replaces any outstanding query. A matching reply replaces the
   entire metadata and capability snapshot. The host may refresh it without
   reloading. A refresh timeout need not erase an existing snapshot.
5. On replacement, removal, navigation initiated by the host, or a new iframe
   `load`, discard the prior snapshot and all pending requests for that frame.
   Do not replay navigation commands into a new document.

`info` contains:

| Field | Value |
| --- | --- |
| `title` | Required nonempty string, not solely whitespace |
| `description?` | Plain text string |
| `capabilities` | Array of distinct nonempty strings; `[]` means display only |

Example: a host discovers an app with automatic progression and manual controls.

```json
{"version":1,"type":"iframe-app:getInfo","requestId":"q1"}
```

```json
{
  "version": 1,
  "type": "iframe-app:info",
  "requestId": "q1",
  "info": {
    "title": "Garden camera",
    "description": "A new view every minute",
    "capabilities": ["navigation", "pause", "commandDone"]
  }
}
```

## Controls

All controls go from host to app. Each capability is independent. The host
must only send supported controls; the app must ignore unsupported ones.

| Capability | Type | Additional fields | Meaning |
| --- | --- | --- | --- |
| `navigation` | `iframe-app:next` | `requestId?` | Advance one logical item |
| `navigation` | `iframe-app:previous` | `requestId?` | Go back one logical item |
| `pause` | `iframe-app:pause` | none | Stop automatic progression |
| `pause` | `iframe-app:resume` | none | Allow automatic progression |

The app defines an item and whether to wrap or stay at a boundary. Apply
navigation in receipt order relative to the latest requested position, even if
rendering lags. An app may skip rendering intermediate positions. Pause and
resume are idempotent, not toggles. Manual navigation works while paused and
must not resume automatic progression. The host may send its desired playback
state after discovery. Pause does not require stopping background data refresh.

```json
{"version":1,"type":"iframe-app:pause"}
```

## Optional navigation completion

`commandDone` requires `navigation`. Only hosts requesting a completion from
an app advertising `commandDone` should include a navigation `requestId`.
Without an ID or without the capability, execute supported navigation without
replying. Pause and resume have no replies.

For each tracked navigation, the app must send one terminal
`iframe-app:commandDone` to the host while the document remains active.
It may first send one successful preview for the same ID.

| Additional field | Value |
| --- | --- |
| `requestId` | ID of the navigation command |
| `status` | `ok` (applied, including a boundary no-op), `superseded` (replaced by a later request), or `error` (could not apply) |
| `stage` | `preview` for an intermediate rendering, `final` for a terminal result; only `ok` permits `preview` |
| `doneMs` | Nonnegative finite milliseconds from command receipt to this result, using a monotonic clock |
| `marks?` | Object with at most 20 app-defined names (1–64 units each), each mapped to a nonnegative finite elapsed time in milliseconds from the same start |

For example, after pausing, the host advances one item and measures completion:

```json
{"version":1,"type":"iframe-app:next","requestId":"n2"}
```

```json
{"version":1,"type":"iframe-app:commandDone","requestId":"n2","status":"ok","stage":"final","doneMs":42,"marks":{"renderStart":30}}
```

Completion measures the app's work, not guaranteed physical display time.
The host must not block further input on a reply. It should bound pending
requests and expire them after a finite timeout (suggested default: 10 seconds).
A preview does not retire the ID. Results for different IDs may arrive out of
order. A timeout does not imply the command was lost: never automatically retry
a relative navigation command.
