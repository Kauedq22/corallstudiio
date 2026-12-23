const hero = document.querySelector(".hero");
let touchStartY = null;

hero.addEventListener(
  "touchstart",
  (event) => {
    if (event.touches.length === 1) {
      touchStartY = event.touches[0].clientY;
    }
  },
  { passive: true },
);

hero.addEventListener(
  "touchmove",
  (event) => {
    if (event.touches.length !== 1) {
      touchStartY = null;
    }
  },
  { passive: true },
);

hero.addEventListener(
  "touchend",
  (event) => {
    if (touchStartY === null || event.changedTouches.length !== 1) return;

    const touchDistance = touchStartY - event.changedTouches[0].clientY;
    touchStartY = null;

    if (touchDistance > 60 && window.matchMedia("(pointer: coarse)").matches) {
      window.location.href = "/about.html";
    }
  },
  { passive: true },
);

hero.addEventListener("touchcancel", () => {
  touchStartY = null;
});
