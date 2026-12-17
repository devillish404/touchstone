# Touchstone

> Every answer, tested against the touchstone.

For centuries, goldsmiths tested gold by rubbing it on a touchstone. Touchstone does the same for answer sheets. It evaluates handwritten college answer books step by step against the instructor's own locked rubric, and shows the line that earned each mark. It asks the instructor only about the marks it's unsure of, then shows each student exactly where they lost marks before the next semester starts.

Built for **Winter Hacks** (WeMakeDevs x AWS Builder Center), 17–20 Dec 2026.

---

## Status

| Part | State |
| --- | --- |
| Plan, rules checklist, architecture | ✅ Done ([docs/](docs/)) |
| Web app scaffold (Next.js + Turborepo + shadcn/ui) | ✅ Builds and type-checks |
| Landing page (design system: paper, red pen, gold; see [docs/DESIGN.md](docs/DESIGN.md)) | ✅ Done |
| Sign-in (Cognito): email sign-up with an emailed code, a role chosen once (instructor or student, never both), one-click demo desks | ✅ Works against the deployed API (checked in Chrome and by `npm run live:e2e -w api`) |
| College model in the contract, v2 (courses with code, term and section hold quizzes and exams; students join a course with its code; English only) | ✅ Schemas, fixture and docs |
| Web app on the real API (`NEXT_PUBLIC_DATA_MODE=live`): every contract endpoint is called from the screens; fixture mode still runs with no AWS | ✅ Full flow passes 46/46 checks against the deployed stack: course, exam, uploads to S3, rubric draft and lock, join, hand-in, marking, review, release, student report. Instructors can't yet upload a copy for a student (no class list) |
| Shared contract (Zod schemas: rubric, marks, API) | ✅ Written and checked against a synthetic fixture ([docs/CONTRACT.md](docs/CONTRACT.md)) |
| PDF → page images (pdf.js, runs locally, 11 tests) | ✅ Works locally; not yet on Lambda |
| Marking rules in code: quote check, step flags, OR choices, totals | ✅ Works locally (tests rebuild the demo result exactly); not yet on Lambda |
| Model gateway (Bedrock Converse, Zod-checked replies, one retry, fixture mode) | ✅ Works in fixture mode; a live Claude Sonnet 4.6 call in Sydney passes the smoke test |
| Marking pipeline steps (PDF → pages → Textract → split → mark each question → total) | ✅ Runs end to end on AWS (Step Functions) in fixture mode |
| HTTP API (every contract route: courses, exams, rubric, uploads, copies, review, heatmap, agreement, role choice) | ✅ 85 tests; deployed to Sydney (ap-southeast-2) |
| AWS backend (SAM template: Lambda, Step Functions, S3, DynamoDB, Cognito, HTTP API) | ✅ Deployed and running the marking pipeline on AWS with recorded model outputs (fixture mode) |
| Handwriting reading + step marking on real scans (Bedrock, Textract) | ⏳ Not yet run live: Textract is blocked on our AWS account |
| Screens: rubric editor, review, student report, class heatmap | ✅ Built, on fixture and live data |
| Deployed link (Amplify Hosting) | ⏳ Planned |

This table is updated as things start working. The architecture diagram below is the target design.

---

## Why this winter

In Indian colleges, winter is end-semester season. End-sems run through late November and December, and instructors and TAs evaluate stacks of answer books over the winter break, with grades due before the next semester starts in January. Students usually get back a bare number, with no idea which step cost them marks. Touchstone evaluates those answer books against the instructor's own marking scheme, shows where every mark went, and points each student to their weak topics before the next semester.

**Who it's for:** college instructors and TAs evaluating quizzes, mid-sems and end-sems, and the students who get those answer books back.

## What it does (target)

1. **Courses and exams.** The instructor makes a course for each course offering and section (e.g. EEE101 Electrical Sciences, Semester 1, Section 2) and shares its join code; students join once. Each quiz, mid-sem or end-sem lives inside its course.
2. **Rubric from the question paper.** The instructor uploads the question paper (and the marking scheme, if there is one). AI drafts a step-by-step rubric and suggests extra points that would earn marks. The instructor edits it and **locks** it.
3. **Marks a whole section.** The instructor uploads scanned answer books (or students upload their own). Touchstone reads the handwriting (English), splits it by question, and marks every rubric step.
4. **No evidence, no mark.** Each step gets full, partial or no marks, a **quote from the student's answer**, a confidence level and a mistake tag (omitted, wrong concept, calculation slip, incomplete, missing unit).
5. **Asks only when unsure.** Low-confidence marks are flagged. The instructor reviews only those, with the scan beside the marks, and approves or overrides them.
6. **Where marks were lost.** Each student gets a report showing the step, the reason and the evidence. The instructor gets a heatmap of which steps the whole section missed, plus weak topics for the next semester.

