import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { LearnMultimediaVideo } from './LearnMultimediaVideo';

// Reserve the native proportions while these linked screenshots load.
const captureSizes = new Map<string, [number, number]>([
  ['/learn/screenshots/design-generate-estimate.png', [1024, 606]],
  ['/learn/screenshots/design-material-library.png', [768, 540]],
  ['/learn/screenshots/design-cost-dashboard.png', [1024, 882]],
  ['/learn/screenshots/design-revision-reports.png', [1024, 882]],
  ['/learn/screenshots/design-landscape-estimates.png', [1024, 882]],
]);

/** Allow ordinary web/relative links; HTML, executable URLs and embedded data are not guide content. */
export function safeLearnUrl(url: string, key = 'href'): string | undefined {
  const value = url.trim();
  if (!value || /[\u0000-\u0020\u007f\\]/.test(value) || value.startsWith('//')) return undefined;
  const scheme = /^([a-z][a-z\d+.-]*):/i.exec(value)?.[1].toLowerCase();
  if (scheme && scheme !== 'https' && scheme !== 'http' && !(scheme === 'mailto' && key === 'href')) return undefined;
  return value;
}

/** Shared by the public reader and Admin preview. Raw HTML is skipped, never executed. */
export function LearnMarkdown({ content }: { content: string }) {
  return <div className="min-w-0 space-y-4 break-words text-sm leading-7 [&_h1]:mt-8 [&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:mt-7 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mt-6 [&_h3]:text-lg [&_h3]:font-semibold [&_h4]:font-semibold [&_h5]:font-semibold [&_h6]:font-semibold [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6 [&_li>ul]:mt-2 [&_li>ol]:mt-2 [&_blockquote]:border-l-4 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground [&_hr]:border-border [&_code]:rounded [&_code]:bg-muted/50 [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-xs [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:bg-muted/30 [&_pre]:p-4 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_a]:underline [&_a]:underline-offset-4 [&_img]:max-h-[36rem] [&_img]:max-w-full [&_img]:rounded-lg">
    <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml urlTransform={safeLearnUrl} components={{
      table: ({ children }) => <div className="max-w-full overflow-x-auto rounded-lg border"><table className="w-full border-collapse text-left [&_th]:border-b [&_th]:bg-muted/30 [&_th]:px-3 [&_th]:py-2 [&_td]:border-b [&_td]:px-3 [&_td]:py-2">{children}</table></div>,
      a: ({ href, children, title, node }) => {
        // Only a single labeled Learn poster can opt into inline playback.
        const [poster] = node?.children ?? [];
        if (href && node?.children.length === 1 && poster?.type === 'element' && poster.tagName === 'img') {
          const { src, alt } = poster.properties;
          if (typeof src === 'string' && /^\/learn\/videos\/[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/.test(src)
            && typeof alt === 'string' && alt.trim()) {
            const mediaId = Number(/^\/api\/multimedia\/playback\/media\?mediaId=([1-9]\d*)$/.exec(href)?.[1]);
            if (Number.isInteger(mediaId) && mediaId <= 2_147_483_647) {
              return <LearnMultimediaVideo mediaId={mediaId} poster={src} label={alt} />;
            }
            if (href === src.replace(/\.webp$/, '.mp4')) {
              return <video src={href} poster={src} aria-label={alt} controls playsInline preload="none" className="aspect-video w-full rounded-lg bg-black">
                <a href={href}>Open video</a>
              </video>;
            }
          }
        }
        return href ? <a href={href} title={title} rel="noopener noreferrer">{children}</a> : <span>{children}</span>;
      },
      img: ({ src, alt, title }) => {
        if (typeof src !== 'string' || !src) return <span>{alt}</span>;
        const size = captureSizes.get(src);
        return <img src={src} alt={alt ?? ''} title={title} loading="lazy" decoding="async"
          width={size?.[0]} height={size?.[1]} className={size ? 'h-auto w-auto object-contain' : undefined} />;
      },
    }}>{content}</ReactMarkdown>
  </div>;
}
