import { readFile } from 'node:fs/promises';
import { extractText, getDocumentProxy } from 'unpdf';

/** Reads a PDF or a text file as a list of pages. In a text file, a line of "---" starts a new page. */
export async function readPages(path: string): Promise<string[]> {
  const file = await readFile(path);
  if (file.subarray(0, 5).toString('latin1') === '%PDF-') {
    const pdf = await getDocumentProxy(new Uint8Array(file));
    const { text } = await extractText(pdf, { mergePages: false });
    return text;
  }
  return splitText(file.toString('utf8'));
}

export function splitText(text: string): string[] {
  return text.split(/\f|^---$/m).map((page) => page.trim());
}
