import type { Texture } from 'three';
import { inverse, mat3, texture, vec4 } from 'three/tsl';

// The WebGPU renderer applies ACES to its entire output buffer. Convert the
// display-referred photograph to the input of that pass so its sRGB colors
// survive alongside the lit models. Coefficients match Three's ACESFilmic fit.
export function groundPhotoColor(map: Texture, exposure: number) {
  const sample = texture(map);
  const inputMatrix = mat3(0.59719, 0.35458, 0.04823, 0.07600, 0.90834, 0.01566, 0.02840, 0.13383, 0.83777);
  const outputMatrix = mat3(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602);
  const display = inverse(outputMatrix).mul(sample.rgb);
  // Positive root of Three's rational RRT/ODT curve, solved per channel.
  const a = display.mul(-0.983729).add(1);
  const b = display.mul(-0.432951).add(0.0245786);
  const c = display.mul(0.238081).add(0.000090537);
  const linear = b.mul(b).add(a.mul(c).mul(4)).sqrt().sub(b).div(a.mul(2));
  return vec4(inverse(inputMatrix).mul(linear).mul(0.6).div(exposure), sample.a);
}
