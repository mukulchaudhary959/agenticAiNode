const form = document.querySelector("#run-form");
const statusPanel = document.querySelector("#status");
const badge = document.querySelector("#badge");
const events = document.querySelector("#events");
const result = document.querySelector("#result");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = form.querySelector("button");
  button.disabled = true;
  statusPanel.hidden = false; events.innerHTML = ""; result.textContent = ""; badge.textContent = "starting";
  const data = Object.fromEntries(new FormData(form));
  try {
    const response = await fetch("/api/runs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    const run = await response.json();
    if (!response.ok) throw new Error(run.error);
    await poll(run.id);
  } catch (error) { badge.textContent = "failed"; result.textContent = error.message; }
  finally { button.disabled = false; }
});

async function poll(id) {
  while (true) {
    const response = await fetch(`/api/runs/${id}`);
    const run = await response.json();
    badge.textContent = run.status;
    events.innerHTML = run.events.map((item) => `<li>${escapeHtml(item.type === "agent" ? `Agent: ${item.role}` : item.detail || item.type)}</li>`).join("");
    if (run.status !== "running") { result.textContent = run.result || run.error || "Finished"; return; }
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }
}

function escapeHtml(value) {
  const node = document.createElement("span"); node.textContent = value; return node.innerHTML;
}
