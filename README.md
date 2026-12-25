# Open Easy Read

Turns hard study pages into simpler ones, page by page. It keeps the facts and the words a student
needs for the exam.

This is the open source version of Easy Read, a tool inside [AI Examiner](https://aiexaminer.app),
a study app built in Nigeria. University students have used Easy Read there since November 2026.
We are opening it so that schools and other builders can use it, check it and improve it.

## Try it

You need Node.js 20 or newer. No key and no internet are needed after installing.

```bash
npm install
npm run demo
```

The demo uses a stand-in that only splits sentences, so you can see the whole flow for free. To
simplify a real page, use a model:

```bash
npm run build

# A hosted model
ANTHROPIC_API_KEY=... node dist/src/cli.js notes.pdf --model anthropic:<model> --out notes.html

# A model on your own computer (any server that speaks the OpenAI chat format)
OPENAI_BASE_URL=http://localhost:11434/v1 node dist/src/cli.js notes.pdf --model openai:<model>
```

It reads PDFs and text files. In a text file, a line of `---` starts a new page. Scanned pages need
OCR first.

| Option | What it does |
| --- | --- |
| `--audience` | `primary`, `secondary` (default) or `university` |
| `--language` | The language to write in. Default: English |
| `--start` | The page to do first |
| `--at-once` | Pages done at the same time. Default: 4, or 1 for a model on your computer |
| `--out` | Saves one web page that works offline, with large text and no scripts |

## Use it in your own app

```ts
import { EasyRead, AnthropicModel, readPages } from 'open-easy-read';

const easyRead = new EasyRead({ model: new AnthropicModel({ apiKey, model }) });
const pages = await easyRead.simplify('lesson-1', await readPages('lesson.pdf'), {
  audience: 'secondary',
  startAt: 3,
  onPage: (page) => show(page),
});
```

Two parts are yours to swap:

- **`TextModel`**: anything that answers a prompt with text.
- **`PageStore`**: where pages are kept. The default is memory. Back it with a database and a
  half-finished document carries on after a restart.

## How it works

1. The file is split into pages.
2. The page being read is done first, then the pages after it, then the ones before it.
3. Each page is saved as soon as it is ready. A student can read page 1 while page 40 is being written.
4. A page that fails is tried again, up to three times. It never spoils the other pages.
5. Every number is compared with the original. Lost or new numbers are reported.

## What we know, and what we do not

- It has been used by university students, in English.
- The primary and secondary reading levels are new. They have **not** been tested with children yet.
- Other languages are passed to the model, but nobody has checked their quality yet.
- The number check cannot tell whether an explanation is right. A teacher should read a page before
  a class relies on it.
- We ran it with Gemma 3 on a laptop. It worked, but each page took minutes, and the model once added a
  detail that was not on the page.
- With a hosted model, the page's text is sent to that provider. Do not send a child's personal
  details. A model on your own computer keeps the page there.

## Help

Bug reports and fixes are welcome. Run `npm test` before you open a pull request. The most useful
help is a page that came out wrong, with a note on what should have been said.

## Licence

[MIT](LICENSE). Copyright 2026 AI Examiner Limited.
