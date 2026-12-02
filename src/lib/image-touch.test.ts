import { describe, expect, it } from "vitest";
import { protectImageTouch } from "./image-touch";

describe("şəkillərin toxunma qoruması", () => {
  it("şəkil, avatar və ikonun uzun basma menyusunu bağlayır", () => {
    const cleanup = protectImageTouch(document);
    for (const tag of ["img", "svg", "canvas"]) {
      const element = document.createElement(tag);
      document.body.append(element);
      const event = new Event("contextmenu", { bubbles: true, cancelable: true });
      element.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      element.remove();
    }
    cleanup();
  });

  it("şəklin sürüklənməsini dayandırır, adi kliki saxlayır", () => {
    const cleanup = protectImageTouch(document);
    const link = document.createElement("a");
    const image = document.createElement("img");
    link.append(image);
    document.body.append(link);
    const drag = new Event("dragstart", { bubbles: true, cancelable: true });
    const click = new Event("click", { bubbles: true, cancelable: true });
    image.dispatchEvent(drag);
    image.dispatchEvent(click);
    expect(drag.defaultPrevented).toBe(true);
    expect(click.defaultPrevented).toBe(false);
    cleanup();
    link.remove();
  });

  it("mətn və giriş sahəsinin menyusuna toxunmur və təmizlənir", () => {
    const cleanup = protectImageTouch(document);
    for (const tag of ["p", "input", "textarea"]) {
      const element = document.createElement(tag);
      document.body.append(element);
      const event = new Event("contextmenu", { bubbles: true, cancelable: true });
      element.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
      element.remove();
    }
    cleanup();
    const image = document.createElement("img");
    document.body.append(image);
    const event = new Event("contextmenu", { bubbles: true, cancelable: true });
    image.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    image.remove();
  });
});