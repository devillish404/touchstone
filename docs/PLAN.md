# Touchstone: team plan (Winter Hacks, WeMakeDevs x AWS)

## The idea

- Touchstone evaluates handwritten college answer books (quizzes, mid-sems, end-sems) step by step against a rubric the instructor locks. Each mark comes with the student's own line as evidence.
- Winter angle: late November to December is end-semester season in Indian colleges. Instructors and TAs evaluate stacks of answer books over the winter break, and students need to know where they lost marks before the next semester starts in January.
- Scope: answers in English, with steps or value points to check (physics, maths, engineering numericals and derivations, theory answers). Diagrams come later.
- Decided 17 Dec: moved from schools to colleges. The contract went to schema v2 (courses with code, term and section; no class levels or fixed subjects; English only). On screen the `teacher` role is called Instructor.
- Rule we stick to: "the model reads and suggests, code decides". AI never adds up totals, and no evidence means no mark.

## Hackathon rules we must follow

- Build only between Thu 17 Dec, 8 AM IST and Sun 20 Dec, midnight IST. The repo history must match these dates, or the whole team is disqualified.
- Each of us registers with our own account. Verify student status on AWS Builder Center (SheerID) as soon as possible.
- AWS must be used **and shown in the video**.
- Submit one public repo, a YouTube video under 3 minutes (unlisted is fine, but it must open signed out), and a writeup covering the problem, the build, where AWS fits, and the AI tools we used.
- Credit any open-source code we use. Never commit real student scans or names.

## Product flow

1. The instructor makes a course for each course offering and section (e.g. EEE101 Electrical Sciences, Semester 1, Section 2) and shares its join code; students join once. Inside the course, the instructor adds a quiz, mid-sem or end-sem and uploads its question paper (and the marking scheme, if there is one).
2. AI drafts a step rubric per question and suggests extra points. The instructor edits and locks it.
3. The instructor uploads the section's scanned answer books, or each student uploads their own.
4. The pipeline reads the handwriting, splits it by question, and marks every step: full, partial or none, with a quote, a confidence level and a mistake tag.
5. Code verifies each quote, adds up totals and flags doubtful marks. The instructor reviews only those.
6. Outputs: a student report showing where marks were lost, a heatmap for the section, and weak topics.

## Stack (all TypeScript)

- Monorepo: Turborepo (scaffolded with Better-T-Stack), npm workspaces.
- Frontend: Next.js (App Router) + TypeScript, Tailwind, shadcn/ui + VengeanceUI, OpenUI for the instructor chat. Hosted on AWS Amplify Hosting.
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
3. Handwriting benchmark: 5–10 real anonymised college answer-book pages across the candidate Bedrock models.
4. Pipeline: prepare, read, split, mark, verify, save.
5. Rubric builder and editor.
6. Screens: upload, review (scan beside marks), student report, section heatmap.
7. Analytics: weak topics and lost-mark reasons.
8. Honest measurement: agreement with the instructor's marks on real answer books.
9. Ship: tests, fixture mode, freeze tags, README, writeup, video (last day).

## Team split (to be decided)

- A: handwriting reading and benchmark. B: marking quality and rubric. C: React screens. D: AWS pipeline and deploy.
