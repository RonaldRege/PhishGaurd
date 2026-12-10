// Usage: node evaluation/evaluate.js --data <csv> [--limit N] [--model llama3.1] [--mock]
// CSV needs a header with text + label columns. Label values: phishing/legitimate
// (also accepts 1/0, spam/ham, "phishing email"/"safe email"). Writes evaluation/results.json.
import { readFileSync, writeFileSync } from "node:fs";
import { classify } from "../extension/classifier.js";

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const dataFile = opt("data");
const limit = Number(opt("limit", Infinity));
const model = opt("model", "llama3.1");
const mock = args.includes("--mock");
if (!dataFile) { console.error("Missing --data <file.csv>"); process.exit(1); }

function parseCsv(src) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && src[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

function normLabel(v) {
  const s = String(v).trim().toLowerCase();
  if (["phishing", "phishing email", "1", "spam", "scam"].includes(s)) return "phishing";
  if (["legitimate", "safe email", "0", "ham", "legit"].includes(s)) return "legitimate";
  throw new Error(`Unrecognized label: ${v}`);
}

// Crude keyword stand-in so the pipeline can be tested without a model. NOT Llama.
function mockClassify(text) {
  const hits = /urgent|immediately|within \d+|suspended|verify|password|gift card|claim|prize|fee|arrest|locked|ssn|compromised|final warning|expires|send me the codes/i.test(text);
  return Promise.resolve({ verdict: hits ? "phishing" : "legitimate" });
}

const rows = parseCsv(readFileSync(dataFile, "utf8"));
const header = rows.shift().map((h) => h.trim().toLowerCase());
const ti = header.indexOf("text"), li = header.indexOf("label");
if (ti < 0 || li < 0) { console.error('CSV header must contain "text" and "label"'); process.exit(1); }
const data = rows.slice(0, limit).map((r) => ({ text: r[ti], label: normLabel(r[li]) }));

let tp = 0, fp = 0, tn = 0, fn = 0, errors = 0;
const misses = [];
for (const [i, { text, label }] of data.entries()) {
  let verdict;
  try { verdict = (mock ? await mockClassify(text) : await classify(text, { model })).verdict; }
  catch (e) { errors++; console.error(`row ${i + 1}: ${e.message}`); continue; }
  if (label === "phishing" && verdict === "phishing") tp++;
  else if (label === "legitimate" && verdict === "phishing") { fp++; misses.push({ type: "false positive", text }); }
  else if (label === "legitimate" && verdict === "legitimate") tn++;
  else { fn++; misses.push({ type: "false negative", text }); }
  if ((i + 1) % 10 === 0) process.stderr.write(`  ${i + 1}/${data.length}\n`);
}

const n = tp + fp + tn + fn;
const pct = (x) => (n && Number.isFinite(x) ? (100 * x).toFixed(1) + "%" : "n/a");
const accuracy = (tp + tn) / n, precision = tp / (tp + fp), recall = tp / (tp + fn);
const f1 = (2 * precision * recall) / (precision + recall);
const fpr = fp / (fp + tn), fnr = fn / (fn + tp);

console.log(`\n${mock ? "MOCK (keyword baseline, not Llama)" : "Model: " + model}   Dataset: ${dataFile}`);
console.log(`Scored ${n} messages${errors ? `, ${errors} errored/skipped` : ""}\n`);
console.log("                    predicted phishing   predicted legitimate");
console.log(`actual phishing     ${String(tp).padStart(10)} (TP)       ${String(fn).padStart(10)} (FN)`);
console.log(`actual legitimate   ${String(fp).padStart(10)} (FP)       ${String(tn).padStart(10)} (TN)\n`);
console.log(`Accuracy            ${pct(accuracy)}`);
console.log(`Precision           ${pct(precision)}`);
console.log(`Recall              ${pct(recall)}`);
console.log(`F1 score            ${pct(f1)}`);
console.log(`False positive rate ${pct(fpr)}`);
console.log(`False negative rate ${pct(fnr)}`);

writeFileSync("evaluation/results.json", JSON.stringify(
  { model: mock ? "mock" : model, dataFile, n, errors, tp, fp, tn, fn, accuracy, precision, recall, f1, fpr, fnr, misses }, null, 2));
console.log("\nDetails (including misclassified rows) saved to evaluation/results.json");
