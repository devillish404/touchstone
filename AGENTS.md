# AGENTS.md: project rules for AI coding tools

Rules for every AI tool used on Touchstone (Claude Code, Codex, Cursor, Copilot, ChatGPT…). Read this before changing anything. Humans: this is the short version of [docs/PLAN.md](docs/PLAN.md) and [docs/RULES.md](docs/RULES.md).

## What we're building
Touchstone evaluates handwritten **college** answer books (English; quizzes, mid-sems, end-sems) step by step against a rubric the instructor locks. Instructors run courses (code, term, section); students join a course with its code. On screen the `teacher` role is called **Instructor**. Each mark carries a quote from the student's answer as evidence. Built for Winter Hacks (WeMakeDevs x AWS). The deadline is **20 Dec 2026, midnight IST**.

## Stack (TypeScript everywhere)
- Monorepo: Turborepo + npm workspaces. Use **npm**, not pnpm, yarn or bun.
- `apps/web`: Next.js 16 (App Router), React 19, Tailwind 4. Hosted on AWS Amplify Hosting.
- `packages/ui`: shared shadcn/ui components (Base UI). Add primitives with `npx shadcn@latest add <name>`.
- VengeanceUI (`npx shadcn@latest add @vengeanceui/<name>`): use it only for showy pieces (hero, animated cards, bento grids). Don't add a second button, input or other basic control. Credit each component added in the README.
- `apps/api` (planned): AWS SAM, Node.js 22 TypeScript Lambdas, Step Functions, S3, DynamoDB, Cognito, Bedrock, Textract.
- `packages/shared` (planned): Zod schemas. **The contract between web and api.**
- Next.js 16 differs from older versions: check `apps/web/AGENTS.md` and `node_modules/next/dist/docs/` before writing Next.js code.

## Architecture rules
1. **The model suggests, code decides.** AI reads handwriting and proposes marks with a quote and a confidence level. Plain code verifies the quote exists, keeps marks within the rubric, adds up totals and flags doubtful marks. Never let a model add up totals or skip the evidence check.
2. **No business logic in Next.js.** No API routes or server actions with app logic. The web app calls API Gateway → Lambda.
3. **Contract first.** Change the Zod schema in `packages/shared` before changing what the web app or the api sends. Both sides import from it, and nobody redefines its types locally.
4. **All AI calls go through the model gateway** (one module, Bedrock Converse API). Model output is checked with Zod and never trusted unchecked.
5. **Fixture mode must keep working.** The app runs with no AWS on recorded outputs.

## Design (every web screen)
- **Follow [docs/DESIGN.md](docs/DESIGN.md)**: the "examiner's desk" look (paper, blue ink, red pen, gold proof; dark = the touchstone). The landing page is the reference.
- Use the tokens and utilities in `packages/ui/src/styles/globals.css` (`ink`, `redpen`, `gold`, `.ruled`, `.grain`, `.streak`, `font-display`, `font-hand`…). No new colours, fonts or rounded "card soup".
- Colour says who wrote it: ink = student/AI, red pen = teacher, gold = evidence, plain foreground = code.
- Check light + dark, desktop + mobile, and run the `web-design-guidelines` skill before showing a page. Each page is shown to the human and approved before it is committed.

## Privacy (hard rules)
- Answer books are real students' data. **Never** commit real scans, student names, roll numbers, student IDs or college names. Only synthetic samples go in `fixtures/`.
- Never commit `.env` files, AWS keys or tokens. Never print secrets in logs or chat.
- Never create or ask for AWS root access keys. Humans run AWS login themselves.

## Git and hackathon rules
- **Don't commit or push without the human's explicit OK.** Show the files and the message first.
- Small commits with plain-language messages. One branch per feature, merged into `main`.
- Freeze tags `freeze-HHMM` mark known-good builds. Only humans create them.
- Every commit must fall inside the event window (17 Dec 2026, 8 AM IST to 20 Dec 2026, midnight IST).
- The README must only claim what actually works. Update its status table when something starts working.
- Credit every third-party library or component, with a licence that allows our use.
- Every AI tool used must be listed in the README under "AI tools used".

## Commands
```bash
npm install
npm run dev:web       # web app on http://localhost:3001
npm run build
npm run check-types
```
Run `npm run check-types` and `npm run build` before asking to commit.

## Skills
Shared agent skills live in `.agents/skills` (and `.claude/skills` for Claude Code): web-design-guidelines, vercel-react-best-practices, vercel-composition-patterns, shadcn, turborepo. They're listed in `skills-lock.json`.
