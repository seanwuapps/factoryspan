// The cross-site navigation doesn't carry the strict session cookie. Once this
// page is loaded, the normal same-origin API request does. No tokens enter JS.
const codeForge = location.pathname.split("/").at(-1);
const query = new URLSearchParams(location.search);
history.replaceState(null, "", location.pathname);
const state = query.get("state");
const code = query.has("error") ? undefined : query.get("code") || undefined;
const status = document.querySelector("p");
async function finish() {
  try {
    const response = await fetch("/api/v1/repository/callback", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Cogs": "1" },
      body: JSON.stringify({ codeForge, code, state }),
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    status.textContent = "Account connected. Return to Spinning Cogs.";
    return { ok: true };
  } catch (error) {
    status.textContent =
      error.message ||
      "Could not connect. Return to Spinning Cogs and try again.";
    return { error: status.textContent };
  }
}
finish().then((result) => {
  const channel = new BroadcastChannel("cogs-repository");
  channel.postMessage({ ...result, codeForge, state });
  channel.close();
  if (result.ok) window.close();
});
