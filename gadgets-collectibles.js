const root = document.documentElement;
const motionButton = document.querySelector(".motion");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function setPaused(paused) {
  // Leave the product and order link visible even if paused mid-entrance.
  if (paused) root.classList.add("entered");
  root.classList.toggle("paused", paused);
  root.classList.toggle("playing", !paused);
  motionButton.title = paused ? "Play animations" : "Pause animations";
  motionButton.setAttribute("aria-label", motionButton.title);
}

setPaused(reducedMotion.matches);
motionButton.hidden = false;
motionButton.addEventListener("click", () => {
  setPaused(!root.classList.contains("paused"));
});
reducedMotion.addEventListener("change", event => setPaused(event.matches));
