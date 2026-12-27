/**
 * Makes Chromium render WebGL without a graphics card. Every computer then
 * calculates the same picture, whatever its graphics card would make of it.
 */
export const softwareRendering = [
  "--use-gl=angle",
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
  "--ignore-gpu-blocklist",
];
