let adminKey = "";

export function setAdminKey(key) {
  adminKey = key;
}

export async function quizCategories() {
  try {
    const response = await fetch("/api/quiz/categories", {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (response.ok) return await response.json();
  } catch {
    // Use the same message for a connection failure or an unreadable response.
  }
  throw new Error("Question categories could not load. Try unlocking again.");
}

export async function adminRequest(path = "", { method = "GET", data } = {}) {
  const headers = { Accept: "application/json", "X-ADMIN-KEY": adminKey };
  if (data !== undefined) headers["Content-Type"] = "application/json";
  let response;

  try {
    response = await fetch("/api/admin/questions" + path, {
      method,
      headers,
      body: data === undefined ? undefined : JSON.stringify(data),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error(method === "GET"
      ? "The question bank is unavailable. Check your connection and try again."
      : "The server did not confirm the change. Refresh the list before trying again.");
  }

  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    const message = response.status === 401 || response.status === 403
      ? "The admin key was rejected."
      : problem?.detail || "The question bank could not complete the request.";
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return response.status === 204 ? undefined : response.json();
}
