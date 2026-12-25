"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("../makani-core");

test("Burj Khalifa reference vector matches 26132 87899", () => {
  assert.equal(core.encode(25.1972, 55.2744), "26132 87899");
  const d = core.decode("26132 87899");
  assert.ok(Math.abs(d.lat - 25.1972035) < 2e-7);
  assert.ok(Math.abs(d.lon - 55.2743971) < 2e-7);
  assert.equal(d.mgrs, "40R CN 26132 87899");
  assert.equal(d.region, "dubai");
  assert.equal(d.ambiguous, false);
});

test("Hatta ~100 km collision returns both mainland and Hatta readings", () => {
  for (const code of ["11054 43089", "10000 45000"]) {
    const d = core.decode(code);
    assert.equal(d.ambiguous, true);
    assert.equal(d.candidates.length, 2);
    assert.equal(d.candidates[0].region, "dubai");
    assert.equal(d.candidates[0].square, "CN");
    assert.equal(d.candidates[1].region, "hatta");
    assert.equal(d.candidates[1].square, "DN");
  }
  const hatta = core.fromMgrs("40R DN 11054 43089");
  assert.ok(Math.abs(hatta.lat - 24.8000013) < 2e-7);
  assert.ok(Math.abs(hatta.lon - 56.1200003) < 2e-7);
});

test("Arabic-Indic digits and outside-Dubai rejection", () => {
  const d = core.decode("Makani No. ٢٦٠٣٦ ٧١٤٩٢");
  assert.equal(d.makani, "26036 71492");
  assert.ok(Math.abs(d.lat - 25.0490892) < 2e-7);
  assert.equal(core.isValidMakani("50000 20000"), false);
  assert.throws(() => core.decode("50000 20000"), core.MakaniError);
});

test("UAE IBAN ISO 13616 Mod-97 validator", () => {
  const ok = core.validateUaeIban("AE07 0331 2345 6789 0123 456");
  assert.equal(ok.valid, true);
  assert.equal(ok.bankCode, "033");

  const bad = core.validateUaeIban("AE08 0331 2345 6789 0123 456");
  assert.equal(bad.valid, false);
});

test("UAE Emirates ID Luhn validator and FTA TRN validator", () => {
  // Construct a valid Luhn 15-digit Emirates ID: 784-1990-1234567-?
  const base14 = "78419901234567";
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    let n = Number(base14[13 - i]);
    if (i % 2 === 0) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  const check = (10 - (sum % 10)) % 10;
  const eid = `784-1990-1234567-${check}`;
  const res = core.validateEmiratesId(eid);
  assert.equal(res.valid, true);
  assert.equal(res.birthYear, 1990);

  const wrong = core.validateEmiratesId(`784-1990-1234567-${(check + 1) % 10}`);
  assert.equal(wrong.valid, false);

  assert.equal(core.validateUaeTrn("100012345600003").valid, true);
  assert.equal(core.validateUaeTrn("200012345600003").valid, false);
});

test("Matches all 303 canonical PROJ reference vectors when available", () => {
  const vecPath = process.env.MAKANI_VECTORS_PATH || path.join(__dirname, "vectors.json");
  if (!fs.existsSync(vecPath)) return;
  const vectors = JSON.parse(fs.readFileSync(vecPath, "utf8"));
  for (const row of vectors.encode) {
    assert.equal(core.encode(row.lat, row.lon), row.makani);
  }
  for (const row of vectors.decode) {
    const d = core.decode(row.makani);
    const hit = d.candidates.filter(
      (x) => Math.abs(x.lat - row.lat) <= vectors.tolerance_deg && Math.abs(x.lon - row.lon) <= vectors.tolerance_deg
    );
    assert.ok(hit.length > 0, `no matching candidate for ${row.makani}`);
    assert.equal(hit[0].square, row.square);
    if (row.hatta) assert.equal(hit[0].region, "hatta");
    else assert.equal(hit[0], d.candidates[0]);
  }
  for (const out of vectors.decode_outside) {
    assert.equal(core.isValidMakani(out), false);
  }
});
