// Dubai Makani number <-> WGS 84 coordinates through MGRS grid zone 40R, and UAE identifier checks.
// The Makani part follows https://github.com/taza-ae/makani step for step and runs its test vectors;
// the identifier checks follow https://github.com/taza-ae/uae-validators.
// Source: Taza (https://taza.ae), makani-vscode. MIT licence.
"use strict";

const A_AXIS = 6378137.0;
const F = 1 / 298.257223563;
const N = F / (2 - F);
const E = Math.sqrt(F * (2 - F));
const K0 = 0.9996;
const FALSE_EASTING = 500000.0;
const LON0 = (57 * Math.PI) / 180;

const n2 = N * N;
const n3 = n2 * N;
const A = (A_AXIS / (1 + N)) * (1 + n2 / 4 + (n2 * n2) / 64);
const ALPHA = [N / 2 - (2 * n2) / 3 + (5 * n3) / 16, (13 * n2) / 48 - (3 * n3) / 5, (61 * n3) / 240];
const BETA = [N / 2 - (2 * n2) / 3 + (37 * n3) / 96, n2 / 48 + n3 / 15, (17 * n3) / 480];
const DELTA = [2 * N - (2 * n2) / 3 - 2 * n3, (7 * n2) / 3 - (8 * n3) / 5, (56 * n3) / 15];

const COL_LETTERS = "ABCDEFGH";
const ROW_LETTERS = "ABCDEFGHJKLMNPQRSTUV";
const ROW_OFFSET = 5;

const DUBAI_REGION = Object.freeze([
  [54.76, 25.14], [54.84, 24.94], [54.88, 24.9], [55.2, 24.65],
  [55.335, 24.61], [55.53, 24.64], [55.75, 24.75], [55.64, 25.22],
  [55.26, 25.4], [55.2, 25.4], [54.89, 25.26],
]);

const HATTA_REGION = Object.freeze([
  [56.05, 24.88], [56.07, 24.73], [56.115, 24.725], [56.215, 24.78], [56.22, 24.86],
]);

const DIGIT_MAP = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
};

const SEPARATORS = /[\s\u00A0\u200F\u200E\-_.,/]+/g;
const pad5 = (x) => String(x).padStart(5, "0");
const round7 = (x) => Math.round(x * 1e7) / 1e7;

class MakaniError extends Error {
  constructor(message) {
    super(message);
    this.name = "MakaniError";
  }
}

function westernDigits(s) {
  return String(s).replace(/[٠-٩۰-۹]/g, (c) => DIGIT_MAP[c]);
}

function toUtm(lat, lon) {
  lat = Number(lat);
  lon = Number(lon);
  if (!(lat >= -80 && lat <= 84) || !(lon >= -180 && lon <= 180)) {
    throw new MakaniError("latitude or longitude out of range");
  }
  const phi = (lat * Math.PI) / 180;
  const lam = (lon * Math.PI) / 180 - LON0;
  const s = Math.sin(phi);
  const t = Math.sinh(Math.atanh(s) - E * Math.atanh(E * s));
  const xiP = Math.atan2(t, Math.cos(lam));
  const etaP = Math.atanh(Math.sin(lam) / Math.sqrt(1 + t * t));
  let xi = xiP;
  let eta = etaP;
  ALPHA.forEach((a, i) => {
    const j = i + 1;
    xi += a * Math.sin(2 * j * xiP) * Math.cosh(2 * j * etaP);
    eta += a * Math.cos(2 * j * xiP) * Math.sinh(2 * j * etaP);
  });
  return [FALSE_EASTING + K0 * A * eta, K0 * A * xi];
}

function fromUtm(easting, northing) {
  const xi = Number(northing) / (K0 * A);
  const eta = (Number(easting) - FALSE_EASTING) / (K0 * A);
  let xiP = xi;
  let etaP = eta;
  BETA.forEach((b, i) => {
    const j = i + 1;
    xiP -= b * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
    etaP -= b * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
  });
  const chi = Math.asin(Math.sin(xiP) / Math.cosh(etaP));
  let phi = chi;
  DELTA.forEach((d, i) => {
    phi += d * Math.sin(2 * (i + 1) * chi);
  });
  const lam = Math.atan2(Math.sinh(etaP), Math.cos(xiP));
  return [(phi * 180) / Math.PI, ((lam + LON0) * 180) / Math.PI];
}

function inside(poly, lon, lat) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      hit = !hit;
    }
  }
  return hit;
}

