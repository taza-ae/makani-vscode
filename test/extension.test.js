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

test("UAE IBAN: MOD 97-10, and the check digits that are never issued", () => {
  const ok = core.validateUaeIban("AE07 0331 2345 6789 0123 456"); // the example in Swift's IBAN registry
  assert.equal(ok.valid, true);
  assert.equal(ok.bankCode, "033");
  assert.equal(ok.normalized, "AE07 0331 2345 6789 0123 456");
  assert.equal(core.validateUaeIban("IBAN: AE07-0331-2345-6789-0123-456").valid, true);

  assert.equal(core.validateUaeIban("AE08 0331 2345 6789 0123 456").valid, false);
  assert.equal(core.validateUaeIban("GB82 WEST 1234 5698 7654 32").valid, false);

  // 00, 01 and 99 can leave the right remainder, but the formula 98 - (n mod 97) never gives them.
  let found = 0;
  for (let acct = 0; acct < 400 && found < 3; acct++) {
    const body = "033" + String(acct).padStart(16, "0");
    for (const cd of ["00", "01", "99"]) {
      let rem = 0;
      for (const ch of body + "1014" + cd) rem = (rem * 10 + Number(ch)) % 97;
      if (rem === 1) {
        found++;
        assert.equal(core.validateUaeIban("AE" + cd + body).valid, false, "AE" + cd + body);
      }
    }
  }
  assert.ok(found > 0, "no remainder-1 case with check digits 00, 01 or 99 was found");
});

test("Emirates ID: 15 digits starting 784; Luhn is reported, not required", () => {
  const body = "78419901234567";
  let check = 0;
  while (!core.luhnValid(body + check)) check++;
  const good = core.validateEmiratesId(`784-1990-1234567-${check}`);
  assert.equal(good.valid, true);
  assert.equal(good.luhn, true);
  assert.equal(good.yearBlock, "1990");
  assert.equal(good.normalized, `784-1990-1234567-${check}`);

  // A Luhn mismatch does not make the number invalid: real cards have been reported to fail it.
  const off = core.validateEmiratesId(`784-1990-1234567-${(check + 1) % 10}`);
  assert.equal(off.valid, true);
  assert.equal(off.luhn, false);

  // The four digits after 784 need not be a year.
  assert.equal(core.validateEmiratesId("784-0000-1234567-1").valid, true);

  assert.equal(core.validateEmiratesId("785-1990-1234567-1").valid, false);
  assert.equal(core.validateEmiratesId("784-1990-123456-1").valid, false);
  assert.equal(core.validateEmiratesId("111111111111111").valid, false);
  assert.equal(core.validateEmiratesId("٧٨٤-١٩٩٠-١٢٣٤٥٦٧-" + check).valid, true);
});

test("TRN: 15 digits starting with 1; VAT ending and TIN check digit are reported", () => {
  const vat = core.validateUaeTrn("100012345300003");
  assert.equal(vat.valid, true);
  assert.equal(vat.tin, "1000123453");
  assert.equal(vat.vat, true);
  assert.equal(vat.luhn, true);

  // A TRN need not start with 100: the rule is a first digit of 1.
  assert.equal(core.validateUaeTrn("104012345600003").valid, true);
  assert.equal(core.validateUaeTrn("TRN: 100-0123-4530-0003").valid, true);

  const mistyped = core.validateUaeTrn("100012345400003");
  assert.equal(mistyped.valid, true);
  assert.equal(mistyped.luhn, false);
  assert.equal(core.validateUaeTrn("100012345300001").vat, false);

  assert.equal(core.validateUaeTrn("200012345300003").valid, false);
  assert.equal(core.validateUaeTrn("10001234530000").valid, false);
});

test("the shared test vectors of the makani library", () => {
  const vectors = JSON.parse(fs.readFileSync(path.join(__dirname, "vectors.json"), "utf8"));
  assert.ok(vectors.encode.length >= 300 && vectors.decode.length >= 300);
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
  for (const c of vectors.decode_ambiguous) {
    const d = core.decode(c.makani);
    assert.equal(d.ambiguous, true);
    assert.deepEqual(d.candidates.map((x) => x.square), c.squares);
  }
  for (const out of vectors.decode_outside) {
    assert.equal(core.isValidMakani(out), false);
    assert.throws(() => core.decode(out), core.MakaniError);
  }
  for (const c of vectors.parse) {
    if (c.out === null) assert.throws(() => core.formatMakani(c.in), core.MakaniError);
    else assert.equal(core.formatMakani(c.in), c.out);
  }
  for (const c of vectors.mgrs) {
    assert.equal(core.fromMgrs(c.in).makani, c.makani);
  }
});
