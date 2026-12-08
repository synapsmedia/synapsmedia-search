/**
 * Ported verbatim (semantics) from @tryghost/sodo-search's search-index.js:
 * splits CJK text into per-character tokens so FlexSearch's default
 * word-boundary tokenizer doesn't treat whole CJK sentences as one token.
 */
export function isCJK(codePoint: number): boolean {
  return (
    (codePoint >= 0x4e00 && codePoint <= 0x9fff) || // CJK Unified Ideographs
    (codePoint >= 0x3040 && codePoint <= 0x30ff) || // Hiragana & Katakana
    (codePoint >= 0xac00 && codePoint <= 0xd7a3) || // Hangul Syllables
    (codePoint >= 0x3400 && codePoint <= 0x4dbf) || // CJK Ext A
    (codePoint >= 0x20000 && codePoint <= 0x2a6df) || // CJK Ext B
    (codePoint >= 0x2a700 && codePoint <= 0x2ebef) || // CJK Ext C-F
    (codePoint >= 0x30000 && codePoint <= 0x323af) || // additional ideographs
    (codePoint >= 0x2ebf0 && codePoint <= 0x2ee5f) || // more extensions
    (codePoint >= 0xf900 && codePoint <= 0xfaff) || // Compatibility Ideographs
    (codePoint >= 0x2f800 && codePoint <= 0x2fa1f) // Supplementary ideographs
  );
}

export function tokenizeCjkByCodePoint(text: string): string[] {
  const result: string[] = [];
  let buffer = '';
  for (const char of text) {
    const codePoint = char.codePointAt(0) ?? 0;
    if (isCJK(codePoint)) {
      if (buffer) {
        result.push(buffer);
        buffer = '';
      }
      result.push(char);
    } else {
      buffer += char;
    }
  }
  if (buffer) result.push(buffer);
  return result;
}
