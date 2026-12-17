import { currentPlayer, requestJson } from "./quiz-session.js?v=round-controls";

export function challengeUrl(code) {
  return new URL("/play/challenge.html?code=" + encodeURIComponent(code), location.origin).href;
}

export function challengeScore(player, total) {
  const score = document.createElement("div");
  score.className = "duel-score";
  const name = document.createElement("bdi");
  name.textContent = player.name;
  const value = document.createElement("strong");
  value.textContent = player.score + "/" + total;
  score.append(name, value);
  if (Number.isInteger(player.seconds)) {
    const time = document.createElement("span");
    time.textContent = Math.floor(player.seconds / 60) + ":" + String(player.seconds % 60).padStart(2, "0");
    score.append(time);
  }
  return score;
}

export function renderChallenge(round) {
  const target = document.getElementById("friend-challenge");
  target.replaceChildren();
  target.hidden = true;
  if (round.challengeCode) {
    const link = document.createElement("a");
    link.className = "action secondary";
    link.href = challengeUrl(round.challengeCode);
    link.textContent = "View challenge →";
    target.append(link);
    target.hidden = false;
    // The comparison stays available via the link even if this request fails.
    requestJson("/api/challenges/" + encodeURIComponent(round.challengeCode), { apiKey: currentPlayer().apiKey })
      .then(({ comparison, total }) => {
        if (!link.isConnected || !comparison) return;
        const pair = document.createElement("div");
        pair.className = "duel-pair";
        pair.append(challengeScore(comparison.you, total), challengeScore(comparison.friend, total));
        target.prepend(pair);
        link.textContent = "Replay head-to-head →";
      }).catch(() => {});
    return;
  }
  if (round.retry || round.dailyDate || round.exam || round.reviewMode || !round.result.review?.length
      || (round.mode && round.mode !== "practice")) return;
  const description = document.createElement("p");
  const title = document.createElement("strong");
  title.textContent = "Go head to head";
  description.append(title, "Give a friend the same questions and compare your answers.");
  const button = document.createElement("button");
  button.className = "action secondary";
  button.type = "button";
  button.textContent = "Challenge someone";
  const error = document.createElement("p");
  error.className = "error-message";
  error.setAttribute("role", "alert");
  button.addEventListener("click", async () => {
    button.disabled = true;
    error.textContent = "";
    try {
      const { code } = await requestJson("/api/challenges", {
        apiKey: currentPlayer().apiKey, body: { sessionToken: round.sessionToken },
      });
      if (button.isConnected && button.getClientRects().length) location.assign(challengeUrl(code));
    } catch (problem) {
      error.textContent = problem.message;
    } finally {
      button.disabled = false;
    }
  });
  target.append(description, button, error);
  target.hidden = false;
}
