import type { ExtractedConversation, ExtractedMessage } from '../types/conversation';

export function isSupportedChatGptUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'chatgpt.com' || parsed.hostname === 'chat.openai.com')
    );
  } catch {
    return false;
  }
}

export function extractConversationIdFromUrl(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/\/c\/([a-zA-Z0-9_-]+)/);
    return match?.[1];
  } catch {
    return undefined;
  }
}

function querySelectorAllDeep(
  root: Document | ShadowRoot | HTMLElement,
  selector: string,
): HTMLElement[] {
  const results: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();

  const collect = (scope: Document | ShadowRoot | HTMLElement) => {
    for (const el of Array.from(scope.querySelectorAll<HTMLElement>(selector))) {
      if (!seen.has(el)) {
        seen.add(el);
        results.push(el);
      }
    }

    const allEls = scope.querySelectorAll<HTMLElement>('*');
    for (const el of Array.from(allEls)) {
      if (el.shadowRoot) {
        collect(el.shadowRoot);
      }
      if (el.tagName === 'IFRAME') {
        try {
          const frameDoc = (el as HTMLIFrameElement).contentDocument;
          if (frameDoc) collect(frameDoc);
        } catch {
          // Ignore cross-origin iframes
        }
      }
    }
  };

  collect(root);
  return results;
}

function isChromeOrComposerElement(el: HTMLElement): boolean {
  if (
    el.closest(
      'nav, aside, form, [contenteditable="true"], [role="dialog"], [data-testid="sidebar"], [data-testid="composer"]',
    )
  ) {
    return true;
  }
  const header = el.closest('header');
  if (header && !header.closest('article, [data-testid*="conversation-turn"]')) {
    return true;
  }
  return false;
}

function serializeTableToMarkdown(tableEl: HTMLElement): string {
  const rows = Array.from(tableEl.querySelectorAll('tr'));
  if (rows.length === 0) return '';

  const matrix = rows.map((tr) =>
    Array.from(tr.querySelectorAll('th, td')).map((cell) =>
      serializeNodeToMarkdown(cell).replace(/\s*\n+\s*/g, ' ').replace(/\|/g, '\\|').trim(),
    ),
  );

  const colCount = Math.max(...matrix.map((r) => r.length), 0);
  if (colCount === 0) return '';

  const padRow = (r: string[]) => {
    const padded = [...r];
    while (padded.length < colCount) padded.push('');
    return `| ${padded.join(' | ')} |`;
  };

  const lines = [padRow(matrix[0]), `| ${Array(colCount).fill('---').join(' | ')} |`];
  for (let i = 1; i < matrix.length; i++) {
    lines.push(padRow(matrix[i]));
  }
  return `\n${lines.join('\n')}\n\n`;
}

function serializeList(listEl: HTMLElement, depth: number): string {
  const ordered = listEl.tagName.toLowerCase() === 'ol';
  const start = ordered ? Number(listEl.getAttribute('start') || '1') : 1;
  const indent = '  '.repeat(depth);
  let itemNum = Number.isFinite(start) ? start : 1;
  const lines: string[] = [];

  for (const child of Array.from(listEl.children)) {
    if (child.tagName.toLowerCase() !== 'li') continue;
    const prefix = ordered ? `${itemNum++}. ` : '- ';
    const parts: string[] = [];
    const nestedLists: string[] = [];

    for (const liChild of Array.from(child.childNodes)) {
      if (
        liChild.nodeType === Node.ELEMENT_NODE &&
        ['ul', 'ol'].includes((liChild as HTMLElement).tagName.toLowerCase())
      ) {
        nestedLists.push(serializeList(liChild as HTMLElement, depth + 1));
      } else {
        parts.push(serializeNodeToMarkdown(liChild, depth));
      }
    }

    const mainText = parts.join('').replace(/\n{2,}/g, '\n').trim();
    lines.push(`${indent}${prefix}${mainText}`);
    for (const nested of nestedLists) {
      if (nested.trim()) lines.push(nested.replace(/\n+$/, ''));
    }
  }

  return `${depth === 0 ? '\n' : ''}${lines.join('\n')}${depth === 0 ? '\n\n' : ''}`;
}

