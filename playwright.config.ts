import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:8031";
export default defineConfig({
  testDir: "./test/browser",
  testMatch: "**/*.pw.ts",
  use: { baseURL },
  webServer: {
    command: "bun run serve",
    env: { HOST: "127.0.0.1", PORT: "8031", TRUSTED_HOST_ORIGIN: "" },
    url: baseURL,
  },
});
