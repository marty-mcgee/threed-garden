const characterNumberFormat = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 4,
  roundingMode: 'trunc',
  useGrouping: false,
});

export function formatCharacterNumber(value: number | string): string {
  const text = String(value);
  // Keep trailing zeros while typing so decimals such as 1.0001 can be entered.
  if (/^-?(?:\d*\.\d+|\d+\.?)$/.test(text)) {
    return text.replace(/(\.\d{4})\d+$/, '$1');
  }
  const number = Number(text);
  if (!text.trim() || !Number.isFinite(number)) return text;
  const compact = characterNumberFormat.format(number);
  return compact === '-0' ? '0' : compact;
}