function inDubai(lat, lon) {
  return inside(DUBAI_REGION, lon, lat) || inside(HATTA_REGION, lon, lat);
}

function regionOf(lat, lon) {
  if (inside(DUBAI_REGION, lon, lat)) return "dubai";
  if (inside(HATTA_REGION, lon, lat)) return "hatta";
  return null;
}

function squareCode(easting, northing) {
  const col = Math.floor(easting / 100000);
  const row = Math.floor(northing / 100000);
  return COL_LETTERS[col - 1] + ROW_LETTERS[(row + ROW_OFFSET) % 20];
}

function parseMakani(text) {
  if (typeof text === "number" && Number.isInteger(text)) {
    text = String(text).padStart(10, "0");
  }
  if (typeof text !== "string") {
    throw new MakaniError("a Makani number is a string of 10 digits");
  }
  let s = westernDigits(text).trim();
  s = s.replace(/^(makani|مكاني)\s*(no\.?|number|رقم)?\s*:?\s*/i, "");
  s = s.replace(SEPARATORS, "");
  if (!/^\d{10}$/.test(s)) {
    throw new MakaniError("a Makani number has exactly 10 digits, e.g. 26036 71492");
  }
  return [Number(s.slice(0, 5)), Number(s.slice(5))];
}

function formatMakani(text) {
  const [e, n] = parseMakani(text);
  return `${pad5(e)} ${pad5(n)}`;
}

function encode(lat, lon) {
  lat = Number(lat);
  lon = Number(lon);
  if (!(lon >= 54 && lon < 60 && lat >= 24 && lat < 32)) {
    throw new MakaniError("point is outside grid zone 40R (54-60 E, 24-32 N)");
  }
  const [e, n] = toUtm(lat, lon);
  const er = Math.floor(e + 0.5);
  const nr = Math.floor(n + 0.5);
  return `${pad5(er % 100000)} ${pad5(nr % 100000)}`;
}

function buildCandidate(ed, nd, col, row) {
  const e = col * 100000 + ed;
  const n = row * 100000 + nd;
  const [lat, lon] = fromUtm(e, n);
  const sq = squareCode(e, n);
  return {
    makani: `${pad5(ed)} ${pad5(nd)}`,
    lat: round7(lat),
    lon: round7(lon),
    square: sq,
    mgrs: `40R ${sq} ${pad5(ed)} ${pad5(nd)}`,
    easting: e,
    northing: n,
    region: regionOf(lat, lon),
  };
}

function decodeAll(text) {
  const [ed, nd] = parseMakani(text);
  const out = [];
  for (const row of [27, 28]) {
    for (const col of [2, 3, 4]) {
      out.push(buildCandidate(ed, nd, col, row));
    }
  }
  const rank = { dubai: 0, hatta: 1, null: 2 };
  const key = (c) => [
    rank[c.region],
    Math.floor(c.northing / 100000) !== 27 ? 1 : 0,
    Math.floor(c.easting / 100000) !== 3 ? 1 : 0,
  ];
  return out
    .map((c, i) => ({ c, i, k: key(c) }))
    .sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.k[2] - b.k[2] || a.i - b.i)
    .map((x) => x.c);
}

function decode(text) {
  const hits = decodeAll(text).filter((c) => c.region !== null);
  if (!hits.length) {
    throw new MakaniError(`no reading of ${formatMakani(text)} falls inside Dubai`);
  }
  return { ...hits[0], ambiguous: hits.length > 1, candidates: hits };
}

function isValidMakani(text) {
  try {
    return decodeAll(text).some((c) => c.region !== null);
  } catch (e) {
    if (e instanceof MakaniError) return false;
    throw e;
  }
}

function fromMgrs(text) {
  const s = westernDigits(text).replace(/\s+/g, "").toUpperCase();
  const m = /^40R([A-H])([A-V])(\d{5})(\d{5})$/.exec(s);
  if (!m) {
    throw new MakaniError("expected a 1 m MGRS reference in zone 40R, e.g. 40R CN 26036 71492");
  }
  const col = COL_LETTERS.indexOf(m[1]) + 1;
  const rowIdx = ROW_LETTERS.indexOf(m[2]);
  const ed = Number(m[3]);
  const nd = Number(m[4]);
  for (let row = 26; row < 36; row++) {
    if ((row + ROW_OFFSET) % 20 === rowIdx) {
      const c = buildCandidate(ed, nd, col, row);
      if (c.lat >= 24 && c.lat < 32) {
        return { lat: c.lat, lon: c.lon, makani: `${pad5(ed)} ${pad5(nd)}` };
      }
    }
  }
  throw new MakaniError(`square ${m[1]}${m[2]} is not in latitude band R`);
}

