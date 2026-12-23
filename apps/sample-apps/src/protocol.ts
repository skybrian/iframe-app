import { safeParse } from "valibot";
import {
  HostMessageSchema,
  type AppMessage,
  type HostMessage,
} from "../../../packages/protocol/src/index";

type Command = Exclude<HostMessage, { type: "iframe-app:getInfo" }>;
type Info = Extract<AppMessage, { type: "iframe-app:info" }>["info"];

// Keep the reply destination bound to the validated request, even for delayed replies.
export function installProtocol(
  info: () => Info,
  onCommand: (message: Command, origin: string) => void,
) {
  window.addEventListener("message", (event: MessageEvent) => {
    if (window.parent === window || event.source !== window.parent) return;
    if (
      event.origin === "null" ||
      (event.origin !== location.origin && event.origin !== TRUSTED_HOST_ORIGIN)
    )
      return;
    const parsed = safeParse(HostMessageSchema, event.data);
    if (!parsed.success) return;
    const message = parsed.output;
    if (message.type === "iframe-app:getInfo") {
      const reply: AppMessage = {
        version: 1,
        type: "iframe-app:info",
        requestId: message.requestId,
        info: info(),
      };
      window.parent.postMessage(reply, event.origin);
    } else onCommand(message, event.origin);
  });
}
export function sendCommandDone(
  origin: string,
  requestId: string,
  startedAt: number,
) {
  const reply: AppMessage = {
    version: 1,
    type: "iframe-app:commandDone",
    requestId,
    status: "ok",
    stage: "final",
    doneMs: performance.now() - startedAt,
  };
  window.parent.postMessage(reply, origin);
}
export function query(name: string, fallback = "") {
  return new URLSearchParams(location.search).get(name) ?? fallback;
}
