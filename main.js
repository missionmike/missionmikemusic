const catalogRoot = document.querySelector("#catalog");
const filtersRoot = document.querySelector("#filters");
const yearsRoot = document.querySelector("#years");
const artistName = document.querySelector("#artist-name");
const statsRoot = document.querySelector("#catalog-stats");
const player = document.querySelector("#player");
const playerLabel = document.querySelector("#player-label");
const audio = document.querySelector("#audio");

let catalog = null;
let activeTag = "all";
let activeButton = null;
let usedSlugs = new Set();

audio.addEventListener("play", () => setPlayButton(activeButton, true));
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

init();

async function init() {
  try {
    const response = await fetch("catalog.json");
    if (!response.ok) throw new Error("Catalog request failed");
    catalog = await response.json();
    if (!catalog || !Array.isArray(catalog.albums))
      throw new Error("Invalid catalog");
    if (typeof catalog.artist === "string" && catalog.artist.trim()) {
      artistName.textContent = catalog.artist.trim();
      document.title = `${catalog.artist.trim()} — Music`;
    }
    render();
  } catch {
    catalogRoot.replaceChildren(
      statusMessage("The catalog could not be loaded."),
    );
  }
}

function render() {
  usedSlugs = new Set();
  const albums = catalog.albums
    .map((album, index) => ({ album, index }))
    .filter(
      ({ album }) =>
        album && typeof album.title === "string" && Array.isArray(album.songs),
    )
    .sort(
      (a, b) => (b.album.year || 0) - (a.album.year || 0) || a.index - b.index,
    )
    .map(({ album }) => album);

  renderStats(albums);

  const tags = uniqueTags(albums);
  filtersRoot.replaceChildren(
    tags.length ? tagFilter(tags) : document.createDocumentFragment(),
  );
  syncStickyOffset();

  const visible = albums
    .map((album) => ({
      album,
      songs: numberedSongs(album.songs).filter(({ song }) => songMatches(song)),
    }))
    .filter(({ songs }) => songs.length);

  if (!albums.length) {
    catalogRoot.replaceChildren(statusMessage("No releases yet."));
    renderYears([]);
    return;
  }

  if (!visible.length) {
    catalogRoot.replaceChildren(statusMessage("No songs with that tag."));
    renderYears([]);
    return;
  }

  const list = document.createElement("div");
  for (const entry of visible)
    list.append(albumSection(entry.album, entry.songs));
  catalogRoot.replaceChildren(list);
  renderYears(visible.map(({ album }) => album));
  syncPlayButton();
  syncYearTimeline();
}

function renderStats(albums) {
  const collections = albums.length;
  const tracks = albums.reduce((total, album) => total + album.songs.length, 0);
  statsRoot.replaceChildren(
    statCount(collections),
    document.createTextNode(` ${plural(collections, "collection")} · `),
    statCount(tracks),
    document.createTextNode(` ${plural(tracks, "track")}`),
  );
  statsRoot.hidden = false;
}

function statCount(count) {
  const countNode = document.createElement("span");
  countNode.className = "stat-count";
  countNode.textContent = String(count);
  return countNode;
}

function plural(count, word) {
  return count === 1 ? word : `${word}s`;
}

function uniqueTags(albums) {
  const tags = new Set();
  for (const album of albums) {
    for (const song of album.songs) {
      if (!Array.isArray(song.tags)) continue;
      for (const tag of song.tags) {
        if (typeof tag === "string" && tag.trim()) tags.add(tag.trim());
      }
    }
  }
  return [...tags].sort((a, b) => a.localeCompare(b));
}

function tagFilter(tags) {
  const bar = document.createElement("div");
  bar.className = "filters";
  bar.append(filterButton("All", "all"));
  for (const tag of tags) bar.append(filterButton(tag, tag));
  return bar;
}

