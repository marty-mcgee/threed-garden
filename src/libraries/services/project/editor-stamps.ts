import type { project } from '@/libraries/schema/project';

const calibrationKeys = [
  'originLatitude',
  'originLongitude',
  'originAltitude',
  'headingDegrees',
  'metersPerSceneUnit',
  'calibrationPointALocalX',
  'calibrationPointALocalZ',
  'calibrationPointALatitude',
  'calibrationPointALongitude',
  'calibrationPointBLocalX',
  'calibrationPointBLocalZ',
  'calibrationPointBLatitude',
  'calibrationPointBLongitude',
] as const;

/** Preserve the stored decimal strings, including the original precision and unset survey points. */
export function projectCalibrationStamp(saved: Pick<typeof project.$inferSelect, typeof calibrationKeys[number]>) {
  return Object.fromEntries(calibrationKeys.map(key => [key, saved[key] ?? null]));
}
