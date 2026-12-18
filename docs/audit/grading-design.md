# How Touchstone should grade a paper

The current quote checker gave full credit for four altered sentences in a five-language copying exercise. I supplied the incorrect grading proposals myself to see whether the code would catch them. The design below covers Hindi, Telugu, Tamil, Kannada and Urdu, including papers that assess the language itself.

This is a proposed design. I based it on [the grading pipeline at 983a877](https://github.com/devillish404/touchstone/blob/983a8778139f387f5a784422f802e68a65d1276b/apps/api/src/pipeline/steps.ts#L79-L230). The current code asks the model for marks. I would ask it for evidence and a choice among the teacher's permitted outcomes. Code would assign the marks attached to that choice.

## What happens today

The [web app](https://github.com/devillish404/touchstone/blob/983a8778139f387f5a784422f802e68a65d1276b/apps/web/src/lib/data/index.ts#L1-L8) uses sample data. The [default deployment settings](https://github.com/devillish404/touchstone/blob/983a8778139f387f5a784422f802e68a65d1276b/apps/api/samconfig.toml#L13-L15) also replay recorded text and model replies. Those are two independent switches. A new PDF in replay mode does not get an independent assessment.

In live mode, the backend calls an already trained model through Amazon Bedrock. The [model configuration](https://github.com/devillish404/touchstone/blob/983a8778139f387f5a784422f802e68a65d1276b/apps/api/src/model/index.ts#L14-L30) defaults to Claude Sonnet 5 and allows different models for different tasks. No training job runs when a teacher uploads an answer key or corrects a grade.

| Work | When it runs | Current model use |
| --- | --- | --- |
| Draft the marking scheme, called the rubric | Once per requested draft | Bedrock reads the question paper and optional marking scheme. An instructor edits and locks the draft. A manually supplied rubric skips this call. |
| Read the script | Once per page | Textract returns words with their locations and confidence estimates. |
| Assign answers | Once per script | Bedrock gets the question list and recognised text. It returns the answer text for each question. Code tries to locate it on the pages. |
| Mark answers | Once per attempted question | Bedrock sees the question, its rubric, the answer and up to four relevant page images when available. It proposes marks, evidence, reasons, confidence and mistake types for all steps together. |
| Write feedback | Once per attempted question that lost marks | Bedrock rewrites the reasons as advice. |
| Calculate and review | After marking and after each review | Code checks quotes and limits, applies optional-question rules and adds the final marks. A teacher can override a step. |

For [Copy 07](https://github.com/devillish404/touchstone/blob/983a8778139f387f5a784422f802e68a65d1276b/fixtures/demo/result.json), the equivalent live workload is two Textract requests and six Bedrock requests before retries. Three questions were attempted, two lost marks and one call split the script. That count excludes rubric drafting. These are inferred call counts for the recorded outcomes. They are not observations of a live model.

## Hindi, Telugu, Tamil, Kannada and Urdu

If a pupil writes the wrong verb ending and the handwriting reader silently corrects it, even a perfect grader will mark the wrong sentence. Keep the scan and the literal transcription together. Write suggested corrections in a separate field. A translation can help a reviewer, but the original writing must remain the evidence.

A Hindi grammar exam and a physics exam answered in Hindi have different marking rules. The first might assess agreement between a subject and a verb. The second might award full marks for a correct physical explanation with the same grammar error. Let the instructor set the policy for each question.

### What the current checker accepts

I used a one-mark task that requires an exact copy of a sentence. I supplied a high-confidence proposal for full credit with the reference sentence as its quote. I set word confidence to 1 to isolate the text check. I then ran the actual [quote matcher](https://github.com/devillish404/touchstone/blob/983a8778139f387f5a784422f802e68a65d1276b/apps/api/src/marking/find-quote.ts#L62-L96) and [step checker](https://github.com/devillish404/touchstone/blob/983a8778139f387f5a784422f802e68a65d1276b/apps/api/src/marking/check-step.ts#L29-L80) from commit `983a877`. The exact copies all earned one mark. The table shows what happened when I changed the transcript but left the proposed quote alone.

| Language | Proposed quote | Actual transcript | Similarity | Result |
| --- | --- | --- | --- | --- |
| Hindi | लड़कियाँ खेल रही हैं। | लड़कियाँ खेल रही है। | 0.944 | 1 mark without review |
| Telugu | అతను బడికి వెళ్ళాడు. | అతను బడికి వెల్లాడు. | 0.889 | 1 mark without review |
| Tamil | அவள் பள்ளிக்குச் சென்றாள். | அவள் பள்ளிக்குச் சென்றான். | 0.958 | 1 mark without review |
| Kannada | ಅವಳು ಶಾಲೆಗೆ ಹೋದಳು. | ಅವಳು ಶಾಲೆಗೆ ಹೋದನು. | 0.938 | 1 mark without review |
| Urdu | وہ لڑکی گھر گئی۔ | وہ لڑکی گھر گیا۔ | 0.846 | 0 marks and a review flag |

The matcher accepts a similarity of 0.85 or higher. The step checker then discards the similarity score. That explains why four mismatches passed. These five constructed cases test a specific code path. They say nothing about how often a model misreads each language. Urdu happened to fall just below the threshold.

An approximate match can help locate a passage. It cannot certify a spelling, grammar or verbatim quotation mark. Store the exact source range and check its text against the proposed quote. If they differ in a way that could affect the mark, display the image crop and ask for review. For a comprehension question, allow paraphrases of the reference answer while still requiring the evidence to match what the student actually wrote.

### Reader selection

The [version 2 contract](https://github.com/devillish404/touchstone/blob/983a8778139f387f5a784422f802e68a65d1276b/docs/CONTRACT.md#L5-L8) removed language settings. The current [reader](https://github.com/devillish404/touchstone/blob/983a8778139f387f5a784422f802e68a65d1276b/apps/api/src/pipeline/reader.ts#L8-L53) calls Textract or replays sample words. [AWS documents English-only handwriting recognition](https://docs.aws.amazon.com/textract/latest/dg/limits-document.html) for this service. Support for printed text cannot establish handwriting support.

Try these candidates on the same authorised scans. These are candidates for comparison, not endorsements.

- [Bodhan AI IndicOCR](https://huggingface.co/bodhan-ai/indic-ocr) lists handwriting support for all five languages. Its authors caution that quality varies with handwriting style. Its output includes block locations. Its confidence field describes detection of the block, so it cannot be used as the probability that an individual word is correct. Review the model's access and licence terms before commercial use.
- [Sarvam Vision 2.1](https://www.sarvam.ai/blogs/sarvam-vision-2-1) is a hosted comparison candidate. The developer describes Indic handwriting extraction. Check whether the deployed API returns literal spelling, reading order and useful locations for each script. Use only approved inputs with an external provider.
- For an independent comparison, ask a model that accepts images to transcribe the same line crops without seeing the answer key. Test whether it silently fixes errors. If readers disagree on a mark-bearing detail, show both readings to a fluent reviewer.

For an AWS implementation, keep S3 and Step Functions. Add a reader selection step before assigning answers to questions. A self-hosted reader could run on a separate inference service on AWS. Keep the model endpoint behind a common interface. The text reader and grader can then change independently.

### Changes to the data and screens

1. Store the paper language, allowed response languages, feedback language and assessment criteria separately. Let a question override exam defaults. A translation question needs explicit source and target languages. Allow English terms, numbers and formulas within a native-language answer where the teacher permits them.
2. Store each region's original text, script, reading order, location, reader version and alternatives. Record whether the location covers a word, a line or a whole block. Preserve the original even if a separate search index normalises the text. Never invent word coordinates.
3. Treat a base letter and attached signs as a unit when drawing a selection. Test vowel signs, conjuncts, punctuation and native numerals. Use [Unicode text segmentation](https://www.unicode.org/reports/tr29/) as a starting point and validate the result with native readers.
4. The [demo page reconstruction](https://github.com/devillish404/touchstone/blob/983a8778139f387f5a784422f802e68a65d1276b/apps/web/src/components/review/copy-pages.tsx#L74-L86) sorts words by increasing horizontal position. Preserve logical reading order for Urdu. Use right-to-left paragraphs with numbers, formulas and English fragments in their own direction. Test Nastaliq handwriting and suitable fonts. [W3C guidance on Arabic-script direction](https://www.w3.org/TR/alreq/)
5. The [student report](https://github.com/devillish404/touchstone/blob/983a8778139f387f5a784422f802e68a65d1276b/apps/web/src/components/student/report.tsx) displays the model's proposed quote. Render the verified source text instead. Keep the student's original, the instructor's correction and the feedback visually distinct.

### Language-specific marking and retrieval

For dictation and spelling, compare the confirmed transcription with the instructor's permitted forms. For grammar, identify the exact phrase and the specific form being assessed. For prose and poetry, keep line breaks and retrieve the assigned passage, edition and approved interpretations. For composition, score meaning, organisation, grammar and spelling separately if the teacher assigns marks for them. Record whether one recurring error attracts one deduction or several.

Search approved material in the response language first. Restrict it to the institution, syllabus, edition, question and rubric version. Include examples of borderline responses in the same language. Keep an exact text search for quotations alongside a search for similar meanings. A translation can help find a source. It cannot establish what the student wrote.

For each language, use unseen writers and questions in the final evaluation. Ask fluent teachers to transcribe and mark independently. Record silent spelling corrections, fabricated or omitted words, incorrect deductions and errors that reach the student without review. Compare grades from the actual scan with grades from a teacher's literal transcription. If the gap disappears with the human transcription, improve the reader first. If it persists, investigate the rubric, examples and grading model.

[IIIT Hyderabad's handwriting collection](https://cvit.iiit.ac.in/ihtr2022/dataset.html) includes word images for the target scripts. It can help test recognition subject to its terms. Complete answer books are still needed to evaluate long passages, page order, corrections and mixed scripts.

## Proposed workflow

### 1. Prepare the marking rules once per exam

Give each question and each criterion a permanent ID. A criterion is one thing the instructor wants to assess, such as choosing the right formula. Record the permitted outcomes, marks per outcome, alternative solutions and any dependency between steps.

Suppose a student uses the correct method after an arithmetic slip. The instructor should specify whether later steps can still earn method marks. If the scheme leaves this unresolved, present the case to the instructor and apply the approved rule consistently to all affected scripts.

Ask the instructor to grade a few contrasting examples before processing the class. Include a correct answer, a borderline answer and a plausible wrong answer. Freeze the examples and scoring rules with the exam version.

### 2. Preserve what the student wrote

Keep the original page. Give every recognised line a page number, line number and bounding box, which is a rectangle around the writing. For a printed answer booklet, use the known answer boxes to identify questions. For free-form answer books, use question labels first. Ask a model to resolve ambiguous boundaries by returning line ranges. An answer can have several ranges on different pages.

Check that every question is accounted for. Distinguish a confirmed blank from an unreadable answer or a failed assignment. Flag overlaps, orphaned working and missing pages. Do not search unrelated questions for evidence. Preserve the original image crop when an equation, diagram or crossed-out line is hard to transcribe.

### 3. Choose how to assess each answer

| Answer | First method | When the teacher should see it |
| --- | --- | --- |
| Multiple choice | Compare the confirmed selection with the key in code. | A choice was crossed out, multiple choices remain or the selection is unclear. |
| Numerical | Parse the value and unit. Apply approved conversions, tolerance and rounding. Assess working separately. | A sign, decimal point, exponent or unit is ambiguous, or the method is unfamiliar. |
| Algebra or derivation | Check equivalent expressions under the question's assumptions. Use a model to identify the student's method. | A transformation may discard a valid solution, or the checker cannot establish equivalence. |
| Short explanation | Compare the answer against explicit required concepts and accepted alternatives. Use approved examples for borderline cases. | The answer contains both a correct claim and a contradiction, or offers a new valid interpretation. |
| Essay or diagram | Ask a model for a provisional judgement per criterion and the supporting passages or regions. | Require human confirmation until a separate evaluation justifies reducing review for that task. |

A grader may read the student's words and the approved reference material. Only the student's own script can supply evidence of what that student did. A reference passage can explain why an answer is correct. It cannot fill a missing step.

### 4. Calculate a mark from the evidence

The [sample question](https://github.com/devillish404/touchstone/blob/983a8778139f387f5a784422f802e68a65d1276b/fixtures/demo/rubric.json) asks for the resistance when a 12 V battery supplies 3 A. The teacher awards one mark for the formula, one for substitution and one for the answer with its unit. The scheme gives half of the final mark if only the unit is missing.

| Student's line | Finding | Scoring rule | Marks |
| --- | --- | --- | --- |
| `V = IR` | The formula is correct. | Award the formula mark. | 1 |
| `R = V/I = 12/3` | The student substituted 12 and 3 correctly. | Award the substitution mark. | 1 |
| `R = 4` | The value is correct and the unit is absent. | Select the outcome for a correct value without a unit. | 0.5 |

The total is 2.5 out of 3. If the student wrote `R = 40`, the value is wrong. If it is unclear whether the last symbol is a zero or Ω, show the crop for review. A close text match cannot resolve that distinction.

Store the recognised value, unit, source locations and selected outcome separately from the marks. If only the point allocation changes, recalculate from the stored findings. If the question or meaning of a criterion changes, reassess the affected answers. Show the teacher a comparison before publishing any revised grades.

### 5. Decide what needs review

Treat model confidence as one signal. Also consider missing evidence, low reading confidence, conflicting checks, new methods, repeated wording across questions and the number of marks at stake. Let the teacher inspect any step. Randomly sample unflagged answers to measure mistakes that the review queue misses. Compare similar answers to the same question for inconsistent treatment. A discrepancy should trigger inspection, never an automatic change to match another student's score.

Save the first machine assessment, each teacher decision and each published result separately. Generate feedback from the final decisions. A feedback failure should leave the score intact.

## Where retrieval helps

Retrieval-augmented generation, or RAG, means fetching relevant material and including it in a model request. It changes what the model can consult on that request. It does not train the model.

For the exact marking scheme, look up the approved version by institution, exam, question and rubric ID. Always include it. If a question has just a few approved examples, include the same examples for everyone. This is a useful baseline for evaluating search.

When the library becomes large, search only within the authorised material for that exam. Combine exact matching for technical terms and formulas with a search for similar meanings. Retrieve instructor-approved examples and reasons on both sides of a difficult decision. Keep their IDs in the grading record. If a new valid method appears, ask the teacher whether to add it and reassess earlier affected answers. Do not quietly change the standard halfway through a class.

Suppose a question asks students to compare how temperature affects resistance in a metal and a semiconductor. One student writes only “Resistance increases with temperature.” Search the teacher's examples for how to mark an answer that describes only one material and leaves it unnamed. If the teacher has already ruled on that point, include the ruling in the grading request. If the scheme is silent, send it for review. Finding a complete explanation in a textbook does not show that the student gave one.

Use broader course notes to draft rubrics and create revision guidance after release. Keep those sources separate from the binding marking scheme. [Bedrock Knowledge Bases](https://docs.aws.amazon.com/bedrock/latest/userguide/kb-how-retrieval.html) can supply retrieval if the collection warrants it. A question with three fixed examples needs only a database lookup.

## How to choose between approaches

Reserve entire scripts and separate exams for evaluation before choosing prompts, examples or training data. Have two teachers independently assess a subset and settle disagreements. Keep the reserved answers out of the example index and training set.

1. Measure the current grader against the independent marks. Repeat with human-corrected transcripts and question boundaries. The difference estimates how much better reading and segmentation could help.
2. Try the proposed scoring rules and answer crops with the same model. Record errors caused by reading, assignment, judgement and scoring separately.
3. Compare the rubric alone, a fixed set of approved examples and retrieved examples. Keep the model and scoring rules constant. Compare the same answers at the same teacher review workload.
4. Fine-tuning means training an existing model further on labelled examples. Try it for a recurring, measured weakness such as classifying partial credit in one subject. Keep exam-specific rules outside the model. [Bedrock's supervised fine-tuning list](https://docs.aws.amazon.com/bedrock/latest/userguide/custom-model-fine-tuning.html) does not currently list the configured Sonnet 5 profile. A fine-tuning experiment would need a supported model and region or a different training platform.
5. Compare the original machine marks with the teacher reference before overrides. Report exact agreement per criterion, average absolute error in marks, errors left unflagged, unresolved scripts, teacher minutes and cost per completed script. Break the results down by subject, language, handwriting quality and question type. Report the number of cases behind each result.

Start by removing the separate feedback call where the checked reasons are sufficient. For Copy 07 this reduces six Bedrock calls to four. A clearly read multiple-choice answer removes another. If page layout also identifies the questions, two model calls remain for the two open responses. This assumes no retries or escalations. It does not imply the same percentage saving in cost, because images and response lengths vary.

For a class taking the same exam, process answers to the same question close together. Put the fixed instructions, question, rubric and approved examples first in each request. Put the individual student's answer and crop last. Where the model supports [Bedrock prompt caching](https://docs.aws.amazon.com/bedrock/latest/userguide/prompt-caching.html), this lets the service reuse processing of the identical opening text if it is long enough. Measure actual cache hits and cost. Each student's answer still needs its own decision.

## Evidence for the design

In a [study of handwritten maths from two university courses](https://arxiv.org/abs/2605.19043), transcription accounted for 87% of the best model's errors. That figure concerns errors in that study. It is a reason to measure reading separately in Touchstone.

A [study of retrieval for short science answers](https://educationaldatamining.org/EDM2025/proceedings/2025.EDM.short-papers.81/index.html) found improvements on most comparisons, with varying gains across three questions. A [study of handwritten university assessments](https://arxiv.org/abs/2611.35608) evaluated cropped answers against individual rubric criteria and calculated marks in code. Both are useful designs to compare on the team's own material. Neither establishes the accuracy of Touchstone.
