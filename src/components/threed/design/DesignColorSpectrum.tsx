'use client';

import { useState, type PointerEvent } from 'react';

interface SpectrumColor {
  hue: number;
  saturation: number;
  brightness: number;
}

function spectrumFromHex(hex: string, previous?: SpectrumColor): SpectrumColor {
  const red = parseInt(hex.slice(1, 3), 16) / 255;
  const green = parseInt(hex.slice(3, 5), 16) / 255;
  const blue = parseInt(hex.slice(5, 7), 16) / 255;
  const high = Math.max(red, green, blue);
  const chroma = high - Math.min(red, green, blue);
  let hue = previous?.hue ?? 0;
  if (chroma > 0) {
    let sector: number;
    if (high === red) sector = (green - blue) / chroma;
    else if (high === green) sector = 2 + (blue - red) / chroma;
    else sector = 4 + (red - green) / chroma;
    hue = (sector * 60 + 360) % 360;
  }
  return {
    hue,
    saturation: high ? chroma / high : previous?.saturation ?? 0,
    brightness: high,
  };
}

function hexFromSpectrum({ hue, saturation, brightness }: SpectrumColor) {
  const sector = (hue % 360) / 60;
  const fraction = sector - Math.floor(sector);
  const low = brightness * (1 - saturation);
  const rising = low + (brightness - low) * fraction;
  const falling = brightness - (brightness - low) * fraction;
  const sectors = [
    [brightness, rising, low],
    [falling, brightness, low],
    [low, brightness, rising],
    [low, falling, brightness],
    [rising, low, brightness],
    [brightness, low, falling],
  ];
  return '#' + sectors[Math.floor(sector)].map(channel => Math.round(channel * 255).toString(16).padStart(2, '0')).join('');
}

const spectrumBackground = 'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)';
const hueBackground = 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)';

export function DesignColorSpectrum({ color, onChange }: {
  color: string;
  onChange: (hex: string) => void;
}) {
  const [selection, setSelection] = useState(() => ({
    hex: color,
    spectrum: spectrumFromHex(color),
  }));
  const { spectrum } = selection;
  // Hex cannot encode the hue of a gray or the saturation of black. Keep those
  // coordinates while editing, and only convert again for an external swatch or hex change.
  if (color !== selection.hex) {
    setSelection({
      hex: color,
      spectrum: spectrumFromHex(color, spectrum),
    });
  }

  function update(next: SpectrumColor) {
    const hex = hexFromSpectrum(next);
    setSelection({
      hex,
      spectrum: next,
    });
    onChange(hex);
  }

  function pick(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    update({
      hue: spectrum.hue,
      saturation: Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)),
      brightness: Math.min(1, Math.max(0, 1 - (event.clientY - bounds.top) / bounds.height)),
    });
  }

  return <div className="space-y-2">
    <div role="group" aria-label="Color spectrum" className="relative h-[clamp(5rem,15dvh,8rem)] w-full touch-none select-none overflow-hidden rounded-md border border-border/70 cursor-crosshair"
      style={{
        backgroundColor: `hsl(${spectrum.hue} 100% 50%)`,
        backgroundImage: spectrumBackground,
      }}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        pick(event);
      }}
      onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) pick(event); }}
      onPointerUp={event => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        pick(event);
        event.currentTarget.releasePointerCapture(event.pointerId);
      }}>
      <span aria-hidden="true" className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_black]"
        style={{
          left: `${spectrum.saturation * 100}%`,
          top: `${(1 - spectrum.brightness) * 100}%`,
          backgroundColor: color,
        }} />
    </div>
    <label className="flex items-center gap-2 text-xs">
      <span>Hue</span>
      <input aria-label="Hue" type="range" min={0} max={360} value={Math.round(spectrum.hue)}
        aria-valuetext={Math.round(spectrum.hue) + ' degrees'}
        className="h-3 min-w-0 flex-1 cursor-pointer appearance-none rounded-full border border-border focus-visible:outline-ring [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-transparent [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_black] [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-transparent [&::-moz-range-thumb]:shadow-[0_0_0_1px_black]"
        style={{ backgroundImage: hueBackground }} onChange={event => update({ ...spectrum, hue: event.target.valueAsNumber })} />
      <span className="w-8 text-right tabular-nums text-muted-foreground">{Math.round(spectrum.hue)}°</span>
    </label>
    <div className="grid grid-cols-2 gap-4">
      {(['saturation', 'brightness'] as const).map(channel => {
        const label = channel === 'saturation' ? 'Saturation' : 'Brightness';
        const percent = Math.round(spectrum[channel] * 100);
        return <label key={channel} className="grid gap-1 text-xs">
          <span className="flex justify-between gap-1">{label}<span className="tabular-nums text-muted-foreground">{percent}%</span></span>
          <input aria-label={label} type="range" min={0} max={100} value={percent} aria-valuetext={percent + '%'}
            className="w-full min-w-0 cursor-pointer accent-primary focus-visible:outline-ring"
            onChange={event => update({ ...spectrum, [channel]: event.target.valueAsNumber / 100 })} />
        </label>;
      })}
    </div>
  </div>;
}
