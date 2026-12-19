# Reusable Russian dictionaries

These files are independent of Balda's rules and can be reused in other applications.

## Full explanatory dictionary
`definitions/manifest.json` describes all shards and the source snapshot.
All Russian-language articles in the Wiktionary extraction are indexed regardless
of part of speech, spelling, or game eligibility. The data preserves headwords,
part-of-speech codes and available glosses, not the complete original wiki markup,
translations, etymology, or all declension tables. Article forms without glosses are
also indexed. Singular nominative adjective aliases provide direct access to headword definitions.
`definitions/00.json.gz` through `63.json.gz` are gzip-compressed UTF-8 JSON objects:
each normalized lookup key maps to an array of groups `[headword, partOfSpeech, ...glosses]`.
Keys are lowercased, trimmed, and have combining stress marks removed.
Shards use FNV-1a of the normalized key with ё folded to е, modulo 64; the individual keys still preserve ё.

In a browser, load `lookup.js` and use:
```js
const dictionary = new RussianDictionary();
const results = await dictionary.lookup("красная");
```
The constructor also accepts an explicit definitions directory URL and options
`{version: "", cacheSize: 8}`. No Balda code, API key, or remote dictionary API is required. The reader bundles fflate 0.8.2 (MIT license) as a fallback for browsers without native gzip decompression. The license is included in lookup.js.
Source and licensing: `definitions/LICENSE.txt`.

## Game validation wordlists (OpenCorpora)
- `dictionary.js` assigns `window.BALDA_WORDS` (nouns, including plural-only words).
- `adjectives.js` assigns `window.BALDA_ADJECTIVES` (singular nominative, all genders).
- `adverbs.js` assigns `window.BALDA_ADVERBS` (headwords).

Each file is a standalone JavaScript assignment containing a JSON array, easily
read by another browser app or parsed in another language.
See `dictionary-license.txt`. These lists are not used to filter explanatory dictionary data.
