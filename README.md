# PhishGaurd
PhishGuard

PhishGuard is a Google Chrome extension that checks highlighted text for phishing using Llama 3.1. The user highlights text, right-clicks, and selects "PhishGuard: scan selected text." A box then appears on the page with a verdict (phishing or legitimate), a confidence score, and short reasons. The model runs locally through Ollama, so the text stays on the user's computer.

Author: Bethany N. Wyman

Requirements
Google Chrome
Ollama with the llama3.1 model
Node.js 22 or newer
Setup
Pull the model with ollama pull llama3.1.
Quit Ollama if it is already running, then start it so the extension is allowed to use it.
Windows (PowerShell): $env:OLLAMA_ORIGINS="chrome-extension://*"; ollama serve
Mac/Linux: OLLAMA_ORIGINS="chrome-extension://*" ollama serve
In the project folder, run npm run server. This starts the account server on port 3000. Scanning works without it, but login and scan counts do not.
Open chrome://extensions, turn on Developer mode, click Load unpacked, and select the extension folder.
Files
extension/ the Chrome extension (right-click menu, result box, login popup)
server/ Node.js server with an SQLite database
evaluation/ script and datasets used to test accuracy
Database
Item	Description
totalScanned	Incremented each time a logged-in user scans
userName	Name the user enters, shown in the extension menu
userPass	Password, stored as a salted hash
Testing

To measure accuracy, run the model on a labeled CSV with text and label columns:

node evaluation/evaluate.js --data evaluation/phishing_eval_500.csv --limit 50

It prints accuracy, precision, recall, and the false positive and false negative counts, and saves the missed messages to evaluation/results.json. Start with a small --limit because each message takes a few seconds. The --mock option uses a simple keyword check instead of Llama and is only for testing the script. To test the server, run npm test.

Limits

Llama 3.1 can be wrong in both directions. The extension only reads the highlighted text, so it cannot check sender addresses, headers, or where a link actually goes. Do not rely on it alone.
