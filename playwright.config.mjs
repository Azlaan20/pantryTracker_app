export default {
  testMatch: "**/browser.spec.mjs",
  use: { launchOptions: { channel: "chromium" } },
  webServer: process.env.PANTRY_URL
    ? undefined
    : { command: "npm run start -- -p 3100", url: "http://127.0.0.1:3100" },
};
