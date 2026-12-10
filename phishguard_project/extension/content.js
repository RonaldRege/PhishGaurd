// Shows the scan result in a Shadow DOM overlay so page CSS can't interfere.
let host;

function ensureHost() {
  if (host && document.contains(host)) return host.shadowRoot.querySelector(".box");
  host = document.createElement("div");
  host.style.cssText = "all:initial;position:fixed;top:16px;right:16px;z-index:2147483647;";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      .box{font:14px/1.4 system-ui,sans-serif;width:300px;padding:14px 16px;border-radius:10px;
           box-shadow:0 4px 18px rgba(0,0,0,.3);color:#fff}
      .box.loading{background:#475569}.box.phishing{background:#b91c1c}
      .box.legitimate{background:#15803d}.box.error{background:#92400e}
      h3{margin:0 0 6px;font-size:16px}ul{margin:6px 0 0;padding-left:18px}
      button{float:right;background:none;border:0;color:#fff;font-size:18px;cursor:pointer}
    </style><div class="box"></div>`;
  document.documentElement.appendChild(host);
  return root.querySelector(".box");
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type !== "PHISHGUARD_RESULT") return;
  const box = ensureHost();
  const close = '<button aria-label="Close">×</button>';
  if (msg.status === "loading") {
    box.className = "box loading";
    box.innerHTML = `${close}<h3>Scanning…</h3>Llama 3.1 is reading the selected text.`;
  } else if (msg.status === "error") {
    box.className = "box error";
    box.innerHTML = `${close}<h3>Scan failed</h3>${esc(msg.message)}`;
  } else {
    const { verdict, confidence, reasons } = msg.result;
    box.className = "box " + verdict;
    const title = verdict === "phishing" ? "⚠ Likely phishing" : "✓ Looks legitimate";
    box.innerHTML =
      `${close}<h3>${title}</h3>Confidence: ${Math.round(confidence * 100)}%` +
      (reasons.length ? `<ul>${reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : "") +
      `<div style="margin-top:8px;font-size:12px;opacity:.85">AI can be wrong. Don't click links or share info if unsure.</div>`;
  }
  box.querySelector("button").onclick = () => host.remove();
});
