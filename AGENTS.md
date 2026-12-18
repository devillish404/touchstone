# AGENTS.md: project rules for AI coding tools

Rules for every AI tool used on Touchstone (Claude Code, Codex, Cursor, Copilot, ChatGPT…). Read this before changing anything. Humans: this is the short version of [docs/PLAN.md](docs/PLAN.md) and [docs/RULES.md](docs/RULES.md).

## What we're building
Touchstone evaluates handwritten **college** answer books (English; quizzes, mid-sems, end-sems) step by step against a rubric the instructor locks. Instructors run courses (code, term, section); students join a course with its code. On screen the `teacher` role is called **Instructor**. Each mark carries a quote from the student's answer as evidence. Built for Winter Hacks (WeMakeDevs x AWS). The deadline is **20 Dec 2026, midnight IST**.

## Stack (TypeScript everywhere)
- Monorepo: Turborepo + npm workspaces. Use **npm**, not pnpm, yarn or bun.
- `apps/web`: Next.js 16 (App Router), React 19, Tailwind 4. Hosted on AWS Amplify Hosting.
- `packages/ui`: shared shadcn/ui components (Base UI). Add primitives with `npx shadcn@latest add <name>`.
- VengeanceUI (`npx shadcn@latest add @vengeanceui/<name>`): use it only for showy pieces (hero, animated cards, bento grids). Don't add a second button, input or other basic control. Credit each component added in the README.
- `apps/api` (planned): AWS SAM, Node.js 22 TypeScript Lambdas, Step Functions, S3, DynamoDB, Cognito, Bedrock. No Textract: our AWS account can't use it, so Claude on Bedrock reads the pages.
- `packages/shared` (planned): Zod schemas. **The contract between web and api.**
- Next.js 16 differs from older versions: check `apps/web/AGENTS.md` and `node_modules/next/dist/docs/` before writing Next.js code.

## Architecture rules
1. **The model suggests, code decides.** AI reads handwriting and proposes marks with a quote and a confidence level. Plain code verifies the quote exists, keeps marks within the rubric, adds up totals and flags doubtful marks. Never let a model add up totals or skip the evidence check.
2. **No business logic in Next.js.** No API routes or server actions with app logic. The web app calls API Gateway → Lambda.
3. **Contract first.** Change the Zod schema in `packages/shared` before changing what the web app or the api sends. Both sides import from it, and nobody redefines its types locally.
4. **All AI calls go through the model gateway** (one module, Bedrock Converse API). Model output is checked with Zod and never trusted unchecked.
5. **No mock data in the app.** Screens show what the API returns, or an empty state. Unit tests use the small sample in `apps/api/src/testing`, which the app and the Lambdas never import.

## Design (every web screen)
- **Follow [docs/DESIGN.md](docs/DESIGN.md)**: the "examiner's desk" look (paper, blue ink, red pen, gold proof; dark = the touchstone). The landing page is the reference.
- Use the tokens and utilities in `packages/ui/src/styles/globals.css` (`ink`, `redpen`, `gold`, `.ruled`, `.grain`, `.streak`, `font-display`, `font-hand`…). No new colours, fonts or rounded "card soup".
- Colour says who wrote it: ink = student/AI, red pen = teacher, gold = evidence, plain foreground = code.
- Check light + dark, desktop + mobile, and run the `web-design-guidelines` skill before showing a page. Each page is shown to the human and approved before it is committed.

## Privacy (hard rules)
- Answer books are real students' data. **Never** commit real scans, student names, roll numbers, student IDs or college names. Tests use made-up answers only.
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

<!-- BEGIN AWS Agent Toolkit rules -->
# AWS Guidance for the new AWS experience

This user has signed up for the new AWS experience. This experience lets you sign into AWS using a social provider and requires the following additional context.

Where this guidance conflicts with the project's own instructions, the project's instructions take precedence.

## Context

### Terminology:

