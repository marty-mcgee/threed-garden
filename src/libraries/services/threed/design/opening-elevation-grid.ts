import type { MeasurementUnits } from '../../project/measurement-units';
import { INCH, roundMetres } from './document';

export const defaultOpeningSnapMetres = roundMetres(6 * INCH);

const incrementsInches = [
  0.25,
  0.5,
  1,
  3,
  6,
  12,
];
const incrementsCentimetres = [
  1,
  5,
  10,
  defaultOpeningSnapMetres * 100,
  25,
  50,
  100,
];

export function formatElevationCoordinate(metres: number, units: MeasurementUnits) {
  const imperial = units === 'imperial';
  const value = imperial ? metres / INCH : metres * 100;
  return Number(value.toFixed(2)) + (imperial ? ' in' : ' cm');
}

function spacingLabel(metres: number, units: MeasurementUnits) {
  if (units === 'imperial' && metres === 0.25 * INCH) return '1/4 in';
  if (units === 'imperial' && metres === 0.5 * INCH) return '1/2 in';
  return formatElevationCoordinate(metres, units);
}

export function openingSnapOptions(units: MeasurementUnits) {
  const imperial = units === 'imperial';
  const options = (imperial ? incrementsInches : incrementsCentimetres).map(increment => {
    const metres = roundMetres(increment * (imperial ? INCH : 0.01));
    return {
      metres,
      label: spacingLabel(metres, units),
    };
  });
  return [
    {
      metres: 0,
      label: 'Off',
    },
    ...options,
  ];
}

/** Draw a readable subset of the snap lattice; the drag still uses the chosen increment. */
export function openingGridSpacing(units: MeasurementUnits, snapMetres: number, pixelsPerMetre: number) {
  const base = snapMetres || (units === 'metric' ? 0.01 : 0.25 * INCH);
  const minimumMultiple = Math.max(1, 14 / (base * pixelsPerMetre));
  let multiple: number;
  if (units === 'metric') {
    const decade = 10 ** Math.floor(Math.log10(minimumMultiple));
    const factor = [1, 2, 5, 10].find(value => value * decade >= minimumMultiple) ?? 10;
    multiple = decade * factor;
  } else {
    multiple = 2 ** Math.ceil(Math.log2(minimumMultiple));
  }
  const metres = roundMetres(base * multiple);
  return {
    metres,
    label: spacingLabel(metres, units),
  };
}
