# Resume Builder (local)

Minimal Next.js UI to paste a job description and generate an editable resume from `jobs-w-skills.json`.

## Setup

```bash
npm install
npm run dev
```

Then open http://localhost:3000 and paste a job description.

## How it works

- API route `/api/chatbot` powers resume tailoring (mode=resume), hydration (mode=hydrate), and source-of-truth suggestions (mode=source) using `jobs-w-skills.json` plus skills metadata.
- UI lets you paste a job description, generate a draft, edit inline, save named drafts, and copy or download plain text (scores included). Saved resumes stay in your browser.
- Source of Truth page surfaces the underlying data set, an assistant that proposes structured updates (skills and job notes), now shows the suggested additions before you apply them, and includes a Save button that writes changes back to `jobs-w-skills.json` via `/api/source-of-truth`. You can also add categories, skills, jobs, bullets, and skills-per-bullet manually from the page. Skill adds use a plus-to-badge flow: click the plus, type a skill, press Enter/Add to create a badge, and each category’s color automatically applies to the new badge.
- Resume assistant replies are constrained to concise deltas (3-6 bullets, ≤120 words total) so you get quick, actionable edits.

## Source-of-truth assistant

- The UI sends a trimmed snapshot with stable IDs: categories (`cat-*`), jobs (`job-*`), and bullets (`b-*`), limited to a configurable number of categories/skills/jobs/bullets to keep the prompt small.
- Expected response shape for mode=source: `{"addCategories":[{id,name}],"addSkills":[{categoryId,name}],"addBullets":[{jobId,text,skills:[]}],"jobNote":""}`. IDs must reference the snapshot; new items should include a new ID.
- Applied updates are highlighted in the Source of Truth page (new categories/skills are ringed; new bullets are shaded). Highlights persist for the session so you can see what the AI changed.

## Tests

```bash
npm test
```

Tests cover the matching/selection logic that ranks bullets against a job description and the source-of-truth persistence helpers.***

