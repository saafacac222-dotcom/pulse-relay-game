// Deterministic seedable PRNG (Mulberry32) + shareable Match Seed helpers.
// Used identically in browser gameplay, ghost replay racing, and Node unit tests.

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * FNV-1a 32-bit hash mapping any Match Seed string into an unsigned 32-bit seed.
 */
export function hashSeed(seedString) {
  const clean = String(seedString || "PR-2027-DEMO").trim().toUpperCase();
  let h = 0x811c9dc5;
  for (let i = 0; i < clean.length; i += 1) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Create a fast deterministic Mulberry32 generator returning floats in [0, 1).
 */
export function createRng(seedString) {
  let state = hashSeed(seedString) || 1;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) {
      return min + (max - min) * this.next();
    },
    int(min, maxInclusive) {
      return Math.floor(this.range(min, maxInclusive + 1));
    },
  };
}

/**
 * Generate a compact booth-friendly Match Seed like "PR-K9Q4-X2M7".
 */
export function generateMatchSeed() {
  const bytes = new Uint8Array(8);
  if (globalThis.crypto && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 8; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let s = "PR-";
  for (let i = 0; i < 8; i += 1) {
    if (i === 4) s += "-";
    s += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return s;
}

/**
 * Sanitize an incoming URL ?seed= value to safe uppercase ASCII.
 */
export function sanitizeSeed(raw) {
  const cleaned = String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 20);
  return cleaned.length >= 3 ? cleaned : null;
}

/**
 * Sanitize a booth player tag (max 12 chars, alphanumeric + underscore/hyphen).
 */
export function sanitizePlayerTag(raw) {
  const cleaned = String(raw || "GUEST")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 12);
  return cleaned || "GUEST";
}
