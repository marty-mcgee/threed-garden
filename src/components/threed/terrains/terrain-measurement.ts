export const formatTerrainMeasurement = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 4,
  roundingMode: 'trunc',
  useGrouping: false,
}).format;
