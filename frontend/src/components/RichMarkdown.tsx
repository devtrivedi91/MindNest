import { Children, isValidElement, useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import Markdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';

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

const LANGUAGE_LABELS: Record<string, string> = {
  bash: 'Shell',
  c: 'C',
  cpp: 'C++',
  cs: 'C#',
  css: 'CSS',
  go: 'Go',
  html: 'HTML',
  java: 'Java',
  js: 'JavaScript',
  json: 'JSON',
  jsx: 'JSX',
  md: 'Markdown',
  py: 'Python',
  python: 'Python',
  rb: 'Ruby',
  rust: 'Rust',
  sh: 'Shell',
  sql: 'SQL',
  ts: 'TypeScript',
  tsx: 'TSX',
  txt: 'Text',
  yml: 'YAML',
  yaml: 'YAML',
};

function plainText(children: ReactNode): string {
  if (typeof children === 'string' || typeof children === 'number') {
    return String(children);
  }
  if (Array.isArray(children)) return children.map(plainText).join('');
  return '';
}

function CodeBlock({
  children,
  language,
}: {
  children: ReactNode;
  language?: string;
}) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const code = plainText(children).replace(/\n$/, '');
  const normalizedLanguage = language?.toLowerCase();
  const label = normalizedLanguage
    ? LANGUAGE_LABELS[normalizedLanguage] || normalizedLanguage
    : 'Code';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    window.setTimeout(() => setCopyState('idle'), 1800);
  };

  return (
    <div className="markdown-code-block">
      <div className="markdown-code-toolbar">
        <span className="markdown-code-language">{label}</span>
        <button
          type="button"
          className="markdown-copy-button"
          onClick={() => void handleCopy()}
          aria-label={copyState === 'copied' ? 'Code copied' : 'Copy code'}
          title={copyState === 'failed' ? 'Clipboard access unavailable' : undefined}
        >
          {copyState === 'copied' ? <Check size={14} /> : <Copy size={14} />}
          <span>
            {copyState === 'copied'
              ? 'Copied'
              : copyState === 'failed'
                ? 'Copy failed'
                : 'Copy code'}
          </span>
        </button>
      </div>
      <pre>
        <code className={normalizedLanguage ? `language-${normalizedLanguage}` : undefined}>
          {children}
        </code>
      </pre>
    </div>
  );
}

export function RichMarkdown({ children }: RichMarkdownProps) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[[rehypeKatex, { throwOnError: false }]]}
      urlTransform={transformMarkdownUrl}
      components={{
        pre: ({ children }) => {
          const codeChild = Children.toArray(children).find(
            (child) => isValidElement(child) && child.type === 'code',
          );
          if (!isValidElement(codeChild)) return <pre>{children}</pre>;

          const codeProps = codeChild.props as {
            className?: string;
            children?: ReactNode;
          };
          const language = codeProps.className?.match(/language-([\w+-]+)/)?.[1];
          return <CodeBlock language={language}>{codeProps.children}</CodeBlock>;
        },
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
