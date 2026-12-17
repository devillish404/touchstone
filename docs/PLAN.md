# Touchstone: team plan (Winter Hacks, WeMakeDevs x AWS)

## The idea

- Touchstone marks handwritten answer sheets step by step against a rubric the teacher locks. Each mark comes with the student's own line as evidence.
- Winter angle: December to February is pre-board season. Teachers mark stacks of copies over the break, and students need to know where they lost marks before the boards (assumed April 2027).
- Subjects: science and maths in English; Hindi papers fully in Hindi (as an option). Diagrams come later.
- Rule we stick to: "the model reads and suggests, code decides". AI never adds up totals, and no evidence means no mark.

## Hackathon rules we must follow

- Build only between Thu 17 Dec, 8 AM IST and Sun 20 Dec, midnight IST. The repo history must match these dates, or the whole team is disqualified.
- Each of us registers with our own account. Verify student status on AWS Builder Center (SheerID) as soon as possible.
- AWS must be used **and shown in the video**.
- Submit one public repo, a YouTube video under 3 minutes (unlisted is fine, but it must open signed out), and a writeup covering the problem, the build, where AWS fits, and the AI tools we used.
- Credit any open-source code we use. Never commit real student scans or names.

## Product flow

1. The teacher makes a course for each class and subject (e.g. Class 10 B Science) and shares its join code; students join once. Inside the course, the teacher adds an exam and uploads its question paper (and the marking scheme, if there is one).
2. AI drafts a step rubric per question and suggests extra points. The teacher edits and locks it.
3. The teacher uploads a whole class of scanned copies.
4. The pipeline reads the handwriting, splits it by question, and marks every step: full, partial or none, with a quote, a confidence level and a mistake tag.
5. Code verifies each quote, adds up totals and flags doubtful marks. The teacher reviews only those.
6. Outputs: a student report showing where marks were lost, a class heatmap, and weak topics.

## Stack (all TypeScript)

- Monorepo: Turborepo (scaffolded with Better-T-Stack), npm workspaces.
- Frontend: Next.js (App Router) + TypeScript, Tailwind, shadcn/ui + VengeanceUI, OpenUI for the teacher chat. Hosted on AWS Amplify Hosting.
- Rule: no business logic in Next.js. Every request goes to API Gateway → Lambda.
- Login: Cognito (Amplify UI `<Authenticator>` in the browser).
- API: API Gateway + Node.js 22 TypeScript Lambdas, deployed with the SAM CLI.
- Pipeline: Step Functions (copies and questions run in parallel).
- Storage: S3 (scans) and DynamoDB (everything else).
- AI: Bedrock vision models (picked by our own benchmark) and Textract (word positions). PDFs become page images with pdf.js and @napi-rs/canvas (mupdf was dropped: it is AGPL).
- Contract: Zod schemas in `packages/shared`, used by both the frontend and the Lambdas.
- Fixture mode: the app runs without AWS on recorded outputs (for dev and as a demo backup).
- Diagram: `docs/architecture.png` (source: `docs/architecture.svg`, made by `scripts/architecture.cjs`).

## Work list (dependency order)

1. Setup: repo, `.env` gitignored, AWS CLI access, budget alert.
2. Contract: `docs/CONTRACT.md` and `shared/` schemas (rubric, marks, API) before any feature code.
3. Handwriting benchmark: 5–10 real anonymised pages, Hindi included, across the candidate Bedrock models.
4. Pipeline: prepare, read, split, mark, verify, save.
5. Rubric builder and editor.
6. Screens: upload, review (scan beside marks), student report, class heatmap.
7. Analytics: weak topics and lost-mark reasons.
8. Honest measurement: agreement with the teacher's marks on real copies.
9. Ship: tests, fixture mode, freeze tags, README, writeup, video (last day).

## Team split (to be decided)

- A: handwriting reading and benchmark. B: marking quality and rubric. C: React screens. D: AWS pipeline and deploy.
