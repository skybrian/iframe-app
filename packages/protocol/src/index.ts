import * as v from "valibot";

const RequestIdSchema = v.pipe(v.string(), v.minLength(1), v.maxLength(128));
const InfoSchema = v.object({
  title: v.pipe(
    v.string(),
    v.minLength(1),
    v.check((title) => title.trim().length > 0),
  ),
  description: v.optional(v.string()),
  capabilities: v.pipe(
    v.array(v.pipe(v.string(), v.minLength(1))),
    v.check(
      (capabilities) => new Set(capabilities).size === capabilities.length,
    ),
    v.check(
      (caps) => !caps.includes("commandDone") || caps.includes("navigation"),
    ),
  ),
});
const MarksSchema = v.pipe(
  v.record(
    v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
    v.pipe(v.number(), v.minValue(0), v.finite()),
  ),
  v.check((marks) => Object.keys(marks).length <= 20),
);
const base = { version: v.literal(1) };
const id = { requestId: RequestIdSchema };
const optionalId = { requestId: v.optional(RequestIdSchema) };

export const HostMessageSchema = v.variant("type", [
  v.object({ ...base, type: v.literal("iframe-app:getInfo"), ...id }),
  v.object({ ...base, type: v.literal("iframe-app:next"), ...optionalId }),
  v.object({ ...base, type: v.literal("iframe-app:previous"), ...optionalId }),
  v.object({ ...base, type: v.literal("iframe-app:pause") }),
  v.object({ ...base, type: v.literal("iframe-app:resume") }),
]);

export const AppMessageSchema = v.variant("type", [
  v.object({
    ...base,
    type: v.literal("iframe-app:info"),
    ...id,
    info: InfoSchema,
  }),
  v.pipe(
    v.object({
      ...base,
      type: v.literal("iframe-app:commandDone"),
      ...id,
      status: v.picklist(["ok", "superseded", "error"]),
      stage: v.picklist(["preview", "final"]),
      doneMs: v.pipe(v.number(), v.minValue(0), v.finite()),
      marks: v.optional(MarksSchema),
    }),
    v.check(
      (message) => message.stage !== "preview" || message.status === "ok",
    ),
  ),
]);

export type HostMessage = v.InferOutput<typeof HostMessageSchema>;
export type AppMessage = v.InferOutput<typeof AppMessageSchema>;
