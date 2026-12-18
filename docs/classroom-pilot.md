# Classroom pilot

## Run a sample class

Use Node 22, npm 11 and an authenticated AWS CLI profile with permission to manage the pilot user pool. The operator runs these commands from the repository root. Each command creates a new synthetic login in the Sydney pilot. The script asks for a password in the terminal, hides the input and prints the generated email address. It sends no email.

```powershell
npm run pilot:user -w api -- teacher
npm run pilot:user -w api -- student
```

1. Sign in at `/live` as the instructor. Create a course and a three-mark quiz.
2. Open a separate browser profile for the student. Join the course with the six-character code.
3. In the instructor view, upload one numbered question paper and its matching solution as PDFs. Each can have up to eight pages. You can also enter the criteria manually.
4. Check each question number, topic, point allocation and acceptable answer before locking. The total must match the exam. For an exact key, use one criterion without partial credit. Separate accepted answers with a vertical bar.
5. Upload a synthetic English PDF as the student. Start each answer on a new line with a separate label such as Q1 or Q2. The limit is 20 pages. Instructor uploads in the browser are anonymous and do not appear in a student account.
6. Open a paper and compare the extracted text with the scan. Enter marks and feedback for open responses and uncertain readings. Use one browser tab per reviewer. Simultaneous edits to the same paper can overwrite one another.
7. The class view counts reviewed scripts under the current locked version. It shows the mean and lost marks by topic and criterion. It counts submissions, not distinct enrolled people. Use one submission per person. A new upload of the same file gets a new upload ID.
8. Release the results once every paper is marked. Refresh the student view to read the report. Release closes submissions and editing for this pilot.

Use only synthetic data. No step automatically redacts a name, deletes a completed upload or confirms consent. The app keeps sign-in tokens in memory. Refreshing the browser ends the local session.

## How a mark is decided

> This describes the pilot as deployed. Newer code no longer uses Textract: Claude on Bedrock reads the pages in every mode. Redeploying the pilot from it needs Bedrock model access in that AWS account.

The deployment uses `ModelMode=live` and `Judgment=nli`. Amazon Textract returns words, positions and confidence estimates. The rubric parser matches numbered questions to solutions. It splits explicit instructions such as “Award 1 mark for the equation” into separate criteria when they sum to the expected total. It does not infer an exact answer key.

For open answers, the marking Lambda runs DeBERTa. It estimates whether the student's words support or contradict a statement. This task is called natural language inference. The input pair contains one answer and one approved criterion or alternative. Write criteria as complete claims. Break a multi-part answer into separately weighted claims to award partial credit. The model does not solve the question independently.

The pilot proposes full marks for a criterion when support reaches 0.93, selected checks for opposing words and numbers pass, and the code locates evidence. It otherwise leaves that step at zero pending review. All model suggestions require a person to confirm the score. The model can miss a valid paraphrase or accept an incorrect one. The pilot allows up to two alternative statements per step and 32 comparisons per question. An answer over 1,800 characters, an input pair over 512 tokens or words below 0.8 OCR confidence can leave the question for manual review. Use manual assessment for diagrams, mathematical reasoning and non-English answers.

For an automatic objective mark, every question must have a distinct, legible label at the beginning of a line. The app records the original word positions. It compares the complete answer with the locked key after trimming whitespace and normalising Unicode to NFC. Labels and answer words need at least 0.95 OCR confidence. This threshold is a screening rule. It does not imply 95% grading accuracy.

A different single capital letter on a letter-key multiple-choice question can score zero automatically. Other variations, unreadable spans and free responses require a person. A completely blank transcript stops grading. Code checks the evidence for automatic marks, applies mark limits and recomputes totals after each review. An instructor can award marks based on the scan even when a transcript has no reliable span.

