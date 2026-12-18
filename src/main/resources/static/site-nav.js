const play = "/play/index.html?tool=";
const sections = [
  ["Play", "M6 4l13 8-13 8z", [
    ["Practice", play + "practice", "M7 5l12 7-12 7z"],
    ["Daily Challenge", "/play/?mode=daily", "M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"],
    ["Custom exam", play + "build-exam", "M5 3h14v18H5zM9 8h6M9 12h6M9 16h3"],
    ["Friend challenge", play + "friend", "M14 20v-2a6 5 0 0 0-12 0v2M11 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0M17 7v8m-4-4h8"],
    ["Live rooms", "/play/rooms.html", "M15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0M6 20a6 6 0 0 1 12 0M5 5a6 6 0 0 0 0 8M19 5a6 6 0 0 1 0 8"],
  ]],
  ["Study", "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14", [
    ["Smart Review", play + "smart-review", "M4 11a8 8 0 1 1 2 7M4 5v6h6M12 8v5l3 2", "review-count"],
    ["Bookmarks", play + "open-bookmarks", "M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17l-7-5-7 5z", "bookmark-count"],
    ["Mistake notebook", play + "open-notebook", "M5 3h15v18H5zM3 7h4m-4 5h4m-4 5h4m4-10h5m-5 4h3"],
    ["Flashcards", play + "open-flashcards", "M8 5h13v16H8zM5 18 2 4l12-2m.5 7v8m-4-4h8"],
  ]],
  ["Explore", "M12 2l2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8z", [
    ["Leaderboard", "/", "M3 20V10h6v10m0 0V4h6v16m0 0v-7h6v7M2 20h20"],
    ["Daily standings", "/daily/", "M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 17v-2m4 2v-4m4 4v-1"],
    ["Star Atlas", "/profile/#atlas", "M5 16l4-9 7 6 4-9M2 16h6m-3-3v6m8-6h6m-3-3v6M7 7h4M9 5v4m9-5h4m-2-2v4"],
    ["Daily collection", play + "open-collection", "M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M9 15h6m-3-3v6"],
    ["Achievements", "/profile/#achievements", "M7 3h10v6a5 5 0 0 1-10 0zM7 5H3v2a5 5 0 0 0 5 5m9-7h4v2a5 5 0 0 1-5 5m-4 2v6m-4 1h8"],
    ["API docs ↗", "/swagger-ui/index.html", "M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"],
  ]],
];
const links = document.querySelector(".site-header .nav-links");
const bar = document.createElement("div");
bar.className = "site-sections";
let expanded;

function close(restore = false) {
  if (!expanded) return;
  expanded.setAttribute("aria-expanded", "false");
  expanded.nextElementSibling.hidden = true;
  if (restore) expanded.focus();
  expanded = null;
}

function markCurrent() {
  const current = location.pathname.startsWith("/play/") ? "Play"
    : location.pathname.startsWith("/profile/") && !/^#(atlas|achievements)/.test(location.hash) ? null : "Explore";
  for (const button of bar.querySelectorAll("button")) {
    button.classList.toggle("active", button.textContent === current);
  }
}

function icon(path) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const line = document.createElementNS(svg.namespaceURI, "path");
  line.setAttribute("d", path);
  svg.append(line);
  return svg;
}

for (const [name, path, items] of sections) {
  const group = document.createElement("div");
  const button = document.createElement("button");
  const panel = document.createElement("div");
  button.append(icon(path), name);
  button.type = "button";
  panel.id = "nav-" + name.toLowerCase();
  panel.hidden = true;
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", panel.id);
  button.onclick = () => {
    const open = expanded !== button;
    close();
    if (!open) return;
    expanded = button;
    button.setAttribute("aria-expanded", "true");
    panel.hidden = false;
  };
  for (const [label, url, symbol, countId] of items) {
    const link = document.createElement("a");
    link.href = url;
    const text = document.createElement("span");
    text.textContent = label;
    if (countId) {
      const count = document.createElement("small");
      count.id = countId;
      text.append(count);
    }
    link.append(icon(symbol), text);
    link.onclick = event => {
      close(true);
      const tool = new URL(link.href).searchParams.get("tool");
      if (!tool || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const welcome = document.getElementById("welcome-screen");
      if (!welcome || welcome.hidden || tool === "friend" || tool === "practice") return;
      event.preventDefault();
      document.dispatchEvent(new CustomEvent("play-tool", { detail: tool }));
    };
    panel.append(link);
  }
  group.append(button, panel);
  bar.append(group);
}
links.querySelectorAll(":scope > a").forEach(link => link.remove());
links.prepend(bar);
markCurrent();
window.addEventListener("hashchange", markCurrent);
document.addEventListener("keydown", event => { if (event.key === "Escape" && expanded) close(true); });
document.addEventListener("pointerdown", event => { if (!bar.contains(event.target)) close(); });
document.addEventListener("focusin", event => { if (!bar.contains(event.target)) close(); });
