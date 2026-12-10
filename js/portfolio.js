// Portfolio site: navigation state, reveal on scroll, mechanics ↔ screen markers, lightbox.
(() => {
  "use strict";

  const root = document.documentElement;
  root.classList.add("js");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Language switch keeps the open section. */
  document.querySelectorAll("a[data-lang]").forEach((link) => {
    link.addEventListener("click", (event) => {
      if (!window.location.hash) return;
      event.preventDefault();
      window.location.href = link.getAttribute("href") + window.location.hash;
    });
  });

  /* Navigation: shadow, reading progress, active section. */
  const nav = document.querySelector(".nav");
  const chips = document.querySelector(".chips");
  const progress = document.querySelector(".nav__progress i");
  const sections = Array.from(document.querySelectorAll("main [data-nav]"));
  const links = Array.from(document.querySelectorAll("a[data-nav]"));

  let activeId = null;
  const setActive = (id) => {
    if (id === activeId) return;
    activeId = id;
    links.forEach((link) => link.classList.toggle("is-active", Boolean(id) && link.dataset.nav === id));
    const chip = id && chips ? chips.querySelector(`a[data-nav="${id}"]`) : null;
    if (chip) {
      chips.scrollTo({
        left: chip.offsetLeft - chips.clientWidth / 2 + chip.offsetWidth / 2,
        behavior: reduced ? "auto" : "smooth",
      });
    }
  };

  let ticking = false;
  const update = () => {
    const y = window.scrollY;
    nav.classList.toggle("is-scrolled", y > 12);
    if (chips) chips.classList.toggle("is-scrolled", y > 12);
    const max = root.scrollHeight - window.innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max).toFixed(4) : 0})`;
    if (max > 0 && y >= max - 4) setActive("contact");
    ticking = false;
  };
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  update();

  if ("IntersectionObserver" in window) {
    const inBand = new Set();
    const navObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => (entry.isIntersecting ? inBand.add(entry.target) : inBand.delete(entry.target)));
        const current = sections.filter((section) => inBand.has(section)).pop();
        setActive(current ? current.dataset.nav : "");
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    sections.forEach((section) => navObserver.observe(section));
  }

  /* Content appears as it enters the viewport. */
  const reveals = document.querySelectorAll(".reveal");
  if (!reduced && "IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.05 },
    );
    reveals.forEach((element) => revealObserver.observe(element));
  } else {
    reveals.forEach((element) => element.classList.add("is-in"));
  }

  /* Mechanics list ↔ numbered markers on the screens. */
  const escapeHtml = (value) =>
    String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  document.querySelectorAll("[data-case]").forEach((caseElement) => {
    const items = Array.from(caseElement.querySelectorAll(".mech__item"));
    const side = caseElement.querySelector(".mech__side");
    const flashTimers = new WeakMap();

    items.forEach((item) => {
      const markers = Array.from(caseElement.querySelectorAll(`.hotspot[data-mech="${item.dataset.mech}"]`));
      const on = () => markers.forEach((marker) => marker.classList.add("is-on"));
      const off = () => markers.forEach((marker) => marker.classList.remove("is-on"));
      item.addEventListener("mouseenter", on);
      item.addEventListener("mouseleave", off);
      item.addEventListener("focus", on);
      item.addEventListener("blur", off);
    });

    caseElement.addEventListener("click", (event) => {
      const marker = event.target.closest(".hotspot");
      if (!marker) return;
      const item = items.find((candidate) => candidate.dataset.mech === marker.dataset.mech);
      if (!item) return;

      const shot = marker.closest(".shot");
      const legend = shot ? shot.querySelector("[data-legend]") : null;
      const wasSelected = marker.classList.contains("is-selected");
      caseElement.querySelectorAll(".hotspot.is-selected").forEach((other) => other.classList.remove("is-selected"));
      caseElement.querySelectorAll("[data-legend]").forEach((other) => {
        other.hidden = true;
        other.textContent = "";
      });

      if (wasSelected) return;
      marker.classList.add("is-selected");
      if (legend) {
        const title = item.querySelector("h5");
        const text = item.querySelector("p");
        legend.innerHTML = `<b>${escapeHtml(`${marker.dataset.mech}. ${title ? title.textContent : ""}`)}</b>${
          text ? `<p>${escapeHtml(text.textContent)}</p>` : ""
        }`;
        legend.hidden = false;
      }

      // On wide screens the list stays beside the screens: bring the item into view there.
      if (side && window.matchMedia("(min-width: 961px)").matches && side.scrollHeight > side.clientHeight) {
        const itemBox = item.getBoundingClientRect();
        const sideBox = side.getBoundingClientRect();
        side.scrollTo({ top: side.scrollTop + itemBox.top - sideBox.top - 12, behavior: reduced ? "auto" : "smooth" });
      }
      item.classList.add("is-flash");
      clearTimeout(flashTimers.get(item));
      flashTimers.set(item, setTimeout(() => item.classList.remove("is-flash"), 2600));
    });
  });

  /* Lightbox: every screen of one case can be opened large and flipped through. */
  const dialog = document.getElementById("lightbox");
  if (!dialog || typeof dialog.showModal !== "function") return;

  const image = dialog.querySelector(".lightbox__img");
  const caption = dialog.querySelector(".lightbox__text");
  const counter = dialog.querySelector(".lightbox__count");
  const prevButton = dialog.querySelector('[data-lb="prev"]');
  const nextButton = dialog.querySelector('[data-lb="next"]');

  const galleries = new Map();
  document.querySelectorAll("[data-shot]").forEach((button) => {
    const name = button.dataset.gallery;
    if (!galleries.has(name)) galleries.set(name, []);
    galleries.get(name).push(button);
    button.addEventListener("click", () => open(button));
  });

  let list = [];
  let index = 0;

  const show = (next) => {
    index = (next + list.length) % list.length;
    const button = list[index];
    image.style.opacity = "0";
    image.onload = () => {
      image.style.opacity = "1";
    };
    image.src = button.dataset.src;
    image.alt = button.dataset.alt || "";
    if (image.complete && image.naturalWidth) image.style.opacity = "1";
    caption.textContent = button.dataset.cap || "";
    counter.textContent = list.length > 1 ? `${index + 1} / ${list.length}` : "";
  };

  const open = (button) => {
    list = galleries.get(button.dataset.gallery) || [button];
    const many = list.length > 1;
    prevButton.hidden = !many;
    nextButton.hidden = !many;
    show(list.indexOf(button));
    if (!dialog.open) dialog.showModal();
    root.classList.add("is-locked");
  };

  dialog.addEventListener("close", () => root.classList.remove("is-locked"));
  dialog.addEventListener("click", (event) => {
    const control = event.target.closest("[data-lb]");
    if (control) {
      const action = control.dataset.lb;
      if (action === "close") dialog.close();
      else if (action === "prev") show(index - 1);
      else if (action === "next") show(index + 1);
      return;
    }
    // A swipe that ends on the backdrop must not close the lightbox.
    if (event.target === dialog && !swiped) dialog.close();
    swiped = false;
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") show(index - 1);
    else if (event.key === "ArrowRight") show(index + 1);
  });

  /* Swipe on touch screens. */
  let startX = null;
  let swiped = false;
  dialog.addEventListener("pointerdown", (event) => {
    startX = event.clientX;
  });
  dialog.addEventListener("pointerup", (event) => {
    if (startX === null) return;
    const delta = event.clientX - startX;
    startX = null;
    if (Math.abs(delta) <= 48) return;
    swiped = true;
    setTimeout(() => (swiped = false), 400);
    show(index + (delta < 0 ? 1 : -1));
  });
})();
