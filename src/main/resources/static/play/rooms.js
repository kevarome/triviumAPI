import { currentPlayer, rememberPlayer, requestJson } from "./quiz-session.js?v=round-controls";
import { drawRoom, selectedChoices, updateButtons } from "./room-stage.js";

const el = id => document.getElementById(id);
const form = el("setup");
const code = el("room-code");
const invite = new URLSearchParams(location.search).get("code");
const lobbyKey = "trivium.live-room";
let state;
let busy = false;
let joining;
let watching = false;
let departing = false;
let retryTimer;

function message(text) {
  el("room-error").textContent = text;
  el("room-error").hidden = !text;
}

function selectMode(join) {
  joining = join;
  el("host-tab").setAttribute("aria-pressed", String(!join));
  el("join-tab").setAttribute("aria-pressed", String(join));
  el("options").hidden = join;
  el("code-field").hidden = code.disabled = !join;
  el("enter-room").textContent = join ? "Join room →" : "Create room →";
  message("");
}

function identity() {
  const player = currentPlayer();
  const signIn = el("identity").querySelector("details").open;
  el("identity").hidden = Boolean(player);
  el("playing-as").hidden = !player;
  el("playing-as").querySelector("bdi").textContent = player?.username || "";
  el("nickname").disabled = Boolean(player) || signIn;
  el("nickname").closest("label").hidden = signIn;
  el("player-key").disabled = Boolean(player) || !signIn;
  document.dispatchEvent(new Event("player-ready"));
}

async function authenticate() {
  if (currentPlayer()) return;
  if (el("player-key").disabled) {
    rememberPlayer(await requestJson("/api/auth/register", { body: { username: el("nickname").value.trim() } }));
  } else {
    const apiKey = el("player-key").value.trim();
    const { username } = await requestJson("/api/auth/me", { apiKey });
    rememberPlayer({ username, apiKey });
    el("player-key").value = "";
  }
  identity();
}

function roomUrl(id) {
  const url = new URL("/play/rooms.html", location.origin);
  url.searchParams.set("code", id);
  return url.href;
}

function rememberRoom(id) {
  try {
    if (id) sessionStorage.setItem(lobbyKey, id);
    else sessionStorage.removeItem(lobbyKey);
  } catch { /* The address bar still contains the invitation. */ }
}

async function showInvitation(id) {
  const url = roomUrl(id);
  el("invite-code").textContent = id;
  const field = el("invite-link");
  field.value = url;
  el("local-only").hidden = !["localhost", "127.0.0.1", "[::1]", "0.0.0.0"].includes(location.hostname);
  el("copy-room").onclick = async () => {
    try {
      await navigator.clipboard.writeText(url);
      el("copy-room").textContent = "Link copied ✓";
    } catch {
      field.hidden = false;
      field.select();
      el("copy-room").textContent = "Select link";
    }
  };
  el("share-room").hidden = !navigator.share;
  el("share-room").onclick = () => navigator.share({ title: "Trivium · " + id, url })
    .catch(error => { if (error.name !== "AbortError") field.hidden = false; });
  try {
    const { renderSVG } = await import("/vendor/uqr.js");
    const qr = renderSVG(url, { border: 4, ecc: "M" });
    el("room-qr").src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(qr);
  } catch {
    el("room-qr").hidden = true;
    field.hidden = false;
  }
}

function backToEntry(notice) {
  departing = true;
  clearTimeout(retryTimer);
  rememberRoom(null);
  location.replace(notice ? "./rooms.html?notice=" + notice : "./rooms.html");
}

function accept(next) {
  if (departing || !next || (state && next.version <= state.version)) return;
  if (next.phase === "CLOSED") return backToEntry("closed");
  const previous = state;
  state = next;
  if (!previous) {
    history.replaceState(null, "", roomUrl(state.code));
    if (state.phase === "LOBBY") showInvitation(state.code);
  }
  if (previous?.phase !== state.phase) {
    message("");
    rememberRoom(state.phase === "FINISHED" ? null : state.code);
    el("leave-dialog").close();
    document.getElementById("image-viewer")?.close();
  }
  drawRoom(state, previous, currentPlayer().username);
  updateButtons(state, busy);
}

function roomRequest(path = "", body) {
  return requestJson("/api/rooms/" + state.code + path, { apiKey: currentPlayer().apiKey, body });
}

