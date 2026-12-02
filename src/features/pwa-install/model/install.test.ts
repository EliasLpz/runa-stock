import { describe, expect, it } from "vitest";
import { parseDismissal, shouldOffer, SNOOZE_MS } from "./dismissal";
import { installPlatform, isIosDevice } from "./platform";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP_MODE =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const IPHONE_INSTAGRAM = `${IPHONE_SAFARI} Instagram 350.0.0.0`;

const base = { maxTouchPoints: 0, standalone: false, hasPromptEvent: false };

describe("installPlatform", () => {
  it("con beforeinstallprompt ofrece el botón", () => {
    expect(installPlatform({ ...base, userAgent: ANDROID_CHROME, hasPromptEvent: true })).toBe(
      "prompt",
    );
  });

  it("en Android sin el evento (Firefox, ya instalada) no ofrece nada", () => {
    expect(installPlatform({ ...base, userAgent: ANDROID_CHROME })).toBe("none");
  });

  it("en iPhone da los pasos de Compartir → Agregar a inicio", () => {
    expect(installPlatform({ ...base, userAgent: IPHONE_SAFARI, maxTouchPoints: 5 })).toBe("ios");
  });

  it("reconoce el iPad que se presenta como Mac, pero no una Mac de verdad", () => {
    expect(isIosDevice(IPAD_DESKTOP_MODE, 5)).toBe(true);
    expect(isIosDevice(IPAD_DESKTOP_MODE, 0)).toBe(false);
  });

  it("ya instalada o dentro de Instagram no ofrece nada", () => {
    expect(installPlatform({ ...base, userAgent: IPHONE_SAFARI, standalone: true })).toBe("none");
    expect(
      installPlatform({
        ...base,
        userAgent: ANDROID_CHROME,
        standalone: true,
        hasPromptEvent: true,
      }),
    ).toBe("none");
    expect(installPlatform({ ...base, userAgent: IPHONE_INSTAGRAM, maxTouchPoints: 5 })).toBe(
      "none",
    );
  });
});

describe("dismissal", () => {
  const now = 1_800_000_000_000;

  it("sin registro se ofrece", () => {
    expect(shouldOffer(parseDismissal(null), now)).toBe(true);
  });

  it("'Ahora no' lo esconde dos semanas", () => {
    expect(shouldOffer(parseDismissal(String(now - 1000)), now)).toBe(false);
    expect(shouldOffer(parseDismissal(String(now - SNOOZE_MS)), now)).toBe(true);
  });

  it("instalada o 'Ya la tengo' no vuelve", () => {
    expect(shouldOffer(parseDismissal("installed"), now + SNOOZE_MS * 10)).toBe(false);
  });

  it("un valor raro cuenta como sin registro", () => {
    expect(parseDismissal("basura")).toBeNull();
  });
});