The pilot reuses a nonempty transcript on regrading. It skips completed question work for the same copy and rubric version. A repeated submission of the same upload by the same caller returns the existing paper. Counters reserve up to 250 OCR attempts and 120 open-answer question jobs or Bedrock model attempts per UTC day across the deployment. Throttled retries consume reservations. Bedrock requests are limited to eight images, 24,000 text characters and 4,096 output tokens. These controls do not cap storage, compute, network or total AWS spend.

## Deployment

The `touchstone-client` HTTP API forwards browser requests over a private network link to Next.js on the `touchstone-web` EC2 instance. The `touchstone-pilot` stack runs Cognito, a separate HTTP API, Lambda, Step Functions, DynamoDB and private S3 storage in ap-southeast-2. The public client uses the stack outputs ApiUrl and WebClientId as NEXT_PUBLIC_CLASS_API and NEXT_PUBLIC_CLASS_CLIENT at build time.

For a custom domain, map the new hostname to the web HTTP API. Add its exact HTTPS origin to WebOrigins on the backend stack for both API requests and signed uploads. Keep the original origin until sign-in and PDF upload both work. DNS alone does not change the allowed browser origins.

### Reproduce the pilot

Use `npm run model:stage -w api` with AWS_REGION set to ap-southeast-2 and BUCKET_NAME set to the private bucket from the pilot stack. The staging command downloads the pinned weights and tokenizer from Hugging Face, checks the stored SHA-256 hashes and uploads only those assets. Set MODEL_DIR to a local directory containing tokenizer.json, tokenizer_config.json and onnx/model_quantized.onnx to use existing files. The Lambda checks the same hashes and caches the model while warm. Keep model files outside Git.

Run `npm run model:evaluate -w api` with MODEL_DIR to replay twelve synthetic comparisons locally. Eleven matched the expected marks in the initial experiment. The model missed a paraphrase about mobile electrons. The examples helped select the model and checks, so they cannot estimate accuracy on unseen papers. The deployed three-script test produced 2/2, 1/2 and 0/2 for a complete response, an incomplete response and an unrelated one. All needed review.

Build the web app with the two public client values. Generate the release manifest with `node infra/web-runtime.mjs`. Package the production .next files, the generated package.json and the public apps/web/.env.schema. Install the production dependencies with npm on the target. Start Next with `node --import varlock/auto-load node_modules/next/dist/bin/next start -H 0.0.0.0 -p 3000`. The runtime needs the same @next/env override as the build. Run `node infra/check-web.mjs` against the local production server before switching traffic. Supply the public origin as the first argument to repeat the checks through the gateway. Static pages alone cannot detect a failed server environment loader.

## What to measure next

1. Build a blind test set with independent teacher scores and annotations hidden. Keep duplicate pages, paper sets and model solutions out of the test inputs. Separate typed PDFs from scans and handwritten work. Measure character errors, correct question boundaries, absolute score errors, false awards, review time and cost per script.
2. For Hindi, Telugu, Tamil, Kannada and Urdu, compare native-script reading with the teacher transcription before trying marks. Include mixed English, maths, units and diagrams. Check Urdu reading order separately. Route unsupported scripts to manual review until these results exist.
3. Once regional model access works, compare the existing Bedrock gateway against the reviewed baseline on open responses. Use one question and its locked criteria per request. Reject unsupported quotes. Measure how often the model changes the score on repeated runs. Do not use real scripts to train a model without a separate data agreement.
4. Retrieve the approved rubric directly by exam, question and version. For long course readings, test retrieval of instructor-approved passages restricted to the institution, course and version. Introduce a search index only if those passages reduce grading error at acceptable cost. Keep student responses out of the shared reference set.
5. Before serving multiple institutions, scope all memberships, storage keys, caches and job allowances to an institution selected by the server. Add per-course queues and limits, conditional writes for reviews, an audit history, one active submission per learner, an atomic release snapshot and retention controls. Precompute aggregate results as classes grow. The pilot still reads individual results to build the report.