// Only one outstanding read. The server holds it until the version changes.
// Ignore slow replies that arrive after an action's newer snapshot.
async function watch() {
  if (departing || watching || document.hidden || !state || state.phase === "FINISHED") return;
  clearTimeout(retryTimer);
  watching = true;
  let delay = 0;
  try {
    accept(await roomRequest("?after=" + state.version));
    el("connection").textContent = "";
  } catch (error) {
    if (departing) return;
    if (error.status === 404) return backToEntry("closed");
    if ([401, 403].includes(error.status)) return backToEntry("expired");
    el("connection").textContent = "Reconnecting…";
    delay = 2500;
  } finally {
    watching = false;
  }
  if (!departing) retryTimer = setTimeout(watch, delay);
}
document.addEventListener("visibilitychange", watch);
window.addEventListener("pageshow", e => { if (e.persisted) location.reload(); });

async function act(path, body) {
  if (busy || departing) return;
  // The pending watch may report the seat disappearing before /leave returns.
  departing = path === "/leave";
  busy = true;
  updateButtons(state, true);
  message("");
  try {
    const next = await roomRequest(path, body);
    if (departing) backToEntry();
    else accept(next);
  } catch (error) {
    if (departing) {
      departing = false;
      watch();
    }
    message(error.message);
    if (error.status === 409) accept(await roomRequest().catch(() => null));
  } finally {
    busy = false;
    updateButtons(state, false);
  }
}

el("lock").onclick = () => act("/answer", { number: state.number, choices: selectedChoices() });
el("advance").onclick = () => act("/advance", { phase: state.phase, number: state.number });
el("leave").onclick = () => {
  if (state.phase === "FINISHED") return location.assign("./");
  const lobby = state.phase === "LOBBY";
  const closing = lobby && state.host === currentPlayer().username;
  el("leave-title").textContent = closing ? "Close this room?" : "Leave room?";
  el("confirm-leave").textContent = closing ? "Close room" : "Leave room";
  el("leave-note").textContent = closing ? "Everyone will leave the lobby and the code will stop working."
    : lobby ? "You can rejoin before the game starts."
    : "Your seat stays in the game. Return with this code to " +
      (state.host === currentPlayer().username ? "continue hosting." : "keep playing.");
  el("leave-dialog").showModal();
};
el("leave-dialog").onclose = event => {
  if (event.target.returnValue !== "leave") return;
  event.target.returnValue = "";
  if (state.phase === "LOBBY") act("/leave", {});
  else location.assign("./rooms.html");
};

el("host-tab").onclick = () => selectMode(false);
el("join-tab").onclick = () => selectMode(true);
el("identity").querySelector("details").ontoggle = identity;
code.oninput = () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); };
form.onsubmit = async event => {
  event.preventDefault();
  if (busy) return;
  message("");
  busy = true;
  el("enter-room").disabled = true;
  const joinCode = joining && code.value.toUpperCase();
  const settings = { category: el("room-category").value || null,
    count: Number(el("length").value), seconds: Number(el("pace").value) };
  try {
    await authenticate();
    const path = "/api/rooms" + (joinCode ? "/" + joinCode + "/join" : "");
    accept(await requestJson(path, { apiKey: currentPlayer().apiKey, body: joinCode ? {} : settings }));
    watch();
  } catch (error) {
    if (error.status === 401) {
      rememberPlayer(null);
      identity();
    }
    message(error.message);
  } finally {
    busy = false;
    if (state) updateButtons(state, false);
    el("enter-room").disabled = false;
  }
};

async function init() {
  identity();
  selectMode(Boolean(invite));
  const notice = new URLSearchParams(location.search).get("notice");
  if (notice) message(notice === "closed" ? "The host closed the room." : "The room is no longer available.");
  if (invite) {
    code.value = invite.toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code.value)) {
      code.value = "";
      message("Enter a six-character room code.");
    } else if (currentPlayer()) {
      el("enter-room").disabled = true;
      try {
        accept(await requestJson("/api/rooms/" + code.value, { apiKey: currentPlayer().apiKey }));
        watch();
        return;
      } catch (error) {
        if (error.status === 401) {
          rememberPlayer(null);
          identity();
        } else if (error.status !== 403) message(error.message);
      } finally {
        el("enter-room").disabled = false;
      }
    }
  } else if (currentPlayer()) {
    try {
      const last = sessionStorage.getItem(lobbyKey);
      if (last) {
        el("resume-room").href = roomUrl(last);
        el("resume-room").textContent = "Return to room " + last + " →";
        el("resume-room").hidden = false;
      }
    } catch { /* Optional shortcut. */ }
  }
  try {
    const categories = await requestJson("/api/quiz/categories");
    for (const c of categories) el("room-category").add(new Option(c.label, c.id));
  } catch {
    if (!joining) message("Categories unavailable. Try Mixed or reload.");
  }
}
init();