function filterButton(label, tag) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.setAttribute("aria-pressed", String(activeTag === tag));
  button.addEventListener("click", () => {
    activeTag = tag;
    render();
  });
  return button;
}

function numberedSongs(songs) {
  return songs.map((song, index) => ({ song, number: index + 1 }));
}

function songMatches(song) {
  if (activeTag === "all") return true;
  return (
    Array.isArray(song.tags) &&
    song.tags.some((tag) => typeof tag === "string" && tag.trim() === activeTag)
  );
}

function renderYears(albums) {
  const years = [];
  for (const album of albums) {
    if (typeof album.year !== "number") continue;
    if (years.at(-1) !== album.year) years.push(album.year);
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
    button.dataset.year = String(year);
    button.textContent = String(year);
    button.addEventListener("click", () => scrollToYear(year));
    item.append(button);
    list.append(item);
  }
  yearsRoot.replaceChildren(list);
  yearsRoot.hidden = false;
}

function scrollToYear(year) {
  const target = firstAlbumOfYear(year);
  if (!target) return;
  markYear(year);
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  target.scrollIntoView({
    behavior: reduceMotion ? "auto" : "smooth",
    block: "start",
  });
}

function firstAlbumOfYear(year) {
  const key = String(year);
  return [...catalogRoot.querySelectorAll(".album")].find(
    (section) => section.dataset.year === key,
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
  const sections = [...catalogRoot.querySelectorAll(".album[data-year]")];
  if (!sections.length) return;
  const line = stickyOffset() + 1;
  let current = sections[0];
  for (const section of sections) {
    const head = section.querySelector(".album-head");
    const top = (head || section).getBoundingClientRect().top;
    if (top <= line) current = section;
  }
  markYear(current.dataset.year);
}

function markYear(year) {
  const key = String(year);
  for (const button of yearsRoot.querySelectorAll("button")) {
    if (button.dataset.year === key)
      button.setAttribute("aria-current", "location");
    else button.removeAttribute("aria-current");
  }
}

function albumSection(album, songs) {
  const section = document.createElement("section");
  section.className = "album";
  section.id = albumSlug(album);
  if (typeof album.year === "number") section.dataset.year = String(album.year);

  const head = document.createElement("div");
  head.className = "album-head";

  const year = document.createElement("p");
  year.className = "album-year";
  year.textContent = album.year ? String(album.year) : "";

  const title = document.createElement("h2");
  title.textContent = album.title;

  head.append(year, title);
  const youtube = albumYoutubeLink(album);
  if (youtube) head.append(youtube);

  const platforms = platformLinks(album);
  if (platforms) head.append(platforms);
  section.append(head);

  for (const entry of songs)
    section.append(songRow(album, entry.song, entry.number));
  return section;
}

function albumYoutubeLink(album) {
  if (typeof album.youtube !== "string" || !album.youtube.trim()) return null;
  const link = serviceLink(
    album.youtube.trim(),
    album.title,
    "YouTube",
    youtubeIcon,
  );
  link.className = "album-youtube";
  return link;
}

function platformLinks(album) {
  const links = [
    ["Apple Music", album.appleMusic],
    ["Spotify", album.spotify],
  ].filter(([, href]) => typeof href === "string" && href.trim());

  if (!links.length) return null;

  const nav = document.createElement("nav");
  nav.className = "platforms";
  nav.setAttribute("aria-label", `${album.title} streaming links`);
  for (const [label, href] of links) {
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.target = "_blank";
    anchor.rel = "noreferrer";
    anchor.textContent = label;
    nav.append(anchor);
  }
  return nav;
}

function songRow(album, song, number) {
  const row = document.createElement("article");
  row.className = "song";

  const index = document.createElement("span");
  index.className = "track-num";
  index.textContent = String(number).padStart(2, "0");

  const body = document.createElement("div");
  const title = document.createElement("h3");
  title.className = "song-title";
  title.textContent = song.title || "Untitled";
  body.append(title);

  const tags = Array.isArray(song.tags)
    ? song.tags.filter((tag) => typeof tag === "string" && tag.trim())
    : [];
  if (tags.length) {
    const list = document.createElement("ul");
    list.className = "tags";
    for (const tag of tags) {
      const item = document.createElement("li");
      item.textContent = tag.trim();
      list.append(item);
    }
    body.append(list);
  }

  const actions = document.createElement("div");
  actions.className = "song-actions";
  const services = serviceLinks(song);
  if (services) actions.append(services);
  if (typeof song.mp3 === "string" && song.mp3.trim()) {
    actions.append(playButton(album, song));
    actions.append(fileLink(song.mp3, "MP3"));
  }
  if (typeof song.wav === "string" && song.wav.trim()) {
    actions.append(fileLink(song.wav, "WAV"));
  }

  row.append(songArt(song), index, body, actions);
  return row;
}

function songArt(song) {
  const id = youtubeVideoId(song.youtube);
  if (!id) {
    const placeholder = document.createElement("span");
    placeholder.className = "song-art";
    placeholder.setAttribute("aria-hidden", "true");
    return placeholder;
  }

  const title = song.title || "Untitled";
  const link = document.createElement("a");
  link.className = "song-art";
  link.href = song.youtube.trim();
  link.target = "_blank";
  link.rel = "noreferrer";
  link.setAttribute("aria-label", `${title} thumbnail on YouTube`);

  const image = document.createElement("img");
  image.src = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  image.alt = "";
  image.width = 320;
  image.height = 180;
  image.loading = "lazy";
  image.decoding = "async";
  image.addEventListener("error", () => {
    image.remove();
  });
  link.append(image);
  return link;
}

function youtubeVideoId(url) {
  if (typeof url !== "string" || !url.trim()) return null;
  let parsed;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./, "");
  let id = "";
  if (host === "youtu.be") {
    id = parsed.pathname.split("/").filter(Boolean)[0] || "";
  } else if (
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "music.youtube.com"
  ) {
    id = parsed.searchParams.get("v") || "";
    if (!id) {
      const parts = parsed.pathname.split("/").filter(Boolean);
      const marker = parts.findIndex((part) =>
        ["embed", "shorts", "live", "v"].includes(part),
      );
      if (marker >= 0) id = parts[marker + 1] || "";
    }
  }

  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

function serviceLinks(song) {
  const available = [
    ["youtube", "YouTube", youtubeIcon],
    ["appleMusic", "Apple Music", appleIcon],
    ["spotify", "Spotify", spotifyIcon],
  ]
    .map(([key, label, icon]) => {
      const href = song[key];
      if (typeof href !== "string" || !href.trim()) return null;
      return serviceLink(href.trim(), song.title || "track", label, icon);
    })
    .filter(Boolean);

  if (!available.length) return null;
  const group = document.createElement("div");
  group.className = "song-services";
  for (const link of available) group.append(link);
  return group;
}

function serviceLink(href, songTitle, label, icon) {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.target = "_blank";
  anchor.rel = "noreferrer";
  anchor.title = label;
  anchor.setAttribute("aria-label", `${songTitle} on ${label}`);
  anchor.append(icon());
  return anchor;
}

function svgIcon(paths) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const d of paths) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("fill", "currentColor");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

