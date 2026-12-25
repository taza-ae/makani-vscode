// Dubai Makani & UAE Validators for VS Code and Open VSX (Cursor, Windsurf, VSCodium)
// Source: Taza (https://taza.ae/open-data/). MIT License.
"use strict";

const vscode = require("vscode");
const core = require("./makani-core");

function formatMakaniMarkdown(decoded) {
  const lines = [
    `**Dubai Makani \`${decoded.makani}\`**`,
    "",
    `- **WGS 84:** \`${decoded.lat}, ${decoded.lon}\``,
    `- **MGRS 40R:** \`${decoded.mgrs}\` (${decoded.region === "hatta" ? "Hatta" : "Dubai mainland"})`,
  ];
  if (decoded.ambiguous && decoded.candidates.length > 1) {
    const alt = decoded.candidates[1];
    lines.push(
      `- **100 km Hatta collision:** also matches \`${alt.mgrs}\` (\`${alt.lat}, ${alt.lon}\` in Hatta)`
    );
  }
  lines.push(
    `- [Open on Taza Map](https://taza.ae/map/#@${decoded.lat.toFixed(5)},${decoded.lon.toFixed(5)},16z) · [Taza Open Data](https://taza.ae/open-data/)`
  );
  return new vscode.MarkdownString(lines.join("\n"));
}

function activate(context) {
  const hover = vscode.languages.registerHoverProvider({ scheme: "file" }, {
    provideHover(doc, pos) {
      const ibanRange = doc.getWordRangeAtPosition(pos, /AE\d{2}(?:[\s-]?\d){19}/i);
      if (ibanRange) {
        const res = core.validateUaeIban(doc.getText(ibanRange));
        const md = new vscode.MarkdownString(
          `**UAE IBAN Check:** ${res.valid ? `Valid (ISO 13616 Mod-97 · Bank \`${res.bankCode}\`)` : `Invalid (${res.reason})`}\n\n` +
          `Reference: [UAE Validators · Taza Open Data](https://taza.ae/open-data/)`
        );
        return new vscode.Hover(md, ibanRange);
      }

      const eidRange = doc.getWordRangeAtPosition(pos, /784-?\d{4}-?\d{7}-?\d/);
      if (eidRange) {
        const res = core.validateEmiratesId(doc.getText(eidRange));
        const md = new vscode.MarkdownString(
          `**UAE Emirates ID Check:** ${res.valid ? `Valid Luhn check digit (Birth year \`${res.birthYear}\`)` : `Invalid (${res.reason})`}\n\n` +
          `Reference: [UAE Validators · Taza Open Data](https://taza.ae/open-data/)`
        );
        return new vscode.Hover(md, eidRange);
      }

      const trnRange = doc.getWordRangeAtPosition(pos, /\b100\d{12}\b/);
      if (trnRange) {
        const res = core.validateUaeTrn(doc.getText(trnRange));
        const md = new vscode.MarkdownString(
          `**UAE FTA TRN Check:** ${res.valid ? "Valid 15-digit Tax Registration Number format" : `Invalid (${res.reason})`}\n\n` +
          `Reference: [UAE Validators · Taza Open Data](https://taza.ae/open-data/)`
        );
        return new vscode.Hover(md, trnRange);
      }

      const makaniRange = doc.getWordRangeAtPosition(pos, /(?:[0-9\u0660-\u0669]{5}[\s-][0-9\u0660-\u0669]{5})/);
      if (makaniRange) {
        try {
          const decoded = core.decode(doc.getText(makaniRange));
          return new vscode.Hover(formatMakaniMarkdown(decoded), makaniRange);
        } catch (_err) {
          return null;
        }
      }
      return null;
    },
  });

  const decodeCmd = vscode.commands.registerCommand("tazaMakani.decodeInput", async () => {
    const input = await vscode.window.showInputBox({
      prompt: "Enter 10-digit Dubai Makani number (Western or Arabic digits, e.g. 26132 87899)",
    });
    if (!input) return;
    try {
      const res = core.decode(input);
      const extra = res.ambiguous
        ? ` | Hatta candidate: ${res.candidates[1].lat}, ${res.candidates[1].lon} (${res.candidates[1].mgrs})`
        : "";
      const choice = await vscode.window.showInformationMessage(
        `Makani ${res.makani} -> ${res.lat}, ${res.lon} (${res.mgrs})${extra}`,
        "Copy Coordinates",
        "Copy MGRS"
      );
      if (choice === "Copy Coordinates") {
        await vscode.env.clipboard.writeText(`${res.lat}, ${res.lon}`);
      } else if (choice === "Copy MGRS") {
        await vscode.env.clipboard.writeText(res.mgrs);
      }
    } catch (err) {
      vscode.window.showErrorMessage(`Makani decode error: ${err.message}`);
    }
  });

  const encodeCmd = vscode.commands.registerCommand("tazaMakani.encodeCoords", async () => {
    const input = await vscode.window.showInputBox({
      prompt: "Enter WGS 84 latitude, longitude in Dubai (e.g. 25.1972, 55.2744)",
    });
    if (!input) return;
    const parts = input.split(/[,\s]+/).map(Number).filter((x) => !Number.isNaN(x));
    if (parts.length !== 2) {
      vscode.window.showErrorMessage("Please enter two numbers: latitude, longitude.");
      return;
    }
    try {
      const code = core.encode(parts[0], parts[1]);
      const choice = await vscode.window.showInformationMessage(
        `Coordinates ${parts[0]}, ${parts[1]} -> Makani ${code}`,
        "Copy Makani"
      );
      if (choice === "Copy Makani") {
        await vscode.env.clipboard.writeText(code);
      }
    } catch (err) {
      vscode.window.showErrorMessage(`Makani encode error: ${err.message}`);
    }
  });

  const validateCmd = vscode.commands.registerCommand("tazaMakani.validateIdentifier", async () => {
    const input = await vscode.window.showInputBox({
      prompt: "Enter UAE IBAN (AE...), Emirates ID (784-...), or FTA TRN (100...)",
    });
    if (!input) return;
    const trimmed = input.trim().toUpperCase();
    if (trimmed.startsWith("AE")) {
      const r = core.validateUaeIban(trimmed);
      vscode.window.showInformationMessage(
        r.valid ? `Valid UAE IBAN: ${r.normalized} (Bank code ${r.bankCode})` : `Invalid UAE IBAN: ${r.reason}`
      );
    } else if (trimmed.startsWith("784")) {
      const r = core.validateEmiratesId(trimmed);
      vscode.window.showInformationMessage(
        r.valid ? `Valid Emirates ID: ${r.normalized} (Birth year ${r.birthYear})` : `Invalid Emirates ID: ${r.reason}`
      );
    } else {
      const r = core.validateUaeTrn(trimmed);
      vscode.window.showInformationMessage(
        r.valid ? `Valid UAE FTA TRN: ${r.normalized}` : `Invalid UAE identifier: ${r.reason}`
      );
    }
  });

  context.subscriptions.push(hover, decodeCmd, encodeCmd, validateCmd);
}

function deactivate() {}

module.exports = { activate, deactivate };
