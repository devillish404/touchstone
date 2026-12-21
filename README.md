# Touchstone

Touchstone helps instructors mark exam papers against a scheme they approve. Students see the criteria, marks and feedback for their own papers after release.

Built for Winter Hacks (WeMakeDevs x AWS Builder Center), 17–20 Dec 2026.

## Status

| Part | What works |
| --- | --- |
| Plan, rules checklist, architecture | ✅ Done ([docs/](docs/)) |
| Web app scaffold (Next.js + Turborepo + shadcn/ui) | ✅ Builds and type-checks |
| Landing page (design system: paper, red pen, gold; see [docs/DESIGN.md](docs/DESIGN.md)) | ✅ Done |
| Sign-in (Cognito): email sign-up with an emailed code, a role chosen once (instructor or student, never both) | ✅ Works against the deployed API (checked in Chrome and by `npm run live:e2e -w api`) |
| College model in the contract, v2 (courses with code, term and section hold quizzes and exams; students join a course with its code; English only) | ✅ Schemas and docs |
| Web app on the real API: every contract endpoint is called from the screens; no mock data | ✅ Works from sign-up to the student's released report. Instructors can't yet upload a copy for a student (no class list) |
| Shared contract (Zod schemas: rubric, marks, API) | ✅ Written ([docs/CONTRACT.md](docs/CONTRACT.md)) |
| PDF → page images (pdf.js, 11 tests) | ✅ Works locally and on Lambda |
| Marking rules in code: quote check, step flags, OR choices, totals | ✅ Works in tests |
| Model gateway (Bedrock Converse, Zod-checked replies, one retry) | ✅ Tested; live Claude Sonnet 4.6 calls work in Sydney |
| Marking pipeline steps (PDF → pages → read → split → mark each question → total) | ✅ Runs on AWS: a synthetic copy is read, marked, reviewed and released (`npm run live:e2e -w api`) |
| HTTP API (marking and classroom routes including courses, exams, rubric, uploads, copies, review, heatmap, agreement, role choice) | ✅ Deployed to Sydney (ap-southeast-2) |
| AWS backend (SAM template: Lambda, Step Functions, S3, DynamoDB, Cognito, HTTP API) | ✅ Deployed, with real model calls |
| Page reading (Claude on Bedrock reads the words; code finds them on the page from the ink) | ✅ Works on made-up handwriting with live calls (`npm run read:check -w api`: handwriting fonts, a tilted phone photo, deliberate mistakes). Real handwriting not yet measured |
| Screens: rubric editor, review, student report, class heatmap | ✅ Built |
| Instructor presentations | Local implementation. The visual editor and Presenter.js player opened a 25-slide local import. The new API routes still need deployment and a live generation check. |
| Deployed link (Amplify Hosting) | ⏳ Planned |

### Course presentations

Open **Presentations** in an instructor’s course. Add notes or a PDF, or select an existing question paper, marking scheme or locked rubric. Select up to six materials. Each PDF can be up to 10 MB. The selected context can contain up to eight PDF pages and 20,000 characters of notes and rubrics. The model gateway also limits the full text request to 24,000 characters.

Click a material reference to insert it into the prompt. For example, “Use @M1 to explain series circuits. Work through the example in @M2, then ask the class to predict the current.” Choose 2 to 12 slides and a theme. The draft worker uses the model gateway to request structured slide content. It checks the slide count and source tags. Instructors should check whether the cited sources support the claims.

The course editor saves up to 40 slides per presentation. Use the arrow keys to advance through steps and reveal answers. The HTML download works offline and includes speaker notes. Remove private notes before sharing.

