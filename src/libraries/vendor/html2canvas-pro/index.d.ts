// html2canvas-pro 2.7.1, MIT. Local subset of the renderer's public options.
// index.js is the npm ESM distribution minified with esbuild, retaining legal comments.
export default function render(element: HTMLElement, options: {
  scale: number;
  width: number;
  height: number;
  x: number;
  y: number;
  useCORS: boolean;
  logging: boolean;
  signal: AbortSignal;
  onclone: (document: Document, clone: HTMLElement) => void;
}): Promise<HTMLCanvasElement>;