// UAE identifier checks. The rules follow https://github.com/taza-ae/uae-validators, where each
// one is listed with its source. A check says a number is well formed, not that it was issued.

function squeeze(raw) {
  return westernDigits(String(raw === null || raw === undefined ? "" : raw))
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u061c]/g, "")
    .replace(/[\s\-\u2010-\u2015\u2212./]/g, "");
}

/** Luhn check (ISO/IEC 7812-1, annex B) over a string of digits. */
function luhnValid(digits) {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

/**
 * UAE IBAN: AE, two check digits, a 3-digit bank code and a 16-digit account (23 characters).
 * The check is ISO 7064 MOD 97-10. Its formula only gives check digits 02 to 98, so 00, 01 and 99
 * are refused although the remainder fits. No official list of bank codes is published, so the
 * code is returned and never judged.
 */
function validateUaeIban(raw) {
  const s = squeeze(raw).toUpperCase().replace(/^IBAN:?/, "");
  if (!/^AE\d{21}$/.test(s)) {
    return { valid: false, normalized: null, bankCode: null, reason: "expected AE followed by 21 digits" };
  }
  const rearranged = s.slice(4) + "1014" + s.slice(2, 4);
  let rem = 0;
  for (const ch of rearranged) {
    rem = (rem * 10 + Number(ch)) % 97;
  }
  const valid = rem === 1 && !["00", "01", "99"].includes(s.slice(2, 4));
  return {
    valid,
    normalized: valid ? s.replace(/(.{4})(?=.)/g, "$1 ") : null,
    bankCode: valid ? s.slice(4, 7) : null,
    reason: valid ? null : "the check digits do not fit (ISO 7064 MOD 97-10)",
  };
}

/**
 * Emirates ID number: 15 digits starting 784, printed 784-XXXX-XXXXXXX-X.
 * The four digits after 784 often match the year of birth, but the issuing authority says they
 * need not. The last digit fits the Luhn formula on most cards; the authority has not published
 * its method and real cards have been reported to fail it. So a Luhn mismatch is reported in
 * `luhn` and does not make the number invalid.
 */
function validateEmiratesId(raw) {
  const d = squeeze(raw);
  const bad = (reason) => ({ valid: false, normalized: null, yearBlock: null, luhn: null, reason });
  if (!/^\d{15}$/.test(d)) return bad("expected 15 digits, printed 784-XXXX-XXXXXXX-X");
  if (/^(\d)\1{14}$/.test(d)) return bad("a filler number, not a card");
  if (!d.startsWith("784")) return bad("an Emirates ID starts with 784");
  return {
    valid: true,
    normalized: `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7, 14)}-${d.slice(14)}`,
    yearBlock: d.slice(3, 7),
    luhn: luhnValid(d),
    reason: null,
  };
}

/**
 * Tax Registration Number of the Federal Tax Authority: 15 digits, the first is 1.
 * The first ten digits are the TIN, whose tenth digit is a Luhn check digit; a VAT registration
 * ends with 03. Both are reported (`luhn`, `vat`) and neither rejects the number here.
 */
function validateUaeTrn(raw) {
  const d = squeeze(raw).replace(/^(?:TRN|TIN)(?:NO|NUMBER)?[:#]?/i, "");
  const bad = (reason) => ({ valid: false, normalized: null, tin: null, vat: null, luhn: null, reason });
  if (!/^\d{15}$/.test(d)) return bad("expected 15 digits");
  if (!d.startsWith("1")) return bad("a TRN starts with 1");
  const tin = d.slice(0, 10);
  return { valid: true, normalized: d, tin, vat: d.endsWith("03"), luhn: luhnValid(tin), reason: null };
}

module.exports = {
  MakaniError,
  DUBAI_REGION,
  HATTA_REGION,
  westernDigits,
  toUtm,
  fromUtm,
  inDubai,
  parseMakani,
  formatMakani,
  encode,
  decodeAll,
  decode,
  isValidMakani,
  fromMgrs,
  validateUaeIban,
  validateEmiratesId,
  validateUaeTrn,
  luhnValid,
};