Choose **Edit visual copy** to move and format individual objects, add images, reuse a layout or set the order of reveals. **Save project** downloads a local file. Reopen it with **Open visual project**. Visual changes stay separate from the course draft. [PowerPoint import](scripts/presenter/README.md) requires desktop PowerPoint on Windows. It uses [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) (MIT) to measure text. [fflate](https://github.com/101arrowz/fflate) (MIT) packages editable projects for [Presenter Editor](https://github.com/brianyu28/presenter/tree/main/packages/presenter-editor) 0.4.2 (GPL-3.0-or-later). The exported project uses [Vite](https://github.com/vitejs/vite) (MIT) and [TypeScript](https://github.com/microsoft/TypeScript) (Apache-2.0).

The web build packages a separate [Presenter.js](https://github.com/brianyu28/presenter) 0.14.3 player under GPL-3.0-or-later with [esbuild](https://github.com/evanw/esbuild) (MIT). The player receives JSON in a sandboxed frame. Each HTML export includes its player source, build instructions, licence and upstream source link in the `player-source` block. The [player and build script](apps/web/presenter/) are separate from the course editor.

The API uses the existing asynchronous draft function. Deploy the API and draft worker together before publishing the web update. The instructor’s saved course materials and presentations use the existing table and private file bucket.

### Classroom pilot (a separate stack, `touchstone-pilot`, also in Sydney)

| Part | What works |
| --- | --- |
| [Demo](https://bvbo1w6z25.execute-api.ap-southeast-2.amazonaws.com/sign-in) | Instructors and students can explore synthetic coursework without AWS credentials. |
| [Classroom](https://bvbo1w6z25.execute-api.ap-southeast-2.amazonaws.com/live) | Cognito sign-in, courses, enrolment by code, exams, uploads, review and release run in Sydney. Operators create synthetic logins with the [pilot instructions](docs/classroom-pilot.md). |
| Rubrics | Textract reads a numbered English paper and solution. Code extracts matching questions and explicit mark allocations. Instructors edit, lock and version the scheme. |
| Marking | The pilot checks legible objective answers against explicit keys. For short English explanations, DeBERTa suggests marks against each criterion. Instructors confirm them and resolve uncertain readings. Code verifies automatic evidence, limits marks and computes totals. |
| Reports | Instructors see the mean, lost marks per topic and percentages by criterion. Students see their own released scores, missed criteria and feedback. |
| Generative models | The Bedrock gateway has unit tests. The pilot project refused live model access. The deployed model runs inside the Sydney marking Lambda. |
| Validation | Live tests used typed synthetic PDFs. Handwriting accuracy, Indian-language performance and institutional isolation remain unverified. |

## How the pilot works

One instructor owns a course section. A student joins once and can submit a paper for each open exam. The instructor locks a marking scheme before submissions open. Locked versions are immutable. Changing a scheme creates a new version. Instructors must regrade existing scripts under that version before release.

The service stores word positions from optical character recognition (OCR). Clear labels such as Q1 identify the words belonging to each question. Regrading can reuse the transcript. The pilot uses the approved criteria for the specific exam and question. It does not train a model on submissions.

The [pilot guide](docs/classroom-pilot.md) describes the supported inputs, usage limits, deployment and validation plan. The diagram below shows the target architecture. The pilot currently serves Next.js on EC2 and runs the backend with AWS SAM.

## Architecture

![Architecture](docs/architecture.png)

To redraw after changes: `node scripts/architecture.cjs docs/architecture.svg`, then export the SVG to `docs/architecture.png`.

## Tech stack

| Layer | Tech |
| --- | --- |
| Monorepo | Turborepo, npm workspaces (scaffolded with Better-T-Stack) |
| Web app | Next.js 16 (App Router), React 19, TypeScript |
| UI | Tailwind CSS 4, shadcn/ui on Base UI (`packages/ui`), VengeanceUI components, framer-motion; planned: OpenUI for the instructor chat |
| Hosting | Amazon EC2 behind an API Gateway private integration |
| Login | **Amazon Cognito** |
| API | **Amazon API Gateway** + **AWS Lambda** (Node.js 22, TypeScript) |
| Infrastructure as code | **AWS SAM** |
| Marking pipeline | **AWS Step Functions** (every copy, and every question, in parallel) |
| Storage | **Amazon S3** (scans, private) + **Amazon DynamoDB** |
| AI | **Amazon Bedrock** (Claude Sonnet 4.6) for reading pages, drafting rubrics and suggesting marks. The classroom pilot was deployed earlier with Amazon Textract and DeBERTa instead |
| PDF / images | pdf.js (renders pages), @napi-rs/canvas (WebP images) |
| Contract | Zod schemas shared by the web app and the Lambdas |
| Monitoring | Amazon CloudWatch and application request counters |

**Rule:** Next.js only displays pages and calls our API. All business logic lives in the Lambdas behind API Gateway.

### Where AWS fits

| AWS service | What it does in Touchstone |
| --- | --- |
| EC2 and API Gateway | Serve the web app over HTTPS |
| Cognito | Instructor and student sign-in |
| API Gateway + Lambda | The app's API and all marking logic |
| Step Functions | Runs the per-copy pipeline: prepare → read → split → mark → verify → save |
| S3 | Question papers and scanned copies (private, short-lived upload links) |
| DynamoDB | Courses, exams, locked rubrics, marks, instructor overrides |
| Bedrock | Claude reads each page, drafts rubrics, splits answers and suggests marks. Every call goes through one gateway |
| SAM CLI | Builds and deploys the whole backend |
| CloudWatch | Records operational logs |

---

## Setup

### Prerequisites

- **Node.js 22+** and **npm 11+**
- **Git**
- For the backend: **AWS CLI v2**, **AWS SAM CLI** (no Docker needed), and an AWS account signed in with `aws login`, region `ap-southeast-2` (Sydney: the only region this AWS account allows on its plan), with Bedrock access only for optional generative tasks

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
| `npm run pdf:pages -w api -- <file.pdf>` | Turns a PDF into page images locally; output in `apps/api/.out/` (gitignored) |
| `npm run bundle -w api` | Bundles every Lambda into `apps/api/dist/` (esbuild; the PDF Lambdas get Linux arm64 pdf.js and canvas) |
| `npm run deploy -w api` | Bundles, then `sam deploy` (stack `touchstone-dev`, `ap-southeast-2`, real model calls; see `apps/api/samconfig.toml`) |
| `npm run model:smoke -w api` | One real Bedrock marking call on a made-up question, to check model access |
| `npm run read:check -w api` | Reads made-up handwriting pages with real Bedrock calls and compares the words and their positions with the truth |
| `npm run env:generate` | Regenerates typed env variables from `apps/web/.env.schema` (varlock) |

### Environment variables

The variables are declared in `apps/web/.env.schema` (committed, with no values). Put real values in `apps/web/.env`, which is gitignored. **Never commit `.env` files or AWS keys.**

### Project structure

```
touchstone/
├── apps/
│   ├── web/              Next.js app
│   └── api/              SAM template, Lambda handlers and grading pipeline
├── packages/
│   ├── shared/           the contract: Zod schemas used by web and api
│   ├── ui/               shared shadcn/ui components and styles
│   └── config/           shared TypeScript config
├── docs/
│   ├── CONTRACT.md       schemas, marking rules and API in plain words
│   ├── PLAN.md           team plan and work list
│   ├── RULES.md          hackathon rules checklist
│   └── architecture.*    diagram (png, svg)
├── scripts/              repo scripts (diagram generator)
├── .agents/skills/       agent skills for the team's AI coding tools
└── .claude/skills/       the same skills for Claude Code
```

---

## Team workflow

- **Contract first:** shared types and API shapes are agreed in `packages/shared` before any feature code uses them.
- **One branch per feature**, merged into `main` often, with small commits written in plain language.
- **Freeze tags** (`freeze-HHMM`) mark known-good builds, so there's always a working version to record the demo from.
- **Agent skills:** `.agents/skills` and `.claude/skills` hold shared instructions for AI coding tools (React and Next.js practices, web design guidelines, shadcn, Turborepo). Listed in `skills-lock.json`.
- **AI tool rules:** [AGENTS.md](AGENTS.md) holds the project rules for every AI coding tool (`CLAUDE.md` points to it).

## Privacy

The pilot accepts synthetic examples only. Leave names, IDs and real scans out of uploads, repository files and recordings. The app does not automatically remove identifying information. Keep AWS credentials and environment files out of version control.

## Hackathon

- **Event:** Winter Hacks, Bharat Builds Tour (WeMakeDevs x AWS Builder Center). Theme: winter and the festive season.
- **Build window:** 17 Dec 2026, 8:00 AM IST to 20 Dec 2026, midnight IST. This repo was created and every commit was made inside that window.
- **Rules checklist:** [docs/RULES.md](docs/RULES.md)
- **Submission:** this repo, a demo video under 3 minutes, and a writeup covering the problem, the build, where AWS fits and the AI tools used.

## AI tools used

- **Claude Code** (Claude Opus 5.5): planning, scaffolding, code and docs.
- OpenAI Codex for the architecture review, classroom pilot, grading rules, course presentations, tests and AWS deployment.
- Claude Sonnet 4.6 on Amazon Bedrock, inside the app: page reading, rubric drafts, answer splitting and mark suggestions.
- Amazon Textract for OCR in the pilot.
- [DeBERTa-v3-base trained on MNLI, FEVER and ANLI](https://huggingface.co/MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli) (MIT), using the [Xenova ONNX conversion](https://huggingface.co/Xenova/DeBERTa-v3-base-mnli-fever-anli) for provisional marks on open responses.

## Credits

- Scaffolded with [Better-T-Stack](https://github.com/AmanVarshney01/create-better-t-stack) (MIT).
- [Zod](https://zod.dev) (MIT) for the shared schemas; [tsx](https://github.com/privatenumber/tsx) (MIT) to run TypeScript scripts.
- [AWS SDK for JavaScript v3](https://github.com/aws/aws-sdk-js-v3) (Apache-2.0) for the deployed services and the Bedrock gateway.
- [AWS Amplify JS](https://github.com/aws-amplify/amplify-js) (`aws-amplify`, `@aws-amplify/adapter-nextjs`, Apache-2.0) for Cognito sign-in in the web app; [server-only](https://www.npmjs.com/package/server-only) (MIT) to keep server code out of the browser.
- [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT) and [Hugging Face Tokenizers](https://github.com/huggingface/tokenizers.js) (Apache-2.0) for model execution and text processing.
- [Playwright](https://github.com/microsoft/playwright) (Apache-2.0) for local browser verification.
- [pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0) to render PDF pages; [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) (MIT) to draw and encode page images. The ruler printed for the page reader uses Liberation Sans (SIL Open Font License), which ships with pdf.js.
- UI: [shadcn/ui](https://ui.shadcn.com) (MIT), [Base UI](https://base-ui.com) (MIT), [Lucide](https://lucide.dev) icons (ISC).
- [VengeanceUI](https://github.com/Ashutoshx11/VengeanceUI) (MIT): `stagger-text`, `animated-number`, `faq-accordion` and `copy-button` (restyled), in `packages/ui/src/components`. They use [framer-motion](https://github.com/motiondivision/motion) (MIT).
- Fonts from Google Fonts, all under the SIL Open Font License: [Gloock](https://fonts.google.com/specimen/Gloock), [Mukta](https://fonts.google.com/specimen/Mukta), [Kalam](https://fonts.google.com/specimen/Kalam), [Martian Mono](https://fonts.google.com/specimen/Martian+Mono).
- Agent skills (instructions for AI coding tools, not app code): vercel-labs/agent-skills, shadcn/ui, vercel/turborepo.
- Planned, and credited here once added: [OpenUI](https://github.com/thesysdev/openui) (MIT) for the instructor chat.

## Licence

MIT. See [LICENSE](LICENSE).