## How it decides

**The model reads and suggests; the locked rubric and our code decide.**

| Done by AI (Amazon Bedrock) | Done by plain code |
| --- | --- |
| Reading handwriting | Checking that every quote really appears in the answer |
| Drafting a rubric from the question paper | Keeping marks within the rubric's limits |
| Proposing a mark, a quote and a confidence level per step | Adding up totals |
| Wording feedback | Flagging low-confidence marks for the instructor |
| | Heatmap, weak topics, rankings |

---

## Architecture

![Architecture](docs/architecture.png)

To redraw after changes: `node scripts/architecture.cjs docs/architecture.svg`, then export the SVG to `docs/architecture.png`.

## Tech stack

| Layer | Tech |
| --- | --- |
| Monorepo | Turborepo, npm workspaces (scaffolded with Better-T-Stack) |
| Web app | Next.js 16 (App Router), React 19, TypeScript |
| UI | Tailwind CSS 4, shadcn/ui on Base UI (`packages/ui`), VengeanceUI components, framer-motion; planned: OpenUI for the instructor chat |
| Hosting | **AWS Amplify Hosting** |
| Login | **Amazon Cognito** |
| API | **Amazon API Gateway** + **AWS Lambda** (Node.js 22, TypeScript) |
| Infrastructure as code | **AWS SAM** |
| Marking pipeline | **AWS Step Functions** (every copy, and every question, in parallel) |
| Storage | **Amazon S3** (scans, private) + **Amazon DynamoDB** |
| AI | **Amazon Bedrock** (vision models, chosen by our own handwriting benchmark) + **Amazon Textract** (word positions for highlighting evidence) |
| PDF / images | pdf.js (renders pages), @napi-rs/canvas (WebP images) |
| Contract | Zod schemas shared by the web app and the Lambdas |
| Monitoring | Amazon CloudWatch, AWS Budgets |

**Rule:** Next.js only displays pages and calls our API. All business logic lives in the Lambdas behind API Gateway.

### Where AWS fits

| AWS service | What it does in Touchstone |
| --- | --- |
| Amplify Hosting | Serves the web app at the public link |
| Cognito | Instructor and student sign-in |
| API Gateway + Lambda | The app's API and all marking logic |
| Step Functions | Runs the per-copy pipeline: prepare → read → split → mark → verify → save |
| S3 | Question papers and scanned copies (private, short-lived upload links) |
| DynamoDB | Courses, exams, locked rubrics, marks, instructor overrides |
| Bedrock | Reads handwriting, drafts rubrics, proposes step marks |
| Textract | Finds where words sit on the page, so evidence can be highlighted |
| SAM CLI | Builds and deploys the whole backend |
| CloudWatch + Budgets | Logs and spending alerts |

---

## Setup

### Prerequisites

- **Node.js 22+** and **npm 11+**
- **Git**
- For the backend: **AWS CLI v2**, **AWS SAM CLI** (no Docker needed), and an AWS account signed in with `aws login`, region `ap-southeast-2` (Sydney: the only region this AWS account allows on its plan), with Bedrock model access for live marking

### Run the web app

```bash
git clone https://github.com/devillish404/touchstone.git
cd touchstone
npm install
npm run dev:web        # http://localhost:3001
```

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts every app in dev mode (Turborepo) |
| `npm run dev:web` | Starts only the web app on port 3001 |
| `npm run build` | Production build of every package |
| `npm run check-types` | TypeScript check across the monorepo |
| `npm test` | Runs every package's tests |
| `npm run pdf:pages -w api -- <file.pdf>` | Turns a PDF into page images locally (`--demo` for a synthetic one); output in `apps/api/.out/` (gitignored) |
| `npm run check-fixtures` | Validates `fixtures/` against the contract and re-checks every total |
| `npm run bundle -w api` | Bundles every Lambda into `apps/api/dist/` (esbuild; the PDF Lambdas get Linux arm64 pdf.js and canvas) |
| `npm run deploy -w api` | Bundles, then `sam deploy` (stack `touchstone-dev`, `ap-southeast-2`, fixture mode by default; see `apps/api/samconfig.toml`) |
| `npm run model:smoke -w api` | One real Bedrock marking call on the synthetic demo, to check model access |
| `npm run env:generate` | Regenerates typed env variables from `apps/web/.env.schema` (varlock) |

### Environment variables

