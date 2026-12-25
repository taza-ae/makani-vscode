# Dubai Makani & UAE Validators (VS Code / Open VSX)

Offline hover decoder and command palette toolkit for developers working with UAE and Dubai data inside VS Code, Cursor, Windsurf, and VSCodium.

## Features

- **Offline Dubai Makani Hover & Commands:** Hover over any 10-digit Makani code (Western `26132 87899` or Arabic-Indic `٢٦٠٣٦ ٧١٤٩٢`) to see WGS 84 coordinates, MGRS Zone 40R reference, and automatic **Hatta ~100 km collision detection** (`CN` vs `DN`).
- **Encode Coordinates to Makani:** Run `Taza: Encode WGS 84 Coordinates to Makani` from the Command Palette.
- **UAE IBAN Validator:** Hover over any `AE` IBAN to verify the ISO 13616 Mod-97 checksum and inspect the 3-digit bank code.
- **UAE Emirates ID Validator:** Hover over any `784-YYYY-NNNNNNN-C` identifier to verify format and Luhn check digit.
- **UAE FTA TRN Validator:** Verify 15-digit UAE Tax Registration Numbers starting with `100`.
- **Zero Telemetry:** 100% offline math, zero network calls, zero external dependencies.

## Open Data & Companion Packages

Maintained by **Taza** (`info@taza.ae`):

- [Taza Open Data Portal](https://taza.ae/open-data/)
- [Taza Dubai Property Map](https://taza.ae/)
- [Canonical Makani Repository](https://github.com/taza-ae/makani)

## License

MIT — Copyright (c) 2026 Taza (<https://taza.ae/>).
