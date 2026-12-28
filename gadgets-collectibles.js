const root = document.documentElement;
const motionButton = document.querySelector(".motion");
const scene = document.querySelector(".scene");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function setPaused(paused) {
  root.classList.toggle("paused", paused);
  root.classList.toggle("playing", !paused);
  motionButton.title = paused ? "Play animations" : "Pause animations";
  motionButton.setAttribute("aria-label", motionButton.title);
  scene.disabled = paused;
}

setPaused(reducedMotion.matches);
motionButton.hidden = false;
motionButton.addEventListener("click", () => {
  root.classList.add("motion-used");
  setPaused(!root.classList.contains("paused"));
});
reducedMotion.addEventListener("change", event => setPaused(event.matches));

scene.addEventListener("click", () => scene.classList.add("waving"));
scene.addEventListener("animationend", event => {
  if (event.animationName === "greeting") scene.classList.remove("waving");
});
