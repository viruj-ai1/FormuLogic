# Guide System (`src/guides/`)

Reusable, data-driven guide pop-ups rendered by `GuideModal` and triggered by `GuideButton`.

## Standard Tab Set Order

`GuideModal` renders tabs in the following order, hiding any tab whose content is empty:

1. **Quick guide** — Rendered from `intro`, `whatToDo`, `tip`, and `pitfall` on `GuideContent`.
2. **Concepts** — Rendered from `concepts?: GuideBlock[]` (detailed explanation).
3. **Reference tabs** — Rendered from `tabs: GuideTab[]` (e.g., ANOVA & Model Quality tabs, Screening Designs, etc.).
4. **In this platform** — Rendered from `inThisPlatform?: GuideBlock[]` (what each control or column on the page does).
5. **Worked example** — Rendered from `workedExample?: GuideBlock[]`.
6. **Mistakes & tips** — Rendered from `mistakesAndTips?: GuideBlock[]`.
7. **Glossary** — Rendered from `glossary?: GuideBlock[]`.

## Supported `GuideBlock` Types

- `heading`: `{ type: 'heading'; text: string }` — Small bold section heading inside a tab.
- `paragraph`: `{ type: 'paragraph'; text: string }` — Multi-sentence body text (`14.5px`, `1.65` line height); supports `**bold**` inline.
- `text`: `{ type: 'text'; text: string }` — Short intro/summary text.
- `card`: `{ type: 'card'; title: string; body: string }` — Light-blue/subtle card with bold title.
- `table`: `{ type: 'table'; headers: string[]; rows: string[][] }` — Responsive horizontally scrollable table.
- `bullets`: `{ type: 'bullets'; title?: string; items: { label?: string; text: string }[] }` — Bulleted list with optional bold labels.
- `example`: `{ type: 'example'; title?: string; text: string }` — Short example box.
- `callout`: `{ type: 'callout'; text: string }` — Amber warning/highlight callout.
- `steps`: `{ type: 'steps'; items: { title: string; text: string }[] }` — Numbered workflow steps.
- `formula`: `{ type: 'formula'; label?: string; expression: string; note?: string }` — Monospace block on a light grey background.
- `workedExample`: `{ type: 'workedExample'; title: string; setup: string; steps: string[]; result: string }` — Bordered card with a `Worked example` badge.
- `doDont`: `{ type: 'doDont'; dos: string[]; donts: string[] }` — Two-column green **Do** / red **Avoid** comparison (stacks on narrow screens).
- `glossary`: `{ type: 'glossary'; items: { term: string; meaning: string }[] }` — Term/meaning definition list.
- `faq`: `{ type: 'faq'; items: { q: string; a: string }[] }` — Collapsible Q&A accordion (closed by default).
- `nextStep`: `{ type: 'nextStep'; label: string; text: string }` — Subtle footer card (`Next: <label> — <text>`).

## Worked Examples Data Rule

All worked examples must reference real entities from the app's Propofol API seed/project data (e.g., `"Reaction Optimization & Isomer Control DoE"`, factors such as `Reaction Temperature`, `End Cooling Temperature`, `Propylene Dosing Equivalents`, and responses such as `API Chemical Assay`, `2,6-diisopropylphenol`). Never invent numbers; if a value is not in the seed/project data, write the example without it.
