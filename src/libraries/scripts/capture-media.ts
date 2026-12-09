import { execFile } from 'node:child_process';
import { mkdtemp, rename, rmdir, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const execute = promisify(execFile);

export async function exportCapture(path: string) {
  const directory = resolve(path);
  const ffmpeg = process.env.THREED_FFMPEG_PATH || 'ffmpeg';
  const ffprobe = process.env.THREED_FFPROBE_PATH || 'ffprobe';
  const options = { timeout: 120_000, windowsHide: true, cwd: directory };
  const staging = await mkdtemp(join(directory, '.export-'));
  const movie = join(staging, 'demo.mp4');
  const poster = join(staging, 'poster.webp');

  try {
    await execute(ffmpeg, [
      '-nostdin', '-hide_banner', '-loglevel', 'error',
      '-i', 'capture.webm', '-an', '-c:v', 'libx264', '-crf', '19',
      '-pix_fmt', 'yuv420p', '-movflags', '+faststart', movie,
    ], options);
    await execute(ffmpeg, [
      '-nostdin', '-hide_banner', '-loglevel', 'error',
      '-i', '02-scene.png', '-frames:v', '1', '-c:v', 'libwebp', '-quality', '88', poster,
    ], options);

    const { stdout: movieInfo } = await execute(ffprobe, [
      '-v', 'error', '-select_streams', 'v:0', '-show_entries',
      'stream=codec_name,width,height:format=duration', '-of', 'json', movie,
    ], options);
    const probe = JSON.parse(movieInfo);
    const stream = probe.streams?.[0];
    const seconds = Number(probe.format?.duration);
    if (stream?.codec_name !== 'h264' || !(stream.width > 0 && stream.height > 0)
      || !Number.isFinite(seconds) || seconds <= 0) {
      throw new Error('FFprobe did not confirm a valid H.264 video.');
    }

    const { stdout: posterInfo } = await execute(ffprobe, [
      '-v', 'error', '-select_streams', 'v:0', '-show_entries',
      'stream=codec_name,width,height', '-of', 'json', poster,
    ], options);
    const posterStream = JSON.parse(posterInfo).streams?.[0];
    if (posterStream?.codec_name !== 'webp' || !(posterStream.width > 0 && posterStream.height > 0)) {
      throw new Error('FFprobe did not confirm a valid WebP poster.');
    }

    await rename(movie, join(directory, 'demo.mp4'));
    await rename(poster, join(directory, 'poster.webp'));
    return { width: Number(stream.width), height: Number(stream.height), seconds };
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
      throw new Error('Install FFmpeg and FFprobe or set THREED_FFMPEG_PATH and THREED_FFPROBE_PATH.', { cause: error });
    }
    throw error;
  } finally {
    await Promise.allSettled([unlink(movie), unlink(poster)]);
    await rmdir(staging);
  }
}
