# Балда

Offline-first, buildless Russian word game for two local players. Deploy the contents of dist/ to any HTTPS static host. No server, tracking or advertisements. The game and dictionary are entirely local after caching. Local storage is per origin and may be erased by browser settings; use JSON export to back up and transfer game records.

Rules: variable rectangular boards 4–12 cells per side, configurable diagonals, per-turn/chess/untimed modes, two cumulative passes lose, surrender, local history and replay. Nouns in normal form, including nouns with plural-only headwords; invalid words reset the attempted move without affecting the board or score.

Run engine tests: node tests/engine.test.cjs.
Dictionary provenance and licence: dist/dictionary-license.txt.
