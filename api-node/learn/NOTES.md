# Teaching notes

- **Claude writes the code; the user learns from it.** Chosen deliberately (grilling session,
  2026-12-05). Risk: reading working code builds _fluency_, not _storage strength_. Compensate in
  every lesson with retrieval practice: predict-the-output, "what breaks if we remove this line",
  and spaced re-quizzing of earlier milestones.
- The user wants depth wherever something is unfamiliar: don't skip the "why".
- Keep every artifact for this service inside `api-node/`.
- The user tests UI changes manually in their own browser: never drive a browser to verify.

## Lesson conventions (from M0)
- Every lesson links `../assets/course.css` and `../assets/quiz.js`; reference sheets use `<body class="reference">`.
- Each lesson has: the win · knowledge with citations · "Try it" steps with predict-first prompts and expected
  output · a 5-question quiz (equal-length options, varied correct position) · a delayed-recall prompt ·
  a primary source · an "ask your teacher" box.
- Real bugs hit while building make the best teaching material (M0: the keep-alive drain bug in Lesson 1).
- Open questions for the next session: which quiz answers the user got wrong (ask), to seed spaced re-quizzing in Lesson 3.
