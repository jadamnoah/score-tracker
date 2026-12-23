/** Pick a stripe color that stays visible on both light paper and dark scoreboards. */

const FALLBACK = "#C6A15B";

export function normalizeHex(input) {
  if (!input) return "";
  let hex = String(input).trim().replace(/^#/, "");
  if (hex.length === 3) {
    hex = hex.split("").map((c) => c + c).join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return "";
  return `#${hex.toUpperCase()}`;
}

function channel(hex, index) {
  return parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
}

function linearize(value) {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex) {
  const normalized = normalizeHex(hex);
  if (!normalized) return 0;
  const r = linearize(channel(normalized, 0));
  const g = linearize(channel(normalized, 1));
  const b = linearize(channel(normalized, 2));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function accentHex(color, alternate) {
  const primary = normalizeHex(color);
  const second = normalizeHex(alternate);
  const usable = (hex) => hex && luminance(hex) > 0.08 && luminance(hex) < 0.82;
  if (usable(primary)) return primary;
  if (usable(second)) return second;
  if (primary && luminance(primary) >= 0.08 && luminance(primary) <= 0.92) return primary;
  return FALLBACK;
}