function youtubeIcon() {
  return svgIcon([
    "M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.5A3.02 3.02 0 0 0 .5 6.19 31.9 31.9 0 0 0 0 12a31.9 31.9 0 0 0 .5 5.81 3.02 3.02 0 0 0 2.12 2.14c1.88.5 9.38.5 9.38.5s7.5 0 9.38-.5a3.02 3.02 0 0 0 2.12-2.14A31.9 31.9 0 0 0 24 12a31.9 31.9 0 0 0-.5-5.81zM9.75 15.57V8.43L15.84 12l-6.09 3.57z",
  ]);
}

function appleIcon() {
  return svgIcon([
    "M16.37 12.72c-.03-2.3 1.88-3.4 1.96-3.46-1.07-1.56-2.73-1.78-3.32-1.8-1.41-.14-2.76.83-3.48.83-.72 0-1.83-.81-3.01-.79-1.55.02-2.98.9-3.78 2.29-1.61 2.8-.41 6.94 1.16 9.21.77 1.11 1.68 2.35 2.88 2.31 1.16-.05 1.6-.75 3-.75s1.79.75 3.01.72c1.24-.02 2.03-1.13 2.79-2.24.88-1.28 1.24-2.52 1.26-2.58-.03-.01-2.42-.93-2.45-3.74zM14.3 6.3c.64-.77 1.07-1.85.95-2.92-.92.04-2.03.61-2.69 1.38-.59.68-1.11 1.77-.97 2.82 1.03.08 2.07-.52 2.71-1.28z",
  ]);
}

