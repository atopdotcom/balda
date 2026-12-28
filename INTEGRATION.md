# Balda module

Balda remains a local game. No user-data GitHub synchronization is added.
Existing storage keys and the IndexedDB fallback remain in place. The
module exposes version and non-sensitive status through protocol 1.

The service worker stages the offline bundle and waits for a safe game
boundary before a new release is activated. The first transition from a
legacy worker may activate on reopening. Prior scoped caches are retained
where browser storage permits. Source recovery is managed separately.

Run the CommonJS tests in tests/. Verify existing games and local export
before a production release. Keep the designated master baseline and five
distinct stable source versions under the established policy.

After changing the release marker, run
`node tools/build-bundle-hashes.cjs`. The worker verifies each staged asset
against bundle-hashes.json before activation.
