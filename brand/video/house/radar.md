Copycat radar (/radar, commit d54449d).

New tokens launch on Robinhood Chain through Pons all day, and copycats reuse a real project's logo or name. /radar
checks every new Pons launch within minutes and gives each launch one call:
- Official: the X account or site it lists shows its contract.
- Borrowed logo: its logo is a Hub brand's X picture, or the picture of the X account it lists while that account shows a different contract.
- Copycat: the same logo as an earlier launch from another wallet, or a Hub brand's name while that brand's own contract is live.
- Not confirmed: everything else.
The page has Flagged, Official and All tabs and the last day's counts. It shows no prices.

Figures (source: the radar's logo test in tests/radar.test.ts, commit d54449d): logos are compared by a 64-bit
difference hash. Re-saved and resized copies of one logo stayed within 7 bits; different launch logos started at 11 bits.
The threshold is 8 bits.
Screens: none recorded yet.