function spotifyIcon() {
  return svgIcon([
    "M12 1.5C6.2 1.5 1.5 6.2 1.5 12S6.2 22.5 12 22.5 22.5 17.8 22.5 12 17.8 1.5 12 1.5zm4.6 14.3a.75.75 0 0 1-1.03.25c-2.82-1.72-6.37-2.11-10.55-1.16a.75.75 0 0 1-.34-1.46c4.56-1.04 8.48-.6 11.62 1.33.36.22.48.68.3 1.04zm1.38-3.07a.94.94 0 0 1-1.29.31c-3.23-1.99-8.15-2.56-11.97-1.4a.94.94 0 1 1-.55-1.8c4.37-1.33 9.8-.69 13.5 1.6.45.28.59.87.31 1.29zm.12-3.2C15.24 7.3 9.1 7.08 5.7 8.12a1.13 1.13 0 1 1-.66-2.16c3.9-1.18 10.9-.95 15.22 1.66a1.13 1.13 0 0 1-1.16 1.91z",
  ]);
}

function playButton(album, song) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.source = song.mp3;
  button.dataset.title = song.title;
  setPlayButton(button, false);
  button.addEventListener("click", () => togglePlayback(button, album, song));
  return button;
}

function setPlayButton(button, playing) {
  if (!button) return;
  const title = button.dataset.title || "song";
  button.textContent = playing ? "Pause" : "Play";
  button.setAttribute("aria-label", `${playing ? "Pause" : "Play"} ${title}`);
}

function togglePlayback(button, album, song) {
  if (activeButton === button && !audio.paused) {
    audio.pause();
    return;
  }

  if (activeButton && activeButton !== button)
    setPlayButton(activeButton, false);
  activeButton = button;

  if (audio.dataset.source !== song.mp3) {
    audio.dataset.source = song.mp3;
    audio.src = song.mp3;
  }

  player.hidden = false;
  playerLabel.textContent = `${album.title} — ${song.title}`;
  audio.play().catch(() => {});
}

function syncPlayButton() {
  activeButton = null;
  if (!audio.dataset.source) return;
  const match = [...catalogRoot.querySelectorAll("button[data-source]")].find(
    (button) => button.dataset.source === audio.dataset.source,
  );
  if (!match || audio.paused) return;
  activeButton = match;
  setPlayButton(match, true);
}

function fileLink(href, label) {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = "";
  const hidden = document.createElement("span");
  hidden.className = "sr-only";
  hidden.textContent = "Download ";
  anchor.append(hidden, document.createTextNode(label));
  return anchor;
}

function albumSlug(album) {
  const base =
    `${album.year || "release"}-${album.title}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "release";
  let slug = base;
  let suffix = 2;
  while (usedSlugs.has(slug)) slug = `${base}-${suffix++}`;
  usedSlugs.add(slug);
  return slug;
}

function statusMessage(text) {
  const paragraph = document.createElement("p");
  paragraph.className = "status";
  paragraph.textContent = text;
  return paragraph;
}
