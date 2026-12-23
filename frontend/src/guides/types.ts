export type GuideBlock =
  | { type: 'text'; text: string }
  | { type: 'card'; title: string; body: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'bullets'; title?: string; items: { label?: string; text: string }[] }
  | { type: 'example'; title?: string; text: string }
  | { type: 'callout'; text: string }
  | { type: 'steps'; items: { title: string; text: string }[] }
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'formula'; label?: string; expression: string; note?: string }
  | { type: 'workedExample'; title: string; setup: string; steps: string[]; result: string }
  | { type: 'doDont'; dos: string[]; donts: string[] }
  | { type: 'glossary'; items: { term: string; meaning: string }[] }
  | { type: 'faq'; items: { q: string; a: string }[] }
  | { type: 'nextStep'; label: string; text: string };

export interface GuideTab {
  id: string;
  label: string;
  blocks: GuideBlock[];
}

export interface GuideContent {
  id: string;
  eyebrow?: string;
  title: string;
  intro?: string;
  whatToDo?: string[];
  tip?: { title?: string; text: string };
  pitfall?: { title?: string; text: string };
  concepts?: GuideBlock[];
  inThisPlatform?: GuideBlock[];
  workedExample?: GuideBlock[];
  mistakesAndTips?: GuideBlock[];
  glossary?: GuideBlock[];
  tabs: GuideTab[];
}
