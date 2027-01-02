const root = document.documentElement;
const motionButton = document.querySelector(".motion");
const mascot = document.querySelector(".mascot");
mascot.addEventListener("click", () => mascot.classList.add("greeting"));
mascot.addEventListener("animationend", event => {
  if (event.animationName === "bot-greeting") mascot.classList.remove("greeting");
});
const detailDialogs = document.querySelectorAll(".details-dialog");
const imagePreview = document.querySelector(".image-preview");
const imagePreviewPhoto = document.querySelector(".image-preview-photo");
const imagePreviewCaption = document.querySelector(".image-preview-caption");
let activeGallery;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const filters = document.querySelectorAll("[data-filter]");
const products = document.querySelectorAll("[data-category]");
filters.forEach(filter => {
  const category = filter.dataset.filter;
  const matches = product => category === "all" || product.dataset.category === category;
  const count = document.createElement("span");
  count.textContent = Array.from(products).filter(matches).length;
  filter.append(count);
  filter.addEventListener("click", () => {
    filters.forEach(button => button.setAttribute("aria-pressed", button === filter));
    products.forEach(product => { product.hidden = !matches(product); });
  });
});

document.querySelectorAll(".details-trigger").forEach(trigger => {
  trigger.addEventListener("click", () => document.getElementById(trigger.getAttribute("aria-controls")).showModal());
});
detailDialogs.forEach(dialog => {
  dialog.querySelector(".details-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
});
const stormDialog = document.getElementById("storm-video");
const stormVideo = stormDialog.querySelector("video");
document.querySelector(".watch-asmr").addEventListener("click", () => {
  stormDialog.showModal();
  // Native controls remain available when the browser requires a second tap.
  stormVideo.play().catch(() => {});
});
stormDialog.addEventListener("close", () => {
  stormVideo.pause();
  stormVideo.currentTime = 0;
});

function addNavigation(dialog, surface, move) {
  const controls = document.getElementById("photo-controls").content.firstElementChild.cloneNode(true);
  surface.after(controls);
  controls.firstElementChild.onclick = () => move(-1);
  controls.lastElementChild.onclick = () => move(1);
  dialog.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    move(event.key === "ArrowLeft" ? -1 : 1);
  });

  let start;
  surface.addEventListener("touchstart", event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive:true});
  surface.addEventListener("touchend", event => {
    if (!start) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > Math.max(35, Math.abs(end.clientY - start.clientY))) {
      if (event.cancelable) event.preventDefault();
      move(dx < 0 ? 1 : -1);
    }
    start = null;
  }, {passive:false});
  return controls.querySelector("span");
}

// Frame the product area of each 738 × 1600 reference independently of the screen size.
function framePhoto(photo, fullscreen = false) {
  const frame = document.createElement("span");
  frame.className = "product-frame";
  if (photo.dataset.studio === "doom") {
    frame.classList.add("doom-frame");
    if (photo.dataset.detail) frame.dataset.detail = photo.dataset.detail;
    else frame.style.setProperty("--backdrop", 'url("' + photo.src + '")');
  }
  const crop = document.createElement("span");
  const image = photo.cloneNode();
  image.removeAttribute("class");
  if (photo.dataset.frame) {
    const [x, y, w, h] = photo.dataset.frame.split(" ").map(Number);
    const side = Math.max(w, h);
    if (fullscreen) {
      frame.style.setProperty("--photo-ratio", w / h);
    } else {
      crop.style.width = (100 * w / side) + "%";
      crop.style.height = (100 * h / side) + "%";
    }
    Object.assign(image.style, {
      width: (73800 / w) + "%", height: (160000 / h) + "%",
      left: (-100 * x / w) + "%", top: (-100 * y / h) + "%"
    });
  }
  crop.append(image);
  // Extend only the framed product view behind non-square photos.
  if (photo.dataset.frame && crop.style.width !== crop.style.height) {
    const backdrop = crop.cloneNode(true);
    backdrop.className = "frame-backdrop";
    backdrop.setAttribute("aria-hidden", "true");
    frame.classList.add("framed-photo");
    frame.append(backdrop);
  }
  frame.append(crop);
  if (photo.classList.contains("details-photo-closeup")) frame.classList.add("closeup");
  return frame;
}

const previewCount = addNavigation(imagePreview, imagePreviewPhoto, step => activeGallery.move(step));
document.querySelectorAll(".details-gallery,.doom-gallery").forEach(gallery => {
  const photos = Array.from(gallery.querySelectorAll("img"));
  if (gallery.matches(".doom-gallery")) photos.forEach(photo => photo.dataset.studio = "doom");
  const zoom = document.createElement("button");
  zoom.type = "button";
  zoom.className = "gallery-zoom";
  gallery.before(zoom);
  gallery.className = "photo-strip";
  let index = 0;
  const move = step => select(index + step);
  const count = addNavigation(gallery.closest("dialog"), zoom, move);
  const thumbs = photos.map((photo, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", "Show " + photo.alt);
    button.onclick = () => select(i);
    photo.replaceWith(button);
    button.append(framePhoto(photo));
    return button;
  });

  function select(next) {
    index = (next + photos.length) % photos.length;
    const photo = photos[index];
    thumbs.forEach((button, i) => button.setAttribute("aria-pressed", i === index));
    const thumb = thumbs[index];
    gallery.scrollLeft = thumb.offsetLeft - (gallery.clientWidth - thumb.offsetWidth) / 2;
    count.textContent = (index + 1) + " / " + photos.length;
    zoom.setAttribute("aria-label", "Enlarge " + photo.alt);
    zoom.replaceChildren(framePhoto(photo));
    if (imagePreview.open) {
      imagePreviewPhoto.replaceChildren(framePhoto(photo, true));
      previewCount.textContent = count.textContent;
      imagePreviewCaption.textContent = photo.alt;
    }
  }

  zoom.onclick = () => {
    activeGallery = {move, zoom};
    imagePreview.showModal();
    select(index);
  };
  select(0);
});
imagePreview.querySelector(".image-preview-close").onclick = () => imagePreview.close();
imagePreview.addEventListener("click", event => {
  if (event.target === imagePreview) imagePreview.close();
});
imagePreview.addEventListener("close", () => activeGallery.zoom.focus());

function setPaused(paused) {
  mascot.disabled = paused;
  // Leave the product and order link visible even if paused mid-entrance.
  if (paused) root.classList.add("entered");
  root.classList.toggle("paused", paused);
  root.classList.toggle("playing", !paused);
  motionButton.title = paused ? "Play animations" : "Pause animations";
  motionButton.setAttribute("aria-label", motionButton.title);
}

setPaused(reducedMotion.matches);
if (!mascot.disabled) mascot.classList.add("greeting");
motionButton.hidden = false;
motionButton.addEventListener("click", () => {
  setPaused(!root.classList.contains("paused"));
});
reducedMotion.addEventListener("change", event => setPaused(event.matches));