The variables are declared in `apps/web/.env.schema` (committed, with no values). Put real values in `apps/web/.env`, which is gitignored. **Never commit `.env` files or AWS keys.**

### Project structure

```
touchstone/
├── apps/
│   ├── web/              Next.js app
│   └── api/              backend code (PDF → pages so far; SAM Lambdas planned)
├── packages/
│   ├── shared/           the contract: Zod schemas used by web and api
│   ├── ui/               shared shadcn/ui components and styles
│   └── config/           shared TypeScript config
├── docs/
│   ├── CONTRACT.md       schemas, marking rules and API in plain words
│   ├── PLAN.md           team plan and work list
│   ├── RULES.md          hackathon rules checklist
│   └── architecture.*    diagram (png, svg)
├── fixtures/             synthetic sample exams (no real data)
├── scripts/              repo scripts (diagram generator)
├── .agents/skills/       agent skills for the team's AI coding tools
└── .claude/skills/       the same skills for Claude Code
```

Planned: the SAM template and Lambda handlers in `apps/api`.

---

## Team workflow

- **Contract first:** shared types and API shapes are agreed in `packages/shared` before any feature code uses them.
- **One branch per feature**, merged into `main` often, with small commits written in plain language.
- **Freeze tags** (`freeze-HHMM`) mark known-good builds, so there's always a working version to record the demo from.
- **Agent skills:** `.agents/skills` and `.claude/skills` hold shared instructions for AI coding tools (React and Next.js practices, web design guidelines, shadcn, Turborepo). Listed in `skills-lock.json`.
- **AI tool rules:** [AGENTS.md](AGENTS.md) holds the project rules for every AI coding tool (`CLAUDE.md` points to it).

## Privacy

These are real students' answer books.

- No names, roll numbers or real scans are ever committed, shown in the video or put anywhere public.
- Scans start after the cover page, so no name, roll number or student ID is ever uploaded. Student accounts in the demo are mock data.
- Real copies live only in a private S3 bucket. The repo holds only synthetic sample copies.
- Amazon Bedrock doesn't use prompts or outputs to train models.

## Hackathon

- **Event:** Winter Hacks, Bharat Builds Tour (WeMakeDevs x AWS Builder Center). Theme: winter and the festive season.
- **Build window:** 17 Dec 2026, 8:00 AM IST to 20 Dec 2026, midnight IST. This repo was created and every commit was made inside that window.
- **Rules checklist:** [docs/RULES.md](docs/RULES.md)
- **Submission:** this repo, a demo video under 3 minutes, and a writeup covering the problem, the build, where AWS fits and the AI tools used.

## AI tools used

- **Claude Code** (Claude Opus 5.5): planning, scaffolding, code and docs.
- *Teammates: add the tools you use here before submission.*

## Credits

- Scaffolded with [Better-T-Stack](https://github.com/AmanVarshney01/create-better-t-stack) (MIT).
- [Zod](https://zod.dev) (MIT) for the shared schemas; [tsx](https://github.com/privatenumber/tsx) (MIT) to run TypeScript scripts.
- [AWS SDK for JavaScript v3](https://github.com/aws/aws-sdk-js-v3) (Apache-2.0) to call Bedrock.
- [AWS Amplify JS](https://github.com/aws-amplify/amplify-js) (`aws-amplify`, `@aws-amplify/adapter-nextjs`, Apache-2.0) for Cognito sign-in in the web app; [server-only](https://www.npmjs.com/package/server-only) (MIT) to keep server code out of the browser.
- [pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0) to render PDF pages; [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) (MIT) to draw and encode page images.
- UI: [shadcn/ui](https://ui.shadcn.com) (MIT), [Base UI](https://base-ui.com) (MIT), [Lucide](https://lucide.dev) icons (ISC).
- [VengeanceUI](https://github.com/Ashutoshx11/VengeanceUI) (MIT): `stagger-text`, `animated-number`, `faq-accordion` and `copy-button` (restyled), in `packages/ui/src/components`. They use [framer-motion](https://github.com/motiondivision/motion) (MIT).
- Fonts from Google Fonts, all under the SIL Open Font License: [Gloock](https://fonts.google.com/specimen/Gloock), [Mukta](https://fonts.google.com/specimen/Mukta), [Kalam](https://fonts.google.com/specimen/Kalam), [Martian Mono](https://fonts.google.com/specimen/Martian+Mono).
- Agent skills (instructions for AI coding tools, not app code): vercel-labs/agent-skills, shadcn/ui, vercel/turborepo.
- Planned, and credited here once added: [OpenUI](https://github.com/thesysdev/openui) (MIT) for the instructor chat.

## Licence

MIT. See [LICENSE](LICENSE).
