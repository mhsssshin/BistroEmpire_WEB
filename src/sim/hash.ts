// Stable state hash for determinism tests (ARCHITECTURE §9). Canonical: object keys sorted, -0 folded to 0,
// non-finite numbers tagged. Same value ⇒ same hash within one runtime.

function canon(v: unknown, out: string[]): void {
  if (v === null || v === undefined) { out.push(v === null ? 'n' : 'u'); return; }
  switch (typeof v) {
    case 'number': out.push(Number.isFinite(v) ? 'd' + (Object.is(v, -0) ? '0' : String(v)) : 'x' + String(v)); return;
    case 'string': out.push('s' + v.length + ':' + v); return;
    case 'boolean': out.push(v ? 'T' : 'F'); return;
    case 'object': {
      if (Array.isArray(v)) { out.push('['); for (const e of v) canon(e, out); out.push(']'); return; }
      const o = v as Record<string, unknown>;
      out.push('{');
      for (const k of Object.keys(o).sort()) { if (o[k] === undefined) continue; out.push(k + '='); canon(o[k], out); }
      out.push('}');
      return;
    }
    default: out.push('?');
  }
}

/** Canonical string form (exposed for debugging hash mismatches). */
export function canonical(v: unknown): string { const out: string[] = []; canon(v, out); return out.join(','); }

/** 32-bit FNV-1a of the canonical form, as 8 hex chars. */
export function hashState(v: unknown): string {
  const s = canonical(v);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
