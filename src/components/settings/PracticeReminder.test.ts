import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { PracticeReminder } from "./PracticeReminder";

vi.mock("@/lib/account", () => ({ useAccount: () => ({ status: "signedIn" }) }));
// Exercise the browser snapshot without requesting permission or subscribing a device.
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useSyncExternalStore: (_subscribe: unknown, readBrowser: () => unknown) => readBrowser(),
}));

afterEach(() => vi.unstubAllGlobals());

function render(userAgent: string, { standalone = false, displayStandalone = false, preview = false } = {}) {
  vi.stubGlobal("navigator", { userAgent, standalone, serviceWorker: {} });
  vi.stubGlobal("window", {
    location: new URL("https://example.com/settings"),
    isSecureContext: true, Notification: {}, PushManager: {},
    matchMedia: () => ({ matches: displayStandalone }),
  });
  return renderToStaticMarkup(createElement(PracticeReminder, { publicKey: "test", preview }));
}

it.each(["iPhone CriOS/140", "iPhone Version/26 Safari/605"])("shows both sets of steps in %s", (agent) => {
  const html = render(agent);
  expect(html).toMatch(/<details[^>]* open/);
  for (const label of ["Chrome", "Safari", "Add to Home Screen", "Open as Web App", "Google", "Send test in 10 seconds"]) {
    expect(html).toContain(label);
  }
  expect(html).toContain("Add to calendar");
  expect(html).not.toMatch(/<button[^>]*>Send test in 10 seconds/);
});

it("keeps push controls available from the Home Screen and on Android", () => {
  for (const html of [render("iPhone", { standalone: true }), render("iPad", { displayStandalone: true }), render("Android Chrome")]) {
    expect(html).not.toMatch(/<details[^>]* open/);
    expect(html).toContain('type="time"');
    expect(html).toMatch(/<button[^>]*>Send test in 10 seconds/);
  }
});

it("directs Instagram visitors to a browser and skips sign-in in private previews", () => {
  const instagram = render("iPhone Instagram");
  expect(render("Android musical_ly TikTok")).toContain("open Bia in Chrome or Safari");
  expect(render("iPhone FBAN/FBIOS")).not.toContain('type="time"');
  expect(instagram).toContain("open Bia in Chrome or Safari");
  expect(instagram).not.toContain('type="time"');
  expect(render("iPhone", { preview: true })).not.toContain("Google");
});
