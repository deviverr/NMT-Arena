import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { ArenaHUD } from "./hud";

function mountHud() {
  let root: ShadowRoot | null = null;
  const original = Element.prototype.attachShadow;
  const spy = vi.spyOn(Element.prototype, "attachShadow").mockImplementation(function (this: Element, init: ShadowRootInit) {
    root = original.call(this, init);
    return root;
  });
  const onLogin = vi.fn();
  const hud = new ArenaHUD(onLogin);
  hud.mount();
  spy.mockRestore();
  return { hud, root: root as unknown as ShadowRoot, onLogin };
}

const text = (root: ShadowRoot, sel: string) => root.querySelector(sel)?.textContent;

describe("ArenaHUD (beta look + fair-play indicators)", () => {
  beforeEach(() => {
    fakeBrowser.reset();
    document.body.innerHTML = "";
    sessionStorage.clear();
  });

  it("mounts a closed shadow host with the beta branding", () => {
    const { root } = mountHud();
    const host = document.querySelector("nmt-arena-hud")!;
    expect(host).toBeTruthy();
    expect(host.shadowRoot).toBeNull(); // closed: the page cannot reach inside
    expect(text(root, ".brandText")).toBe("НМТ Арена");
    expect(text(root, ".beta")).toBe("Бета");
    expect(text(root, ".status")).toBe("Очікування тесту...");
    expect(root.querySelector<HTMLImageElement>(".brand img")!.src).toMatch(/^data:image\/png;base64,/);
  });

  it("shows profile numbers incl. гривеньки and a result toast with coins", () => {
    const { hud, root } = mountHud();
    hud.setProfile({ xp: 1200, streak: 3, coins: 45 });
    expect(text(root, '[data-key="xp"]')).toBe((1200).toLocaleString("uk-UA"));
    expect(text(root, '[data-key="coins"]')).toBe("45");
    hud.showResult({
      xp_earned: 80,
      new_total_xp: 1280,
      rank: "Учень",
      streak: 4,
      badges_earned: [],
      daily_challenge: { won: false, xp: 0, first: false },
      coins_earned: 8,
      new_coin_balance: 53,
      integrity: { status: "clean", score: 100, message: "Чесна гра", sanction_until: null }
    });
    expect(text(root, ".toast")).toContain("+80 XP · +8 ₴");
    expect(text(root, '[data-key="coins"]')).toBe("53");
    expect(text(root, '[data-key="streak"]')).toBe("4");
    expect(text(root, ".status")).toBe("Тест завершено");
  });

  it("voided sessions say so and flag integrity", () => {
    const { hud, root } = mountHud();
    hud.showResult({
      xp_earned: 0,
      new_total_xp: 10,
      rank: "Учень",
      streak: 0,
      badges_earned: [],
      daily_challenge: { won: false, xp: 0, first: false },
      integrity: { status: "voided", score: 10, message: "Сесію не зараховано", sanction_until: null }
    });
    expect(root.querySelector(".toast")!.className).toContain("voided");
    expect(root.querySelector(".integrity")!.className).toContain("bad");
  });

  it("collapses to the icon and remembers it for the tab", () => {
    const { root } = mountHud();
    root.querySelector<HTMLButtonElement>("button.min")!.click();
    expect(root.querySelector(".wrap")!.classList.contains("collapsed")).toBe(true);
    expect(sessionStorage.getItem("nmt_arena_hud_collapsed")).toBe("1");
    root.querySelector<HTMLButtonElement>(".fab")!.click();
    expect(root.querySelector(".wrap")!.classList.contains("collapsed")).toBe(false);
  });

  it("follows the popup theme setting", async () => {
    await fakeBrowser.storage.local.set({ theme: "dark" });
    const { root } = mountHud();
    await vi.waitFor(() => expect((root.querySelector(".wrap") as HTMLElement).dataset.theme).toBe("dark"));
    await fakeBrowser.storage.local.set({ theme: "system" });
    await vi.waitFor(() => expect((root.querySelector(".wrap") as HTMLElement).dataset.theme).toBeUndefined());
  });

  it("login prompt calls back and expands the HUD", () => {
    const { hud, root, onLogin } = mountHud();
    root.querySelector<HTMLButtonElement>("button.min")!.click();
    hud.showLogin();
    expect(root.querySelector(".wrap")!.classList.contains("collapsed")).toBe(false);
    root.querySelector<HTMLButtonElement>(".btn")!.click();
    expect(onLogin).toHaveBeenCalled();
  });

  it("offers a retry for an unsent result", () => {
    const { hud, root } = mountHud();
    const onRetry = vi.fn();
    hud.setState("unsent");
    hud.showRetry("Результат збережено", onRetry);
    expect(text(root, ".status")).toBe("Результат ще не надіслано");
    expect(text(root, ".btn")).toBe("Надіслати ще раз");
    root.querySelector<HTMLButtonElement>(".btn")!.click();
    expect(onRetry).toHaveBeenCalled();
  });
});
