import type { Block, TextModel } from '../types.js';

/**
 * Not a real model. It only splits the page's own words into short sentences, so you can try the
 * whole flow with no key, no cost and no internet. Never show its output to a student.
 */
export class OfflineModel implements TextModel {
  readonly name = 'offline';

  async complete({ user }: { system: string; user: string }): Promise<string> {
    const text = user.replace(/^<page>\n?|\n?<\/page>$/g, '');
    const blocks: Block[] = [];
    for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
      if (/^[-•*]\s+/.test(line)) blocks.push({ type: 'bullet', text: line.replace(/^[-•*]\s+/, '') });
      else if (line.length < 70 && !/[.!?:;,]$/.test(line)) blocks.push({ type: 'headingTwo', text: line });
      else for (const sentence of line.split(/(?<=[.!?;])\s+/)) blocks.push({ type: 'paragraph', text: sentence });
    }
    return JSON.stringify({ blocks });
  }
}
