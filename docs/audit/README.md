# Touchstone audit

In a synthetic test, Touchstone gave a completed answer book **0 out of 6** and sent nothing to the teacher for review. I simulated a model response that assigned no text to any question. The service treated the whole paper as blank, even though the transcript contained 23 words and symbols.

For 19 December, I would show an instructor marking a two-page electrical sciences quiz in English. Let the instructor find a disputed half mark on the scan, change it, reload the page and release the corrected result. Then show the same mark in the student's report. This gives a school or college a way to judge whether a teacher can explain and correct a grade before a student sees it.

Keep Next.js, the shared TypeScript schemas and the existing AWS services. Spend the next two days connecting them and fixing the decisions that change marks. [The engineering review](engineering.md) links each finding to the code. [The 18 audit cases](https://github.com/devillish404/touchstone/blob/1fc43aa/docs/audit/grading-cases.mjs) include a working example and the failures below.

## Which branch to use

I reviewed the private repository on 17 December 2026. The links point to fixed commits so the findings stay reproducible as the team pushes changes.

| Branch at review | What a teammate gets |
| --- | --- |
| [main at 9f04b6c](https://github.com/devillish404/touchstone/tree/9f04b6c5cfcd64d62c24579366a8ab302b98bd03) | The school pre-board plan, version 1 of the data formats, one synthetic example and the starter web page. There is no API here. |
| `dev` and `pdf-pages` at `c290ab8` | PDF rendering and the test command. The separate `web-shell` branch adds an earlier school interface. |
| [feature/web-instructor-pages at 16a1819](https://github.com/devillish404/touchstone/blob/16a18196ebfd570149de07d01f15fd613cb26bab/docs/PLAN.md#L3-L9) | The college plan, version 2, instructor pages, the API and AWS deployment files. This branch is 31 commits ahead of main. It includes the API pipeline, infrastructure and exam page branches. |

Use the instructor branch as the integration candidate. Have one person own the pull request into `main`. Keep the history. The older school screens expect a different data format. Take individual ideas from them if needed. I left the clone on `main` and tested the feature commits separately.

The college example fits the newer code and the winter brief. A December exam gives teachers a stack of scripts to return before the next term. Keep schools in the product plan. The current reader supports English handwriting. A Hindi demonstration would require a different reader and its own evaluation. [Amazon Textract language support](https://docs.aws.amazon.com/textract/latest/dg/limits-document.html)

## What needs to work first

1. Connect the review screen to the API. The latest screen can display Copy 07 and remember a correction until the page reloads. The API already recalculates the score. Make a successful save and a fresh read the proof that the correction stuck.
2. Stop silent grading errors. An omitted question, a quote from another answer and a changed digit all passed parts of the current checks. Send ambiguous answers to the instructor. Let the instructor correct an unflagged step too.
3. Protect released marks. I released a result with a review outstanding. In a separate case, a re-mark replaced a released 5.5/6 with 5/6 and reopened a flag. For this demo, freeze uploads, rubric changes, edits and re-marking once the instructor releases results.
4. Keep a working fallback. The saved six-mark rubric works with the recorded answers. The newly generated demo rubric changes the identifier for question 3(a) from `q3a` to `q3`, so the pipeline cannot find its recorded mark. Start with the saved rubric. Label all recorded output on screen.
5. Establish one live AWS path early. A successful local build says nothing about model access. Try a team-written synthetic script with a real photo or scan. Test the actual image request and show the matching AWS execution in the video.

## Four-person plan

These are proposed milestones in Indian Standard Time. The prototype target is Saturday 19 December. Sunday is reserved for recording and submission.

| Owner | Friday 18 December | Saturday 19 December |
| --- | --- | --- |
| A. AWS and integration | By noon, get a test instructor and student into the right Cognito groups. Call `/me` and try the configured Bedrock model. By evening, trace one PDF through S3, Textract and Step Functions. | Run the full flow from the recording machine. Capture the execution, timings and model usage. Rehearse a failure and recovery. |
| B. Grading | Use the saved rubric. Require one answer entry per question. Restrict evidence to that answer. Flag number and unit differences. Make generated feedback optional. | Compare the original machine marks with marks assigned independently. Check missed answers, repeated phrases and alternate methods. Prepare the exact script that will be shown. |
| C. Instructor interface | Connect one exam page to sign-in, upload and copy status. Use a pre-enrolled synthetic student. Load the original pages and the rubric version used for that copy. | Save a correction, refresh the total from the API and reload the page. Show errors when saving fails. Record the instructor flow. |
| D. Results and quality | Own the release rule, review conflict handling and a small student report. Prepare synthetic examples and the build checks. | Verify results before and after release. Run the audit cases, own the demo rehearsal and prepare the submission text. |

Friday morning, agree on the exact exam, copy and rubric IDs. Use the same two-page example on every screen. By Friday evening, aim for one page that changes after a server save. If the live model is still blocked, keep AWS storage and orchestration running with clearly labelled recorded responses. Avoid spending Saturday on login design, a second subject, chat or class-wide uploads.

By Saturday noon, rehearse the following sequence from a fresh session. By evening, have a human create the team's freeze tag once the sequence works. If Amplify takes too long, run the web app locally against the deployed AWS API. The [event overview](https://www.wemakedevs.org/aws/winter) says local and deployed projects receive the same consideration.

## Demo rehearsal

The times below fit a 2 minute 40 second video. Use these scores only for the saved example. Show the actual output if a live run differs.

| Time | What to show |
| --- | --- |
| 0 to 20 seconds | Introduce an instructor finishing December exams. Show the locked six-mark scheme and the two-page script. |
| 20 to 50 seconds | Upload the synthetic PDF. Show the same copy in AWS Step Functions. Name which steps used live services and which used recordings. Cut the wait. |
| 50 to 90 seconds | Open Copy 07. Select question 2. The calculation gives 4, but the student omitted Ω. The scheme awards half of the final mark. Show the exact line. |
| 90 to 125 seconds | Inspect the flagged statement in question 3(a). The instructor may accept the formula as evidence of the stated relationship if their marking policy allows it. Record the reason. In the example, changing 0.5 to 1 raises the total from 5 to 5.5. Refresh the page. |
| 125 to 150 seconds | Show the student view before release. Release the result as the instructor. Open the student's updated report. The missing unit should still explain the remaining half mark. |
| 150 to 160 seconds | State the sample size and the limits of the demonstration. Use real measurements only. |

The organisers require a public repository, a YouTube video under three minutes that opens while signed out, and a writeup that identifies the AI tools used. AWS must appear in the video. Check each member's registration, check-in and student verification. The [rules](https://www.wemakedevs.org/aws/winter/rules) and [schedule](https://www.wemakedevs.org/aws/winter) give Sunday 20 December at midnight IST as the deadline. I suggest submitting by 18:00 IST on Sunday to leave time for link or form problems.

Before publication, review the full history for student material and configuration files. Confirm the team intends to publish the competition code under the existing [MIT licence](https://github.com/devillish404/touchstone/blob/16a18196ebfd570149de07d01f15fd613cb26bab/LICENSE). Record the tools actually used, including Codex for this review. Remove template notes and update the status table and diagram to match the recorded run.

## First commercial pilot

Start with one low-stakes quiz in one department. Ask a teacher to mark the scripts independently before seeing Touchstone's suggestions. Run the product alongside the normal marking process. Let the institution decide the official scores. Compare review time with the original marking time, including scanning, setup and corrections.

Record the share of wrong marks that received no flag, how often a quote pointed to the wrong line and how many answers the reader missed. Include failures in the denominator. A time saving is useful only if the teacher can still find and correct mistakes. Agree on acceptable error rates with the institution before expanding.

Before using real scripts, define who can review, release, appeal or delete a result. Separate institutions, record which version a student saw and rehearse deletion of the scan and its derivatives. Arrange the institution's approval and appropriate privacy review, especially before handling minors' data. For schools, add grade, subject and assessment settings around the same marking service. Evaluate each new language and subject separately.
