import { exportCapture } from './capture-media';

const [directory, ...extra] = process.argv.slice(2);
if (!directory || extra.length) {
  console.error('Usage: npm run capture:convert -- <capture-directory>');
  process.exitCode = 1;
} else {
  exportCapture(directory).then(({ width, height, seconds }) => {
    console.log('Exported demo.mp4 and poster.webp to ' + directory + ' (' + width + '?' + height
      + ', ' + seconds.toFixed(2) + ' s)');
  }).catch(error => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
