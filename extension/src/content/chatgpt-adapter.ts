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
  return Boolean(
    el.closest(
      'nav, aside, header, footer, form, [contenteditable="true"], [role="dialog"], [data-testid="sidebar"], [data-testid="composer"]',
    ),
  );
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
    tag === 'svg' ||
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
    return `\n\`\`\`\n${(el.textContent ?? '').trim()}\n\`\`\`\n\n`;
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

  if (tag === 'img') {
    const src = el.getAttribute('src') || '';
    const alt = el.getAttribute('alt') || 'image';
    return src ? `![${alt}](${src})` : '';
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
  const attrsToInspect = [
    el,
    el.parentElement,
    el.parentElement?.parentElement,
    el.closest('[data-message-author-role], [data-turn], [data-testid]'),
  ].filter(Boolean) as HTMLElement[];

  for (const target of attrsToInspect) {
    const roleAttr =
      target.getAttribute('data-message-author-role') ||
      target.getAttribute('data-turn');
    if (roleAttr === 'user' || roleAttr === 'assistant') {
      return roleAttr;
    }
    const testId = target.getAttribute('data-testid') || '';
    if (testId.includes('user')) return 'user';
    if (testId.includes('assistant')) return 'assistant';
  }

  const nestedRoleEl = el.querySelector<HTMLElement>(
    '[data-message-author-role], [data-turn]',
  );
  const nestedRole =
    nestedRoleEl?.getAttribute('data-message-author-role') ||
    nestedRoleEl?.getAttribute('data-turn');
  if (nestedRole === 'user' || nestedRole === 'assistant') {
    return nestedRole;
  }

  const turnScope = el.closest('article, section') ?? el;
  const srText = (turnScope.querySelector('.sr-only')?.textContent || '').toLowerCase();
  if (srText.includes('you said')) return 'user';
  if (srText.includes('chatgpt said')) return 'assistant';

  const classBlob = `${el.className || ''} ${el.parentElement?.className || ''}`;
  if (
    classBlob.includes('user-message') ||
    classBlob.includes('bg-token-message-surface') ||
    classBlob.includes('items-end') ||
    classBlob.includes('justify-end')
  ) {
    return 'user';
  }

  if (el.classList.contains('whitespace-pre-wrap') && !el.closest('.markdown, .prose')) {
    return 'user';
  }

  if (el.classList.contains('markdown') || el.classList.contains('prose')) {
    return 'assistant';
  }

  if (el.querySelector('.markdown, .prose')) return 'assistant';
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

function extractNodeContent(node: HTMLElement): string {
  // Collect ALL non-nested content blocks inside a turn rather than stopping at the first one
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

  return parts.join('\n\n');
}

export function extractChatGptConversation(doc: Document, url: string): ExtractedConversation {
  const strategies: Array<{ name: string; selector: string }> = [
    {
      name: 'data-message-author-role',
      selector: '[data-message-author-role="user"], [data-message-author-role="assistant"]',
    },
    {
      name: 'conversation-turn',
      selector: '[data-testid*="conversation-turn"], [data-turn-id]',
    },
    {
      name: 'data-turn',
      selector: '[data-turn="user"], [data-turn="assistant"]',
    },
    {
      name: 'data-message-id',
      selector: '[data-message-id]',
    },
    {
      name: 'semantic-articles-sections',
      selector: 'article, section',
    },
    {
      name: 'content-blocks',
      selector: '.markdown, .prose, .whitespace-pre-wrap',
    },
  ];

  let chosenStrategy = 'none';
  let candidates: HTMLElement[] = [];
  let messages: ExtractedMessage[] = [];

  for (const s of strategies) {
    const found = filterOutNested(querySelectorAllDeep(doc, s.selector));
    if (found.length === 0) continue;

    const extractedForStrategy: ExtractedMessage[] = [];
    const seenKeys = new Set<string>();

    found.forEach((node, idx) => {
      const content = extractNodeContent(node);
      if (!content) return;

      const role = detectRole(node, idx);
      const externalId =
        node.getAttribute('data-message-id') ||
        node.getAttribute('data-turn-id') ||
        node.querySelector<HTMLElement>('[data-message-id]')?.getAttribute('data-message-id') ||
        node.getAttribute('data-testid') ||
        `msg-${extractedForStrategy.length + 1}`;

      const dedupeKey = `${externalId}:${role}:${content.slice(0, 80)}`;
      if (seenKeys.has(dedupeKey)) return;
      seenKeys.add(dedupeKey);

      extractedForStrategy.push({
        externalId,
        role,
        content,
        sequence: extractedForStrategy.length + 1,
        contentType: 'markdown',
      });
    });

    if (extractedForStrategy.length > 0) {
      chosenStrategy = s.name;
      candidates = found;
      messages = extractedForStrategy;
      break;
    }
  }

  const diagCounts = [
    `art=${doc.querySelectorAll('article').length}`,
    `sec=${doc.querySelectorAll('section').length}`,
    `md=${doc.querySelectorAll('.markdown').length}`,
    `prose=${doc.querySelectorAll('.prose').length}`,
    `prewrap=${doc.querySelectorAll('.whitespace-pre-wrap').length}`,
    `ifr=${doc.querySelectorAll('iframe').length}`,
  ].join(',');

  return {
    title: cleanTitle(doc.title || ''),
    source: 'chatgpt',
    externalConversationId: extractConversationIdFromUrl(url),
    originalUrl: url,
    messages,
    debug: {
      strategy: chosenStrategy,
      candidateCount: candidates.length,
      details: diagCounts,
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
    const probeTarget = prev > 20 ? 0 : Math.min(120, candidate.scrollHeight - candidate.clientHeight);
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

    // Step upward from current position to 0 so lazy/virtualized loaders trigger
    while (scroller.scrollTop > 0 && steps < 120) {
      setScrollInstant(scroller, Math.max(0, scroller.scrollTop - stepSize));
      steps++;
      await sleep(220);
      mergeSnapshot(extractChatGptConversation(doc, url));
    }

    setScrollInstant(scroller, 0);
    await sleep(450);
    mergeSnapshot(extractChatGptConversation(doc, url));

    // Step downward from 0 to bottom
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
      scrollInfo: `${scroller.tagName.toLowerCase()} moved=${moved} h=${scroller.scrollHeight}/${scroller.clientHeight} steps=${steps} chars=${totalChars}`,
    },
  };
}
