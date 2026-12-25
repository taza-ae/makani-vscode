# Changelog

## 1.0.1

- The identifier checks now follow [uae-validators](https://github.com/taza-ae/uae-validators), rule for rule:
  - Emirates ID: a Luhn mismatch is reported and no longer refuses the number, and the four digits after 784 are no
    longer read as a year of birth. Filler numbers (one digit repeated) are refused.
  - TRN: the rule is 15 digits with a first digit of 1, not a start of `100`. The VAT ending and the TIN check digit
    are reported.
  - IBAN: check digits 00, 01 and 99 are refused; the formula never gives them.
- The tests always run the shared test vectors of the [makani](https://github.com/taza-ae/makani) library
  (`test/vectors.json`). Before, that test was skipped when the file was absent, which was always.
- Hovers also work in files not saved yet. New icon.

## 1.0.0

- First release: Makani hover and commands, UAE IBAN, Emirates ID and TRN hovers.
