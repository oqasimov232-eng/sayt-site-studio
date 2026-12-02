const imageSelector = 'img, svg, canvas, picture, [role="img"], .game-figure-frame';

export function protectImageTouch(root: Document) {
  const preventImageMenu = (event: Event) => {
    const target = event.target;
    if (target instanceof Element && target.closest(imageSelector)) {
      event.preventDefault();
    }
  };
  root.addEventListener("contextmenu", preventImageMenu, true);
  root.addEventListener("dragstart", preventImageMenu, true);
  return () => {
    root.removeEventListener("contextmenu", preventImageMenu, true);
    root.removeEventListener("dragstart", preventImageMenu, true);
  };
}