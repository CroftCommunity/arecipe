// The committed release-signing public key (signed releases D2) — the pin
// source for release-manifest verification. INTERIM TIER: the matching
// private seed lives in a GitHub Actions secret (`ARECIPE_SIGNING_SEED`),
// so "verified" means "signed by protected-branch CI", not the Phase-3
// offline-ceremony guarantee. Rotation path: docs/RELEASE-SIGNING.md.
//
// Installed 2026-12-21. scripts/build.mjs FAILS a signed build whose derived
// pubkey mismatches this one (the test seed of `build:e2e` excepted, by an
// explicit switch), so the secret and this pin can never silently diverge.
// null would mean no key installed.

/** Raw 32-byte Ed25519 public key, hex — or null before first key install. */
export const RELEASE_PUBKEY_HEX: string | null =
  '83d207df7c47b1e4110d05ada2f5b857f7718535daf3d51a071549853e87a124';
