# Touchstone

> Every answer, tested against the touchstone.

For centuries, goldsmiths tested gold by rubbing it on a touchstone. Touchstone does the same for answer sheets. It marks handwritten pre-board copies step by step against the school's own locked rubric, and shows the line that earned each mark. It asks the teacher only about the marks it's unsure of, then shows each student exactly where they lost marks before the board exams.

**Status:** being built during Winter Hacks (WeMakeDevs x AWS Builder Center), 17–20 Dec 2026. Right now it's the plan, the architecture and the web app scaffold. The diagram below is the target design, not yet what runs.

![Architecture](docs/architecture.png)

## How it decides
The model reads and suggests; the locked rubric and our code decide. A model reads the handwriting and proposes a mark for each rubric step, with a quote and a confidence level. Plain code then checks that the quote really appears in the answer, keeps marks within the rubric, adds up totals and flags anything doubtful for the teacher. No evidence, no mark.

## Stack
Planned: Next.js + TypeScript on AWS Amplify Hosting · Cognito · API Gateway + Lambda (Node.js 22, TypeScript) via AWS SAM · Step Functions · S3 · DynamoDB · Amazon Bedrock · Amazon Textract. Monorepo with Turborepo. See [docs/PLAN.md](docs/PLAN.md).

## Run it
```bash
npm install
npm run dev:web   # web app on http://localhost:3001
```

## Privacy
These are real minors' papers. No names, roll numbers or real scans are ever committed. Real copies live only in a private S3 bucket. The repo holds only synthetic sample copies.

## Hackathon
- Rules checklist: [docs/RULES.md](docs/RULES.md)
- Commit history starts after the event opened (17 Dec 2026, 8 AM IST).

## Credits
- Scaffolded with [Better-T-Stack](https://github.com/AmanVarshney01/create-better-t-stack) (MIT).
- UI: [shadcn/ui](https://ui.shadcn.com) (MIT).
- Agent skills (instructions for AI coding tools, not app code): vercel-labs/agent-skills and shadcn/ui.
- Planned and credited here once added: [VengeanceUI](https://www.vengenceui.com) components, [OpenUI](https://github.com/thesysdev/openui) (MIT) for the teacher chat.

## AI tools used
- Claude Code (Claude Opus 5.5): planning, scaffolding, code and docs.

## Licence
MIT. See [LICENSE](LICENSE).
