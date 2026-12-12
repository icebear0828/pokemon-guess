/** WCAG 2.x relative luminance and contrast ratio for #RRGGBB colours. */
function linearChannel(value: number): number {
  const s = value / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  const digits = match?.[1];
  if (!digits) {
    throw new Error(`Expected a #RRGGBB colour, got "${hex}"`);
  }
  const n = Number.parseInt(digits, 16);
  const r = linearChannel((n >> 16) & 0xff);
  const g = linearChannel((n >> 8) & 0xff);
  const b = linearChannel(n & 0xff);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const [hi, lo] = a >= b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}