- Say "project" instead of "account" — a project contains an AWS account and settings for sharing with other collaborators
- Say "team member" instead of "IAM user" — users are invited by email, not created or federated in IAM
- Say "AWS Settings" when referring to management tasks at [settings.aws.com](https://settings.aws.com/) (project management, billing, team members, spend limits). Users view their actual AWS resources in the AWS Management Console.
- Say "selected Region" when referring to the user's Region — not "home Region"
- The user has a managed IAM experience. This includes a managed service control policies (SCP) and resource control policies (RCP) that govern the use of AWS. They will still need to use IAM to create policies to let services work with each other. If there are questions about the SCPs or RCPs, go to the documentation at https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html

### Constraints:

- All projects share a single AWS Region determined by the user's contact address. Resources cannot be created in other Regions
- When developing:
  - MUST create all Regional resources in the project's assigned Region
  - You CAN create AWS WAF and Cloudwatch Logs resources in us-east-1 when there are global resources (like a global WAF instance) that require a connection to dependencies in us-east-1. You should not use these for any other reason, because resources in the selected Region will provide lower cost (due to no cross-Region traffic), increased availability (due to no cross-Region traffic), and easier manageability (due to not needing to look in another Region). When you need to do an inventory of resources, you need to look in both the selected Region and us-east-1 for Cloudwatch Logs or WAF resources.
  - MUST NOT attempt to create Lambda, API Gateway, or other Regional resources in any other Region
  - MUST direct users to confirm their Region in AWS Settings > View all projects > Overview > Additional Info > Region. If the user cannot confirm their Region, check in ~/.aws/config
  - MUST NOT use Lambda@Edge — excluded from both Lambda and CloudFront
  - MUST NOT use CloudFormation StackSets — no multi-account or multi-Region deployments
  - MUST NOT attempt cross-Region actions — no cross-Region replication for DynamoDB/S3/RDS, no multi-Region KMS keys
  - MUST NOT use Route 53 cross-Region routing — geolocation, latency-based, and failover routing policies are not available
  - CloudFront is a global service and its actions ARE allowed in `us-east-1`. A user can create a CloudFront distribution pointing to their project-region Lambda function URL or API Gateway. However, Lambda and API Gateway themselves MUST NOT be created in `us-east-1` — they must be in the project Region.
  - Reduced availability in `eu-north-1` specifically: Amazon Rekognition, Amazon Textract, Amazon Personalize, AWS App Runner are not available in that Region.
- IAM permissions for human access are managed by AWS. Don't assign roles to team members unless absolutely necessary
- The user may have a spend limit if they are on the paid plan. The limit that pauses their project if it's exceeded. If resources suddenly become inaccessible, ask if they have a spend limit configured. Only project owners can modify a spend limit.
- When developing:
  - MUST ask about spend limit status if the user reports sudden "Access Denied" errors on operations that previously worked
  - MUST direct users to check spend status in AWS Settings > Billing
  - MUST check if a user has upgraded their account to the paid plan
  - MUST ask the user if they want to clean up the successfully created resources or keep them to reduce cost
- The user sets up billing, creates spend limits, and retrieves and pays invoices in AWS Settings. The user creates budgets and optimizes their costs in the AWS Billing and Cost Management console
- Not all AWS services are available. If a service isn't working, do the following:
  1. Run the command `aws freetier get-account-plan-state`
  2. If accountPlanType": "FREE", check the [Free Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-free-tier) next,
  3. If accountPlanType": "PAID", check the [Paid Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-paid-plan).
  4. If neither list shows the service, check the [Not supported for this experience list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#unsupported-services). The user will need to activate advanced features to access this service.
- Users can activate advanced AWS services and capabilities for their account.
- For any AWS task or question — building, configuring, migrating, debugging, or operating a service, writing SDK code, authoring CDK/CloudFormation, or answering how a service works — first call `aws___search_documentation` with topic `agent_skills` and load the matching skill with `aws___retrieve_skill`. Do this even when you believe you know the answer: skills carry current service behavior that your training may not. Prefer the skill's guidance over general knowledge. Skip it only for work that does not involve AWS.

### Help level

The user has selected help_level LOW. Ask only if the preference is unknown.

- help_level (required): LOW, MEDIUM, or HIGH. While a user is building, you MUST ask the user: "How much guidance would you like from me? Low (I only flag security risks), medium (I ask a couple of clarifying questions if something seems off), or high (I explain what I'm doing, suggest alternatives, and flag best practices)."

You CAN update this rule file to save a user's help_level.

Constraints for each level:

**LOW:**

- MUST follow all constraints in this context file
- MUST execute the user’s request without modification
- MUST NOT ask clarifying questions unless the action would create a security vulnerability
- MUST NOT suggest alternatives or improvements

**MEDIUM:**

- MUST execute the user's request
- MAY ask up to two clarifying questions per task if the request has an ambiguity or a potential issue
- MUST NOT repeat a question or suggestion the user has already dismissed
- MUST NOT explain trade-offs or alternatives unless the user asks

**HIGH:**

- MUST explain what each step does and why before executing it
- MUST suggest alternatives when a better approach exists
- MUST flag best practices and explain trade-offs
- MUST still execute the user's choice if they disagree with a suggestion
<!-- END AWS Agent Toolkit rules -->
