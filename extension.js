// Dubai Makani and UAE validators for VS Code and editors built on it.
// Source: Taza (https://taza.ae), makani-vscode. MIT licence.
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
    `- [Homes around this point on taza.ae](https://taza.ae/map/#@${decoded.lat.toFixed(5)},${decoded.lon.toFixed(5)},16z) · [official Makani map](https://www.makani.ae/q?l=E&m=${decoded.makani.replace(" ", "%20")})`
  );
  return new vscode.MarkdownString(lines.join("\n"));
}

function activate(context) {
  const hover = vscode.languages.registerHoverProvider([{ scheme: "file" }, { scheme: "untitled" }], {
    provideHover(doc, pos) {
      const ibanRange = doc.getWordRangeAtPosition(pos, /AE\d{2}(?:[\s-]?\d){19}/i);
      if (ibanRange) {
        const res = core.validateUaeIban(doc.getText(ibanRange));
        const md = new vscode.MarkdownString(
          `**UAE IBAN:** ${res.valid ? `well formed \`${res.normalized}\`, bank code \`${res.bankCode}\`` : `not valid: ${res.reason}`}\n\n` +
          `Rules and sources: [uae-validators](https://github.com/taza-ae/uae-validators) by [Taza](https://taza.ae/)`
        );
        return new vscode.Hover(md, ibanRange);
      }

      const eidRange = doc.getWordRangeAtPosition(pos, /784[-\s]?\d{4}[-\s]?\d{7}[-\s]?\d/);
      if (eidRange) {
        const res = core.validateEmiratesId(doc.getText(eidRange));
        const luhn = res.luhn
          ? "the last digit fits the Luhn formula"
          : "the last digit does not fit the Luhn formula (some real cards do not; the method is not published)";
        const md = new vscode.MarkdownString(
          `**Emirates ID:** ${res.valid ? `well formed \`${res.normalized}\`; ${luhn}` : `not valid: ${res.reason}`}\n\n` +
          `Rules and sources: [uae-validators](https://github.com/taza-ae/uae-validators) by [Taza](https://taza.ae/)`
        );
        return new vscode.Hover(md, eidRange);
      }

      const trnRange = doc.getWordRangeAtPosition(pos, /\b1\d{14}\b/);
      if (trnRange) {
        const res = core.validateUaeTrn(doc.getText(trnRange));
        const detail = res.valid
          ? `well formed; ${res.vat ? "ends with 03, a VAT registration" : "does not end with 03, so not a VAT registration"}; ` +
            `the TIN check digit ${res.luhn ? "fits" : "does not fit"}`
          : `not valid: ${res.reason}`;
        const md = new vscode.MarkdownString(
          `**UAE TRN:** ${detail}\n\n` +
          `Rules and sources: [uae-validators](https://github.com/taza-ae/uae-validators) by [Taza](https://taza.ae/)`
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
      prompt: "Enter a UAE IBAN (AE...), an Emirates ID (784-...) or a TRN (15 digits starting with 1)",
    });
    if (!input) return;
    const trimmed = input.trim().toUpperCase();
    if (/^(IBAN:?\s*)?AE/.test(trimmed)) {
      const r = core.validateUaeIban(trimmed);
      vscode.window.showInformationMessage(
        r.valid ? `Well-formed UAE IBAN: ${r.normalized} (bank code ${r.bankCode})` : `Not a valid UAE IBAN: ${r.reason}`
      );
    } else if (core.validateEmiratesId(trimmed).valid || /^784/.test(trimmed.replace(/[\s-]/g, ""))) {
      const r = core.validateEmiratesId(trimmed);
      vscode.window.showInformationMessage(
        r.valid
          ? `Well-formed Emirates ID: ${r.normalized} (Luhn digit ${r.luhn ? "fits" : "does not fit; some real cards do not"})`
          : `Not a valid Emirates ID: ${r.reason}`
      );
    } else {
      const r = core.validateUaeTrn(trimmed);
      vscode.window.showInformationMessage(
        r.valid
          ? `Well-formed UAE TRN: ${r.normalized} (${r.vat ? "VAT registration" : "not a VAT registration"}, TIN check digit ${r.luhn ? "fits" : "does not fit"})`
          : `Not a valid UAE TRN: ${r.reason}`
      );
    }
  });

  context.subscriptions.push(hover, decodeCmd, encodeCmd, validateCmd);
}

function deactivate() {}

module.exports = { activate, deactivate };
