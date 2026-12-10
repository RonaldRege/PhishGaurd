import { classify } from "./classifier.js";

const SERVER = "http://localhost:3000";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "phishguard-scan",
    title: "PhishGuard: scan selected text",
    contexts: ["selection"],
  });
});

async function reportScan() {
  // Only counts toward the database if the user is logged in; never blocks the scan.
  const { token } = await chrome.storage.local.get("token");
  if (!token) return;
  try {
    await fetch(`${SERVER}/scan`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
  } catch { /* server offline: ignore */ }
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "phishguard-scan" || !tab?.id) return;
  const send = (payload) => chrome.tabs.sendMessage(tab.id, { type: "PHISHGUARD_RESULT", ...payload });
  await send({ status: "loading" });
  try {
    const result = await classify(info.selectionText);
    await send({ status: "done", result });
    reportScan();
  } catch (err) {
    await send({
      status: "error",
      message: "Could not reach Llama. Is Ollama running? (" + err.message + ")",
    });
  }
});
