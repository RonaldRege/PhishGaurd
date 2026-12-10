# PhishGuard: Phishing Detection Chrome Extension (Llama 3.1)

Highlight text on any page, right-click, choose **PhishGuard: scan selected text**, and a
local Llama 3.1 model says whether it looks like phishing and why.

## Layout
- `extension/`  Chrome extension (Manifest V3): context menu, result overlay, login/stats popup
- `server/`     Small Node + SQLite backend (users, hashed passwords, scan counters)
- `evaluation/` Labeled-dataset test harness (accuracy, false positives/negatives)

## Setup
Requires Node 22+ and [Ollama](https://ollama.com).

1. **Model:** `ollama pull llama3.1`, then start Ollama so the extension may call it:
   `OLLAMA_ORIGINS="chrome-extension://*" ollama serve`
2. **Server:** `npm run server` (http://localhost:3000, creates `phishguard.db`). Tests: `npm test`
3. **Extension:** open `chrome://extensions`, enable Developer mode, **Load unpacked**, pick `extension/`.

Scanning works without the server; logging in only adds the scan counters.

## Database (SQL, SQLite)
| Table | Column | Purpose |
|---|---|---|
| users | userName | unique name shown in the extension menu |
| users | userPass, salt | scrypt hash of the password (plain text never stored) |
| users | scans | scans by this user |
| stats | totalScanned | incremented on every scan by any logged-in user |

## Evaluating accuracy (required by feedback)
1. Download a labeled phishing dataset (e.g. a "phishing email" dataset from Kaggle) and save a CSV with
   `text` and `label` columns (`phishing` / `legitimate`; `1`/`0`, `spam`/`ham` also accepted).
2. `node evaluation/evaluate.js --data your_dataset.csv --limit 500`
3. The script prints the confusion matrix, accuracy, precision, recall, F1, false positive and
   false negative rates, and saves misclassified rows to `evaluation/results.json`.

`evaluation/sample_dataset.csv` is a 40-message hand-written sample only for checking the pipeline.
`--mock` runs a keyword baseline instead of Llama; its numbers are not Llama results.

## Limits
Llama 3.1 can be wrong in both directions, and the overlay says so. The extension reads only text you
select and sends it only to your local Ollama server.
