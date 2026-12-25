import type { PageRecord } from './types.js';

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** One web page that works offline: large text, strong contrast, and no scripts or web fonts. */
export function toHtml(title: string, pages: PageRecord[], lang = 'en'): string {
  const body = pages
    .map((page) => {
      const parts: string[] = [];
      let bullets: string[] = [];
      const closeList = () => {
        if (bullets.length) parts.push(`<ul>${bullets.join('')}</ul>`);
        bullets = [];
      };
      for (const block of page.blocks ?? []) {
        if (block.type === 'bullet') {
          bullets.push(`<li>${escape(block.text)}</li>`);
          continue;
        }
        closeList();
        const tag = block.type === 'headingOne' ? 'h2' : block.type === 'headingTwo' ? 'h3' : 'p';
        parts.push(`<${tag}>${escape(block.text)}</${tag}>`);
      }
      closeList();
      if (page.status !== 'done') parts.push('<p><em>This page could not be simplified. Read the original.</em></p>');
      return `<section aria-label="Page ${page.pageNumber}"><p class="n">Page ${page.pageNumber}</p>${parts.join('')}</section>`;
    })
    .join('\n');
  return `<!DOCTYPE html>
<html lang="${escape(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}</title>
<style>body{max-width:38rem;margin:2rem auto;padding:0 1rem;font:1.2rem/1.7 system-ui,sans-serif;color:#111;background:#fff}
h1,h2,h3{line-height:1.3}section{border-top:1px solid #ccc;padding-top:1rem;margin-top:2rem}.n{color:#555;font-size:1rem}li{margin-bottom:.6rem}</style></head>
<body><h1>${escape(title)}</h1>
${body}
</body></html>
`;
}
