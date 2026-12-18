// Run before the first paint on every player-facing page.
(() => {
  const themes = {
    Midnight: ["#10131f", "#d7f85a"],
    Eclipse: ["#000000", "#4dfdde"],
    Dawn: ["#fff3de", "#a43825"],
    Nebula: ["#22124a", "#e7a8ff"],
    Monochrome: ["#191919", "#eee"],
  };
  const key = "trivium.appearance";
  function apply(value) {
    const name = Object.hasOwn(themes, value) ? value : "Midnight";
    document.documentElement.dataset.theme = name.toLowerCase();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themes[name][0]);
    const option = document.querySelector('#appearance input[value="' + name + '"]');
    if (option) option.checked = true;
  }
  try { apply(localStorage.getItem(key)); } catch { apply("Midnight"); }
  window.addEventListener("storage", event => { if (event.key === key) apply(event.newValue); });
  document.addEventListener("DOMContentLoaded", () => {
    const options = document.querySelector(".theme-options");
    if (!options) return;
    for (const [name, [base, accent]] of Object.entries(themes)) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = "theme";
      input.value = name;
      input.checked = name.toLowerCase() === document.documentElement.dataset.theme;
      input.onchange = () => {
        apply(name);
        try { localStorage.setItem(key, name); } catch { /* Keep this tab’s theme. */ }
      };
      label.style.setProperty("--base", base);
      label.style.setProperty("--accent", accent);
      label.append(input, name);
      options.append(label);
    }
  });
})();
