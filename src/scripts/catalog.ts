export {};

const catalogRoot = document.querySelector("#catalog");
const filtersRoot = document.querySelector("#filters");
const yearsRoot = document.querySelector("#years");
const emptyFilter = document.querySelector("#filter-empty");
const player = document.querySelector("#player");
const playerLabel = document.querySelector("#player-label");
const audio = document.querySelector("#audio");

if (
  catalogRoot instanceof HTMLElement &&
  filtersRoot instanceof HTMLElement &&
  yearsRoot instanceof HTMLElement &&
  player instanceof HTMLElement &&
  playerLabel instanceof HTMLElement &&
  audio instanceof HTMLAudioElement
) {
  initCatalog(
    catalogRoot,
    filtersRoot,
    yearsRoot,
    emptyFilter,
    player,
    playerLabel,
    audio,
  );
}

function initCatalog(
  catalogRoot: HTMLElement,
  filtersRoot: HTMLElement,
  yearsRoot: HTMLElement,
  emptyFilter: Element | null,
  player: HTMLElement,
  playerLabel: HTMLElement,
  audio: HTMLAudioElement,
) {
  let activeTag = "all";
  let activeButton: HTMLButtonElement | null = null;

  audio.addEventListener("play", () => {
    setPlayButton(activeButton, true);
    pushTrackPlay(audio);
  });
  audio.addEventListener("pause", () => setPlayButton(activeButton, false));
  audio.addEventListener("ended", () => {
    setPlayButton(activeButton, false);
    activeButton = null;
  });

  let yearFrame = 0;
  window.addEventListener(
    "scroll",
    () => {
      if (yearFrame) return;
      yearFrame = requestAnimationFrame(() => {
        yearFrame = 0;
        syncYearTimeline();
      });
    },
    { passive: true },
  );

  new ResizeObserver(() => {
    syncStickyOffset();
    syncYearTimeline();
  }).observe(filtersRoot);

  for (const image of catalogRoot.querySelectorAll<HTMLImageElement>(
    ".song-art img",
  )) {
    image.addEventListener("error", () => {
      image.remove();
    });
  }

  for (const button of filtersRoot.querySelectorAll("button[data-tag]")) {
    button.addEventListener("click", () => {
      activeTag = button.getAttribute("data-tag") || "all";
      applyFilter();
    });
  }

  for (const button of catalogRoot.querySelectorAll<HTMLButtonElement>(
    "button[data-source]",
  )) {
    button.addEventListener("click", () => togglePlayback(button));
  }

  yearsRoot.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || !target.dataset.year) return;
    scrollToYear(Number(target.dataset.year));
  });

  applyFilter();

  function applyFilter() {
    for (const button of filtersRoot.querySelectorAll("button[data-tag]")) {
      button.setAttribute(
        "aria-pressed",
        String(button.getAttribute("data-tag") === activeTag),
      );
    }

    let visibleSongs = 0;
    const visibleAlbums: HTMLElement[] = [];

    for (const album of catalogRoot.querySelectorAll<HTMLElement>(".album")) {
      let albumVisible = false;
      for (const song of album.querySelectorAll<HTMLElement>(".song")) {
        const matches = songMatches(song);
        song.hidden = !matches;
        if (matches) {
          albumVisible = true;
          visibleSongs += 1;
        }
      }
      album.hidden = !albumVisible;
      if (albumVisible) visibleAlbums.push(album);
    }

    if (emptyFilter instanceof HTMLElement) {
      emptyFilter.hidden = visibleSongs > 0;
    }

    renderYears(visibleAlbums);
    syncPlayButton();
    syncStickyOffset();
    syncYearTimeline();
  }

  function songMatches(song: HTMLElement) {
    if (activeTag === "all") return true;
    try {
      const tags = JSON.parse(song.dataset.tags || "[]");
      return Array.isArray(tags) && tags.includes(activeTag);
    } catch {
      return false;
    }
  }

  function renderYears(albums: HTMLElement[]) {
    const years: string[] = [];
    for (const album of albums) {
      const year = album.dataset.year;
      if (!year) continue;
      if (years.at(-1) !== year) years.push(year);
    }

    if (!years.length) {
      yearsRoot.hidden = true;
      yearsRoot.replaceChildren();
      return;
    }

    const list = document.createElement("ol");
    for (const year of years) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.year = year;
      button.textContent = year;
      item.append(button);
      list.append(item);
    }
    yearsRoot.replaceChildren(list);
    yearsRoot.hidden = false;
  }

  function scrollToYear(year: number) {
    const target = firstAlbumOfYear(year);
    if (!target) return;
    markYear(String(year));
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    target.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    });
  }

  function firstAlbumOfYear(year: number) {
    const key = String(year);
    return [...catalogRoot.querySelectorAll<HTMLElement>(".album")].find(
      (section) => !section.hidden && section.dataset.year === key,
    );
  }

  function syncStickyOffset() {
    document.documentElement.style.setProperty(
      "--filters-height",
      `${filtersRoot.offsetHeight}px`,
    );
  }

  function stickyOffset() {
    const height = Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue(
        "--filters-height",
      ),
    );
    return Number.isFinite(height) ? height : 0;
  }

  function syncYearTimeline() {
    if (yearsRoot.hidden) return;
    const sections = [
      ...catalogRoot.querySelectorAll<HTMLElement>(".album[data-year]"),
    ].filter((section) => !section.hidden);
    if (!sections.length) return;
    const line = stickyOffset() + 1;
    let current = sections[0];
    for (const section of sections) {
      const head = section.querySelector(".album-head");
      const top = (head || section).getBoundingClientRect().top;
      if (top <= line) current = section;
    }
    markYear(current.dataset.year || "");
  }

  function markYear(year: string) {
    for (const button of yearsRoot.querySelectorAll("button")) {
      if (button.dataset.year === year)
        button.setAttribute("aria-current", "location");
      else button.removeAttribute("aria-current");
    }
  }

  function setPlayButton(button: HTMLButtonElement | null, playing: boolean) {
    if (!button) return;
    const title = button.dataset.title || "song";
    button.textContent = playing ? "Pause" : "Play";
    button.setAttribute("aria-label", `${playing ? "Pause" : "Play"} ${title}`);
  }

  function togglePlayback(button: HTMLButtonElement) {
    const source = button.dataset.source;
    const title = button.dataset.title || "song";
    const album = button.dataset.album || "";
    if (!source) return;

    if (activeButton === button && !audio.paused) {
      audio.pause();
      return;
    }

    if (activeButton && activeButton !== button)
      setPlayButton(activeButton, false);
    activeButton = button;

    if (audio.dataset.source !== source) {
      audio.dataset.source = source;
      audio.src = source;
    }

    audio.dataset.title = title;
    audio.dataset.album = album;
    audio.dataset.year =
      button.closest(".album")?.getAttribute("data-year") || "";

    player.hidden = false;
    playerLabel.textContent = `${album} — ${title}`;
    audio.play().catch(() => {});
  }

  function syncPlayButton() {
    activeButton = null;
    if (!audio.dataset.source) return;
    const match = [
      ...catalogRoot.querySelectorAll<HTMLButtonElement>("button[data-source]"),
    ].find((button) => button.dataset.source === audio.dataset.source);
    if (!match || audio.paused) return;
    activeButton = match;
    setPlayButton(match, true);
  }
}

function pushTrackPlay(audio: HTMLAudioElement) {
  const source = audio.dataset.source || audio.currentSrc;
  if (!source) return;

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: "track_play",
    track_title: audio.dataset.title || "",
    album_title: audio.dataset.album || "",
    album_year: audio.dataset.year || "",
    track_url: source,
  });
}
