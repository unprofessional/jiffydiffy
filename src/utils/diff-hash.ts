// src/utils/diff-hash.ts
// Stable hashing for diff results using Web Crypto.
// The output is a lowercase hex SHA-256.
import type { DiffResult } from "../types/diff";

/**
 * Bump when the serialized shape changes so fingerprints from an older
 * scheme can never collide with (or masquerade as) current ones.
 * v1 hashed `ln.t`/`ln.s`, which do not exist on the wire format, so it was
 * blind to line ops and content.
 */
export const DIFF_HASH_VERSION = 2;

function toHex(buf: ArrayBuffer): string {
  const v = new Uint8Array(buf);
  let out = "";
  for (let i = 0; i < v.length; i++) out += v[i].toString(16).padStart(2, "0");
  return out;
}

/** Canonicalize plain objects: sort keys deeply */
export function canonicalize(v: unknown): unknown {
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map(canonicalize);
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(v as Record<string, unknown>).sort()) {
    out[k] = canonicalize((v as Record<string, unknown>)[k]);
  }
  return out;
}

/** Stable, minimal serialization of everything that affects the rendered diff. */
export function stableSerialize(
  diff: Pick<DiffResult, "hunks"> | null | undefined,
  options?: Record<string, unknown>,
): string {
  const hunks = Array.isArray(diff?.hunks) ? diff!.hunks : [];
  return JSON.stringify({
    v: DIFF_HASH_VERSION,
    o: options ? canonicalize(options) : {},
    h: hunks.map((h) => ({
      a: [h.a_start, h.a_lines],
      b: [h.b_start, h.b_lines],
      // Wire format from Rust serde is { op, text, b_text? }. b_text joins the
      // tuple only when present, so hashes of older entries are unchanged.
      l: Array.isArray(h.lines)
        ? h.lines.map((ln) => (ln.b_text === undefined ? [ln.op, ln.text] : [ln.op, ln.text, ln.b_text]))
        : [],
    })),
  });
}

async function sha256(message: string): Promise<string> {
  if (!globalThis.crypto?.subtle?.digest) {
    throw new Error("Web Crypto API not available for hashing");
  }
  const data = new TextEncoder().encode(message);
  return toHex(await crypto.subtle.digest("SHA-256", data));
}

/** Public API: produce a stable fingerprint for this diff output. */
export async function makeDiffHash(
  diff: Pick<DiffResult, "hunks"> | null | undefined,
  options?: Record<string, unknown>,
): Promise<string> {
  return sha256(stableSerialize(diff, options));
}