const MAX_EMBEDDED_VISUAL_CHARS = 70_000;
const MAX_SVG_SOURCE_CHARS = 45_000;

function escapeMarkdownAlt(alt: string): string {
  return alt.replace(/[\\\[\]]/g, '\\$&').replace(/\s+/g, ' ').trim() || 'Image';
}

function imageMarkdown(alt: string, src: string): string {
  const safeAlt = escapeMarkdownAlt(alt);
  if (src.startsWith('data:image/')) {
    return `\n![${safeAlt}](${src})\n\n`;
  }
  const safeSrc = src.replace(/\s/g, '%20').replace(/</g, '%3C').replace(/>/g, '%3E');
  return `\n![${safeAlt}](<${safeSrc}>)\n\n`;
}

function canvasImageDataUrl(canvas: HTMLCanvasElement): string | null {
  try {
    const dataUrl = canvas.toDataURL('image/png');
    return dataUrl.length <= MAX_EMBEDDED_VISUAL_CHARS ? dataUrl : null;
  } catch {
    return null;
  }
}

function svgImageDataUrl(svg: SVGSVGElement): string | null {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const originalElements = [svg, ...Array.from(svg.querySelectorAll('*'))];
  const clonedElements = [clone, ...Array.from(clone.querySelectorAll('*'))];
  const styleProperties = [
    'color', 'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width',
    'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset',
    'stroke-opacity', 'opacity', 'font-family', 'font-size', 'font-style',
    'font-weight', 'text-anchor', 'dominant-baseline', 'visibility', 'display',
    'clip-path', 'mask', 'marker-start', 'marker-mid', 'marker-end',
  ];

  originalElements.forEach((original, index) => {
    const copy = clonedElements[index] as Element | undefined;
    if (!copy) return;
    const computed = svg.ownerDocument.defaultView?.getComputedStyle(original);
    if (computed) {
      const declarations: string[] = [];
      for (const property of styleProperties) {
        const value = computed.getPropertyValue(property).trim();
        if (value && !/url\((?!\s*["']?#)/i.test(value)) {
          declarations.push(`${property}:${value}`);
        }
      }
      if (declarations.length) copy.setAttribute('style', declarations.join(';'));
    }

    for (const attribute of Array.from(copy.attributes)) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();
      if (name.startsWith('on') || name === 'class' || name === 'src') {
        copy.removeAttribute(attribute.name);
      } else if ((name === 'href' || name.endsWith(':href')) && !value.startsWith('#')) {
        copy.removeAttribute(attribute.name);
      }
    }
  });

  clone.querySelectorAll(
    'script, style, foreignObject, iframe, object, embed, animate, animateMotion, animateTransform, set',
  ).forEach((element) => element.remove());
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const markup = new XMLSerializer().serializeToString(clone);
  if (markup.length > MAX_SVG_SOURCE_CHARS) return null;

  try {
    const bytes = new TextEncoder().encode(markup);
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    const dataUrl = `data:image/svg+xml;base64,${btoa(binary)}`;
    return dataUrl.length <= MAX_EMBEDDED_VISUAL_CHARS ? dataUrl : null;
  } catch {
    return null;
  }
}

function serializeNodeToMarkdown(node: Node, listDepth = 0): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? '';
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (
    tag === 'button' ||
    tag === 'style' ||
    tag === 'script' ||
    tag === 'textarea' ||
    el.classList.contains('sr-only') ||
    el.classList.contains('katex-html')
  ) {
    return '';
  }

  if (el.classList.contains('katex')) {
    const tex = el.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
    if (tex) {
      const isDisplay = Boolean(el.closest('.katex-display'));
      return isDisplay ? `\n$$\n${tex.trim()}\n$$\n\n` : `$${tex.trim()}$`;
    }
  }

  if (tag === 'pre') {
    const codeEl = el.querySelector('code');
    if (codeEl) {
      const langClass = Array.from(codeEl.classList).find((c) =>
        c.startsWith('language-'),
      );
      const lang = langClass ? langClass.replace('language-', '') : '';
      const rawCode = codeEl.textContent ?? '';
      return `\n\`\`\`${lang}\n${rawCode.replace(/\n$/, '')}\n\`\`\`\n\n`;
    }
    const rawPre = (el.innerText || el.textContent || '').trim();
    return `\n\`\`\`\n${rawPre}\n\`\`\`\n\n`;
  }

  if (tag === 'code') {
    const parentTag = el.parentElement?.tagName.toLowerCase();
    if (parentTag !== 'pre') {
      return `\`${el.textContent ?? ''}\``;
    }
  }

  if (tag === 'table') {
    return serializeTableToMarkdown(el);
  }

  if (tag === 'ul' || tag === 'ol') {
    return serializeList(el, listDepth);
  }

  if (tag === 'hr') {
    return '\n---\n\n';
  }

  if (tag === 'svg') {
    const svg = el as unknown as SVGSVGElement;
    const title = svg.getAttribute('aria-label') || svg.querySelector('title')?.textContent || 'Chart';
    const dataUrl = svgImageDataUrl(svg);
    return dataUrl ? imageMarkdown(title, dataUrl) : `\n[${escapeMarkdownAlt(title)} could not be embedded]\n\n`;
  }

  if (tag === 'canvas') {
    const canvas = el as HTMLCanvasElement;
    const title = canvas.getAttribute('aria-label') || canvas.getAttribute('title') || 'Chart';
    const dataUrl = canvasImageDataUrl(canvas);
    return dataUrl ? imageMarkdown(title, dataUrl) : `\n[${escapeMarkdownAlt(title)} preview unavailable]\n\n`;
  }

  if (tag === 'img') {
    const image = el as HTMLImageElement;
    const src = image.currentSrc || image.getAttribute('src') || '';
    const alt = image.getAttribute('alt') || image.getAttribute('title') || 'Image';
    if (!src) return '';
    if (src.startsWith('data:image/')) {
      const isSupportedImage =
        /^data:image\/(?:svg\+xml|png|jpe?g|webp);base64,[a-z\d+/]+=*$/i.test(src);
      return isSupportedImage && src.length <= MAX_EMBEDDED_VISUAL_CHARS
        ? imageMarkdown(alt, src)
        : `\n[${escapeMarkdownAlt(alt)} image omitted]\n\n`;
    }
    if (src.startsWith('blob:')) {
      const canvas = image.ownerDocument.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      if (context && canvas.width && canvas.height) {
        try {
          context.drawImage(image, 0, 0);
          const dataUrl = canvasImageDataUrl(canvas);
          if (dataUrl) return imageMarkdown(alt, dataUrl);
        } catch {
          // Some blob-backed images cannot be exported from a canvas.
        }
      }
      return `\n[${escapeMarkdownAlt(alt)} image preview unavailable]\n\n`;
    }
    return imageMarkdown(alt, src);
  }

  const childList = el.shadowRoot
    ? Array.from(el.shadowRoot.childNodes)
    : Array.from(el.childNodes);
  const childrenText = childList
    .map((child) => serializeNodeToMarkdown(child, listDepth))
    .join('');

  switch (tag) {
    case 'h1':
      return `\n# ${childrenText.trim()}\n\n`;
    case 'h2':
      return `\n## ${childrenText.trim()}\n\n`;
    case 'h3':
      return `\n### ${childrenText.trim()}\n\n`;
    case 'h4':
      return `\n#### ${childrenText.trim()}\n\n`;
    case 'h5':
      return `\n##### ${childrenText.trim()}\n\n`;
    case 'h6':
      return `\n###### ${childrenText.trim()}\n\n`;
    case 'p':
      return `${childrenText.trim()}\n\n`;
    case 'br':
      return '\n';
    case 'strong':
    case 'b':
      return `**${childrenText}**`;
    case 'em':
    case 'i':
      return `*${childrenText}*`;
    case 'del':
    case 's':
      return `~~${childrenText}~~`;
    case 'blockquote':
      return `\n> ${childrenText.trim().replace(/\n/g, '\n> ')}\n\n`;
    case 'a': {
      const href = el.getAttribute('href');
      return href ? `[${childrenText}](${href})` : childrenText;
    }
    default:
      return childrenText;
  }
}

function cleanTitle(rawTitle: string): string {
  const cleaned = rawTitle.replace(/\s*\|\s*ChatGPT\s*$/i, '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'chatgpt') {
    return 'ChatGPT Conversation';
  }
  return cleaned;
}

function detectRole(el: HTMLElement, index: number): 'user' | 'assistant' {
  for (let target: HTMLElement | null = el; target; target = target.parentElement) {
    const roleAttr =
      target.getAttribute('data-message-author-role') ||
      target.getAttribute('data-turn');
    if (roleAttr === 'user' || roleAttr === 'assistant') {
      return roleAttr;
    }
    const contentSearchKey =
      target.getAttribute('data-content-search-unit-key') ||
      target.getAttribute('data-chatgpt-search-unit-key') ||
      '';
    if (contentSearchKey.endsWith(':user')) return 'user';
    if (contentSearchKey.endsWith(':assistant')) return 'assistant';
    if (target.matches('[data-user-message-bubble="true"]')) return 'user';
    if (target.hasAttribute('data-response-body')) return 'assistant';
    const testId = target.getAttribute('data-testid') || '';
    if (testId.toLowerCase().includes('user')) return 'user';
    if (testId.toLowerCase().includes('assistant')) return 'assistant';
    const ariaLabel = (target.getAttribute('aria-label') || '').toLowerCase();
    if (ariaLabel.includes('you said')) return 'user';
    if (ariaLabel.includes('chatgpt said')) return 'assistant';
  }

  const turnScope = el.closest('article, section, [data-testid*="conversation-turn"]') ?? el;
  const srText = (turnScope.querySelector('.sr-only')?.textContent || '').toLowerCase();
  if (srText.includes('you said')) return 'user';
  if (srText.includes('chatgpt said')) return 'assistant';

  const classNames: string[] = [];
  for (let target: HTMLElement | null = el; target; target = target.parentElement) {
    classNames.push(String(target.className || '').toLowerCase());
    if (target.tagName === 'MAIN') break;
  }
  if (
    classNames.some((classes) =>
      ['user-message', 'bg-token-message-surface', 'items-end', 'justify-end'].some(
        (name) => classes.includes(name),
      ),
    )
  ) {
    return 'user';
  }

  if (el.classList.contains('whitespace-pre-wrap') && !el.closest('.markdown, .prose')) {
    return 'user';
  }

  if (el.classList.contains('markdown') || el.classList.contains('prose')) {
    return 'assistant';
  }

  if (
    el.matches(
      'button[aria-label*="Copy"], button[aria-label*="Good response"], button[aria-label*="Read aloud"], button[data-testid*="copy"]',
    ) ||
    el.querySelector(
      '.markdown, .prose, button[aria-label*="Copy"], button[aria-label*="Good response"], button[aria-label*="Read aloud"], button[data-testid*="copy"]',
    )
  ) {
    return 'assistant';
  }
  if (el.querySelector('.whitespace-pre-wrap')) return 'user';

  return index % 2 === 0 ? 'user' : 'assistant';
}

function filterOutNested(elements: HTMLElement[]): HTMLElement[] {
  return elements.filter(
    (el) =>
      !isChromeOrComposerElement(el) &&
      !elements.some((other) => other !== el && other.contains(el)),
  );
}

function filterToInnermost(elements: HTMLElement[]): HTMLElement[] {
  const eligible = elements.filter((el) => !isChromeOrComposerElement(el));
  return eligible.filter(
    (el) => !eligible.some((other) => other !== el && el.contains(other)),
  );
}

function extractNodeContent(node: HTMLElement): string {
  const contentBlocks = node.matches('.markdown, .prose, .whitespace-pre-wrap')
    ? [node]
    : filterOutNested(
        Array.from(
          node.querySelectorAll<HTMLElement>(
            '.markdown, .prose, .whitespace-pre-wrap, [data-message-content]',
          ),
        ),
      );

  const roots = contentBlocks.length > 0 ? contentBlocks : [node];
  const parts = roots
    .map((root) => {
      const md = serializeNodeToMarkdown(root)
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      if (md) return md;
      return (root.innerText || root.textContent || '').trim();
    })
    .filter(Boolean);

  if (parts.length > 0) {
    return parts.join('\n\n');
  }

  // Fallback to full node if matched sub-blocks were empty placeholders
  const fullMd = serializeNodeToMarkdown(node)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (fullMd) return fullMd;
  return (node.innerText || node.textContent || '').trim();
}

function extractMessagesFromCandidates(candidates: HTMLElement[]): ExtractedMessage[] {
  const extracted: ExtractedMessage[] = [];
  const seenKeys = new Set<string>();

  candidates.forEach((node, idx) => {
    const content = extractNodeContent(node);
    if (!content) return;

    const role = detectRole(node, idx);
    const externalId =
      node.getAttribute('data-message-id') ||
      node.getAttribute('data-turn-id') ||
      node.querySelector<HTMLElement>('[data-message-id]')?.getAttribute('data-message-id') ||
      node.getAttribute('data-testid') ||
      `msg-${extracted.length + 1}`;

    const dedupeKey = `${externalId}:${role}:${content.slice(0, 80)}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);

    extracted.push({
      externalId,
      role,
      content,
      sequence: extracted.length + 1,
      contentType: 'markdown',
    });
  });

  return extracted;
}

export function extractChatGptConversation(doc: Document, url: string): ExtractedConversation {
  const newLayoutNodes = querySelectorAllDeep(
    doc,
    '[data-content-search-unit-key$=":user"], [data-content-search-unit-key$=":assistant"], [data-user-message-bubble="true"], [data-response-body]',
  );
  const newLayoutCandidates = filterOutNested(newLayoutNodes);

  const strategies: Array<{
    name: string;
    priority: number;
    getCandidates: () => HTMLElement[];
  }> = [
    {
      name: 'chatgpt-new-layout',
      priority: 7,
      getCandidates: () => newLayoutCandidates,
    },
    {
      name: 'data-message-author-role',
      priority: 6,
      getCandidates: () =>
        filterOutNested(
          querySelectorAllDeep(
            doc,
            '[data-message-author-role="user"], [data-message-author-role="assistant"]',
          ),
        ),
    },
    {
      name: 'conversation-turn',
      priority: 5,
      getCandidates: () =>
        filterOutNested(
          querySelectorAllDeep(
            doc,
            '[data-testid*="conversation-turn"], [data-turn-id]',
          ),
        ),
    },
    {
      name: 'data-turn',
      priority: 4,
      getCandidates: () =>
        filterOutNested(
          querySelectorAllDeep(doc, '[data-turn="user"], [data-turn="assistant"]'),
        ),
    },
    {
      name: 'data-message-id',
      priority: 3,
      getCandidates: () =>
        filterOutNested(querySelectorAllDeep(doc, '[data-message-id]')),
    },
    {
      name: 'content-blocks',
      priority: 2,
      getCandidates: () =>
        filterToInnermost(
          querySelectorAllDeep(
            doc,
            '.markdown, .prose, .whitespace-pre-wrap, [data-message-content]',
          ).filter((el) => !el.closest('[role="radiogroup"], pre, table, blockquote')),
        ),
    },
    {
      name: 'semantic-articles-sections',
      priority: 1,
      getCandidates: () =>
        filterOutNested(querySelectorAllDeep(doc, 'article, section')),
    },
  ];

  interface CandidateResult {
    name: string;
    priority: number;
    candidateCount: number;
    messages: ExtractedMessage[];
    hasBothRoles: boolean;
    totalChars: number;
  }

  const results: CandidateResult[] = [];
  for (const s of strategies) {
    const found = s.getCandidates();
    if (found.length === 0) continue;
    const extracted = extractMessagesFromCandidates(found);
    if (extracted.length === 0) continue;

    const userCount = extracted.filter((m) => m.role === 'user').length;
    const assistantCount = extracted.filter((m) => m.role === 'assistant').length;
    const totalChars = extracted.reduce((sum, m) => sum + m.content.length, 0);

    results.push({
      name: s.name,
      priority: s.priority,
      candidateCount: found.length,
      messages: extracted,
      hasBothRoles: userCount > 0 && assistantCount > 0,
      totalChars,
    });
  }

  results.sort((a, b) => {
    if (a.hasBothRoles !== b.hasBothRoles) return a.hasBothRoles ? -1 : 1;
    if (a.priority !== b.priority) return b.priority - a.priority;
    if (a.totalChars !== b.totalChars) return b.totalChars - a.totalChars;
    return a.messages.length - b.messages.length;
  });

  const winner = results[0];

  const mainChildrenSummary = Array.from(
    (doc.querySelector('main') ?? doc.body)?.children ?? [],
  )
    .slice(0, 6)
    .map((el) => `${el.tagName.toLowerCase()}.${String((el as HTMLElement).className || '').split(' ').slice(0, 2).join('.')}`)
    .join('|');

  const strategySummary = results
    .map(
      (r) =>
        `${r.name}:${r.messages.filter((m) => m.role === 'user').length}U/${r.messages.filter((m) => m.role === 'assistant').length}A(cand=${r.candidateCount})`,
    )
    .join(' ; ');

  const diagCounts = [
    `art=${doc.querySelectorAll('article').length}`,
    `sec=${doc.querySelectorAll('section').length}`,
    `md=${doc.querySelectorAll('.markdown').length}`,
    `prose=${doc.querySelectorAll('.prose').length}`,
    `prewrap=${doc.querySelectorAll('.whitespace-pre-wrap').length}`,
    `ifr=${doc.querySelectorAll('iframe').length}`,
    `newchat=${newLayoutNodes.length}`,
    `main=${mainChildrenSummary}`,
  ].join(',');

  return {
    title: cleanTitle(doc.title || ''),
    source: 'chatgpt',
    externalConversationId: extractConversationIdFromUrl(url),
    originalUrl: url,
    messages: winner?.messages ?? [],
    debug: {
      strategy: winner?.name ?? 'none',
      candidateCount: winner?.candidateCount ?? 0,
      details: diagCounts,
      strategySummary,
    },
  };
}

function tryMoveScroll(el: HTMLElement, targetTop: number): boolean {
  const before = el.scrollTop;
  try {
    el.scrollTo({ top: targetTop, behavior: 'instant' as ScrollBehavior });
  } catch {
    el.scrollTop = targetTop;
  }
  if (el.scrollTop !== before) return true;
  el.scrollTop = targetTop;
  return el.scrollTop !== before;
}

function setScrollInstant(el: HTMLElement, top: number): void {
  try {
    el.scrollTo({ top, behavior: 'instant' as ScrollBehavior });
  } catch {
    el.scrollTop = top;
  }
  el.scrollTop = top;
  el.dispatchEvent(new Event('scroll', { bubbles: true }));
}

function findChatScrollContainer(doc: Document): {
  scroller: HTMLElement;
  moved: boolean;
} {
  const candidates: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();

  const pushCandidate = (el: HTMLElement | null) => {
    if (!el || seen.has(el)) return;
    if (el.closest('nav, aside')) return;
    if (el.scrollHeight <= el.clientHeight + 40) return;
    if (el.clientWidth > 0 && el.clientWidth < 260) return;
    seen.add(el);
    candidates.push(el);
  };

  const sample =
    doc.querySelector<HTMLElement>(
      '[data-testid*="conversation-turn"], [data-message-author-role], main article, main section, .markdown, .prose',
    ) ?? doc.querySelector<HTMLElement>('main');

  let cur: HTMLElement | null = sample;
  while (cur && cur !== doc.documentElement) {
    pushCandidate(cur);
    cur = cur.parentElement;
  }

  for (const el of Array.from(doc.querySelectorAll<HTMLElement>('main, main *, div'))) {
    if (el.scrollHeight > el.clientHeight + 80) {
      pushCandidate(el);
    }
  }

  pushCandidate(doc.scrollingElement as HTMLElement | null);
  pushCandidate(doc.documentElement);
  pushCandidate(doc.body);

  for (const candidate of candidates) {
    const prev = candidate.scrollTop;
    const probeTarget =
      prev > 20 ? 0 : Math.min(120, candidate.scrollHeight - candidate.clientHeight);
    const moved = tryMoveScroll(candidate, probeTarget);
    setScrollInstant(candidate, prev);
    if (moved) {
      return { scroller: candidate, moved: true };
    }
  }

  return {
    scroller: (doc.scrollingElement as HTMLElement) || doc.documentElement,
    moved: false,
  };
}

function turnOrderNumber(externalId: string): number | null {
  const m = externalId.match(/conversation-turn-(\d+)/);
  return m ? Number(m[1]) : null;
}

export async function extractFullChatGptConversationWithScroll(
  doc: Document,
  url: string,
): Promise<ExtractedConversation> {
  const { scroller, moved } = findChatScrollContainer(doc);
  const originalScrollTop = scroller.scrollTop;
  const collected = new Map<string, ExtractedMessage>();
  let lastSnapshot: ExtractedConversation = extractChatGptConversation(doc, url);
  let steps = 0;

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const mergeSnapshot = (snap: ExtractedConversation) => {
    lastSnapshot = snap;
    for (const msg of snap.messages) {
      const key =
        msg.externalId && !msg.externalId.startsWith('msg-')
          ? `${msg.externalId}:${msg.role}`
          : `${msg.role}:${msg.content.slice(0, 120)}:${msg.content.length}`;
      const existing = collected.get(key);
      if (!existing || msg.content.length > existing.content.length) {
        collected.set(key, msg);
      }
    }
  };

  try {
    mergeSnapshot(lastSnapshot);
    const stepSize = Math.max(200, Math.floor((scroller.clientHeight || 600) * 0.55));

    while (scroller.scrollTop > 0 && steps < 120) {
      setScrollInstant(scroller, Math.max(0, scroller.scrollTop - stepSize));
      steps++;
      await sleep(220);
      mergeSnapshot(extractChatGptConversation(doc, url));
    }

    setScrollInstant(scroller, 0);
    await sleep(450);
    mergeSnapshot(extractChatGptConversation(doc, url));

    while (
      scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 10 &&
      steps < 260
    ) {
      const nextTop = Math.min(scroller.scrollTop + stepSize, scroller.scrollHeight);
      if (nextTop === scroller.scrollTop) break;
      setScrollInstant(scroller, nextTop);
      steps++;
      await sleep(220);
      mergeSnapshot(extractChatGptConversation(doc, url));
    }

    setScrollInstant(scroller, scroller.scrollHeight);
    await sleep(300);
    mergeSnapshot(extractChatGptConversation(doc, url));
  } finally {
    setScrollInstant(scroller, originalScrollTop);
  }

  const ordered = Array.from(collected.values());
  const allHaveTurnNums =
    ordered.length > 0 && ordered.every((m) => turnOrderNumber(m.externalId) !== null);
  if (allHaveTurnNums) {
    ordered.sort(
      (a, b) =>
        (turnOrderNumber(a.externalId) ?? 0) - (turnOrderNumber(b.externalId) ?? 0),
    );
  }

  const finalMessages = ordered.map((m, idx) => ({
    ...m,
    sequence: idx + 1,
  }));

  const messagesToReturn =
    finalMessages.length > 0 ? finalMessages : lastSnapshot.messages;
  const totalChars = messagesToReturn.reduce((sum, m) => sum + m.content.length, 0);

  return {
    ...lastSnapshot,
    messages: messagesToReturn,
    debug: {
      strategy: lastSnapshot.debug?.strategy ?? 'unknown',
      candidateCount: lastSnapshot.debug?.candidateCount ?? 0,
      details: lastSnapshot.debug?.details,
      strategySummary: lastSnapshot.debug?.strategySummary,
      scrollInfo: `${scroller.tagName.toLowerCase()} moved=${moved} h=${scroller.scrollHeight}/${scroller.clientHeight} steps=${steps} chars=${totalChars}`,
    },
  };
}
