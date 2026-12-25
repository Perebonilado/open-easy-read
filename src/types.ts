/** One piece of a simplified page. */
export interface Block {
  type: 'headingOne' | 'headingTwo' | 'paragraph' | 'bullet';
  text: string;
}

export type PageStatus = 'pending' | 'running' | 'done' | 'failed';

export interface PageRecord {
  /** Starts at 1. */
  pageNumber: number;
  source: string;
  status: PageStatus;
  attempts: number;
  /** When a worker last touched this page, in milliseconds. */
  updatedAt: number;
  blocks?: Block[];
  error?: string;
}

/** Who will read the simplified page. */
export type Audience = 'primary' | 'secondary' | 'university';

export interface SimplifyOptions {
  /** Language of the simplified text. Only English has been used with real students so far. */
  language?: string;
  audience?: Audience;
  /** A short summary of the whole document. It helps the model keep to the topic. */
  summary?: string;
}

/**
 * Anything that can answer a prompt with text. Bring your own: a hosted model, or one that runs
 * on a computer in the school.
 */
export interface TextModel {
  readonly name: string;
  complete(request: { system: string; user: string }): Promise<string>;
}
