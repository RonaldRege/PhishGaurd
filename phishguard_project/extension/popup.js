const SERVER = "http://localhost:3000";
const $ = (id) => document.getElementById(id);

async function api(path, { method = "GET", body, token } = {}) {
  const res = await fetch(SERVER + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `Server error ${res.status}`); e.status = res.status; throw e; }
  return data;
}

async function render() {
  const { token, userName } = await chrome.storage.local.get(["token", "userName"]);
  $("auth").hidden = !!token;
  $("account").hidden = !token;
  if (!token) return;
  $("welcome").textContent = `Signed in as ${userName}`;
  try {
    const s = await api("/stats", { token });
    $("mine").textContent = s.yourScans;
    $("total").textContent = s.totalScanned;
  } catch (e) {
    if (e.status === 401) { await chrome.storage.local.clear(); render(); }
    else $("welcome").textContent += " (server offline)";
  }
}

async function submit(kind) {
  $("err").textContent = "";
  try {
    const data = await api(`/${kind}`, { method: "POST", body: { userName: $("user").value.trim(), password: $("pass").value } });
    await chrome.storage.local.set({ token: data.token, userName: data.userName });
    $("pass").value = "";
    render();
  } catch (e) {
    $("err").textContent = e.message === "Failed to fetch" ? "Can't reach the PhishGuard server (npm run server)." : e.message;
  }
}

$("login").onclick = () => submit("login");
$("register").onclick = () => submit("register");
$("logout").onclick = async () => { await chrome.storage.local.clear(); render(); };
render();
