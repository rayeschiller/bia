import { afterEach, expect, it, vi } from "vitest";
import { speak } from "./audio";

afterEach(() => vi.unstubAllGlobals());

it("does not read a superseded clip aloud when its play promise rejects", async () => {
  const synth = { cancel: vi.fn(), getVoices: vi.fn(() => [{ lang: "fa-IR" }]), speak: vi.fn() };
  vi.stubGlobal("window", { speechSynthesis: synth });
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
  vi.stubGlobal("Audio", class {
    pause() {}
    play() { return Promise.reject(new Error("interrupted")); }
  });
  speak("سلام");
  speak("خداحافظ");
  await Promise.resolve();
  expect(synth.speak).toHaveBeenCalledTimes(1);
  expect(synth.speak).toHaveBeenCalledWith(expect.objectContaining({ text: "خداحافظ" }));
});
