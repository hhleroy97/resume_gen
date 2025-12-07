# Resume Builder (local)

Minimal Next.js UI to paste a job description and generate an editable resume from `jobs-w-skills.json`.

## Setup

```bash
npm install
npm run dev
```

Then open http://localhost:3000 and paste a job description.

## How it works

- API route `/api/generate-resume` loads `jobs-w-skills.json`, scores bullets/skills against your pasted description, and returns a draft (summary, skills, experiences).
- API response includes a fit summary plus per-bullet scores showing how each line maps to the job description.
- UI shows the draft (summary, fit summary, skills, scored bullets), lets you edit inline, save named drafts, and copy or download plain text (scores included).
- Saved resumes are stored locally in your browser (left sidebar). Click an entry to reload it; names default from the job description line you pasted.

## Tests

```bash
npm test
```

Tests cover the matching/selection logic that ranks bullets against a job description.***

