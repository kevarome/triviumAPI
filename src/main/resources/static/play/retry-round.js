import { newRound } from "./quiz-session.js?v=round-controls";

function missedQuestions(round) {
  const missed = new Map((round.result?.review ?? [])
    .filter(answer => !answer.correct)
    .map(answer => [answer.questionId, answer]));
  return round.questions.filter(question => missed.has(question.id))
    .map(question => ({ question, answer: missed.get(question.id) }));
}

export function hasRetryMisses(round) {
  return missedQuestions(round).length > 0;
}

export function createRetryRound(source, mode) {
  const entries = missedQuestions(source);
  const round = newRound(source.username, {
    sessionToken: `retry-${Date.now()}`,
    questions: entries.map(({ question }) => question),
  });
  round.retry = { sourceMode: source.retry?.sourceMode ?? mode, key: entries.map(({ answer }) => answer) };
  return round;
}

function reviewRetryAnswer(round, index) {
  const question = round.questions[index];
  const key = round.retry.key[index];
  const answer = round.answers[index];
  if (question.multiple) {
    const selectedChoices = question.choices.filter(choice => answer.includes(choice.id));
    const correct = answer.length === key.correctChoices.length
      && key.correctChoices.every(choice => answer.includes(choice.id));
    return { ...key, selectedChoices, correct };
  }
  const selectedChoice = question.choices.find(choice => choice.id === answer);
  return { ...key, selectedChoiceId: answer, selectedChoiceText: selectedChoice.text,
    correct: answer === key.correctChoiceId };
}

export function checkRetryAnswer(round) {
  const answer = reviewRetryAnswer(round, round.index);
  return {
    correct: answer.correct,
    correctIds: answer.correctChoices?.map(choice => choice.id) ?? [answer.correctChoiceId],
    explanation: answer.explanation,
  };
}

export function scoreRetry(round) {
  const review = round.questions.map((_, index) => reviewRetryAnswer(round, index));
  return { score: review.filter(answer => answer.correct).length, total: review.length, review };
}
