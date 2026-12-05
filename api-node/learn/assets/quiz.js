// Quiz widget shared by every lesson.
//
// Markup:
//   <div class="quiz">
//     <section class="quiz-q" data-correct="b">
//       <p class="q">Question text</p>
//       <button data-choice="a">…</button> <button data-choice="b">…</button> …
//       <div class="why">Explanation, shown after answering.</div>
//     </section>
//     …
//   </div>
//
// One attempt per question (retrieval practice: commit to an answer first), immediate
// feedback, a running score, and a reset button for spaced re-takes later.

for (const quiz of document.querySelectorAll(".quiz")) {
  const questions = [...quiz.querySelectorAll(".quiz-q")];
  const footer = document.createElement("div");
  footer.className = "quiz-footer";
  const score = document.createElement("span");
  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset quiz";
  footer.append(score, reset);
  quiz.append(footer);

  let answered = 0;
  let correct = 0;
  const render = () => {
    score.textContent =
      answered === questions.length
        ? `Score: ${correct} / ${questions.length}`
        : `${answered} of ${questions.length} answered`;
  };

  for (const q of questions) {
    const why = q.querySelector(".why");
    if (why) why.hidden = true;
    for (const button of q.querySelectorAll("button[data-choice]")) {
      button.type = "button";
      button.addEventListener("click", () => {
        if (q.dataset.answered) return;
        q.dataset.answered = "true";
        const ok = button.dataset.choice === q.dataset.correct;
        answered += 1;
        if (ok) correct += 1;
        button.classList.add(ok ? "right" : "wrong");
        q.querySelector(`button[data-choice="${q.dataset.correct}"]`)?.classList.add("right");
        for (const b of q.querySelectorAll("button[data-choice]")) b.disabled = true;
        if (why) {
          const verdict = document.createElement("span");
          verdict.className = `verdict ${ok ? "ok" : "bad"}`;
          verdict.textContent = ok ? "Correct. " : "Not quite. ";
          why.prepend(verdict);
          why.hidden = false;
        }
        render();
      });
    }
  }

  reset.addEventListener("click", () => {
    answered = 0;
    correct = 0;
    for (const q of questions) {
      delete q.dataset.answered;
      q.querySelector(".why .verdict")?.remove();
      const why = q.querySelector(".why");
      if (why) why.hidden = true;
      for (const b of q.querySelectorAll("button[data-choice]")) {
        b.disabled = false;
        b.classList.remove("right", "wrong");
      }
    }
    render();
  });

  render();
}
