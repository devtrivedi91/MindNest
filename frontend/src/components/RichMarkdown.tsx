import Markdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface RichMarkdownProps {
  children: string;
}

function transformMarkdownUrl(url: string, key: string, node: { tagName: string }) {
  if (
    key === 'src' &&
    node.tagName === 'img' &&
    /^data:image\/(?:svg\+xml|png|jpe?g|webp);base64,[a-z\d+/]+=*$/i.test(url)
  ) {
    return url;
  }
  return defaultUrlTransform(url);
}

export function RichMarkdown({ children }: RichMarkdownProps) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      urlTransform={transformMarkdownUrl}
      components={{
        img: ({ src, alt, title }) => {
          if (!src) return null;
          const caption = title || alt;
          return (
            <figure className="markdown-figure">
              <img src={src} alt={alt ?? ''} loading="lazy" decoding="async" />
              {caption && <figcaption>{caption}</figcaption>}
            </figure>
          );
        },
        a: ({ href, children: linkChildren, ...props }) => (
          <a
            {...props}
            href={href}
            target={href?.startsWith('http') ? '_blank' : undefined}
            rel={href?.startsWith('http') ? 'noopener noreferrer' : undefined}
          >
            {linkChildren}
          </a>
        ),
      }}
    >
      {children}
    </Markdown>
  );
}
