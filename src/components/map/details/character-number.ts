const characterNumberFormat = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 4,
  roundingMode: 'trunc',
  useGrouping: false,
});

export function formatCharacterNumber(value: number | string): string {
  const text = String(value);
  const number = Number(text);
  if (!text.trim() || !Number.isFinite(number)) return text;
  const compact = characterNumberFormat.format(number);
  return compact === '-0' ? '0' : compact;
}
