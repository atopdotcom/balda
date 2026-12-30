# Балда

Offline-first, buildless Russian word game for two local players or one player against the computer. Deploy the contents of docs/ to any HTTPS static host. No server, tracking or advertisements. The game and dictionary are entirely local after caching. Local storage is per origin and may be erased by browser settings; use JSON export to back up and transfer game records.

Rules: variable rectangular boards 4–12 cells per side, configurable diagonals, per-turn/chess/untimed modes, two consecutive passes by the same player lose, surrender, local history and replay. Nouns in nominative singular, including plural-only nouns; optional full adjectives in nominative singular of any gender and dictionary adverbs; invalid words reset the attempted move without affecting the board or score.

Choose a saved player in the setup dropdown or enter a new name. Names are matched locally without case or extra whitespace; the existing Ira aliases share a profile. New completed human-versus-human games update Elo from 1200 with K=32. Earlier games and computer games do not affect Elo. Ratings are derived from the saved game history and appear in setup, player cards and statistics.

Repeating a word shows a yellow warning and plays the existing warning sound when sound is enabled. The next tap dismisses the attempted word without changing the board, score or turn.

Run engine tests: node tests/engine.test.cjs.
Dictionary provenance and licence: docs/dictionaries/dictionary-license.txt.

## GitHub Pages

In repository Settings → Pages select Deploy from a branch, branch main, folder /docs. The app works under the repository subpath and uses a local dictionary and service worker. No ChatGPT or GitHub login is needed to play.

History and statistics are device-local and are not included in this repository.

Dictionary generation: install pymorphy3==2.0.6 and pymorphy3-dicts-ru==2.4.417150.4580142, then run python tools/build_optional_dictionaries.py.

Reusable dictionaries and the full Russian Wiktionary glossary are in [docs/dictionaries](docs/dictionaries/README.md).

Computer play and unlimited hints with per-player per-game counters are available in noun-only mode. The exact longest legal current move is found by a lazy noun trie in a Web Worker, with no difficulty levels or lookahead.
