import assert from "node:assert/strict";
import test from "node:test";
import { answerLetterCount, chooseReviewQuestion, matchesClozeAnswer, reviewQuestionProbability } from "../lib/quiz.ts";

const word = {
  id: "book:1", bookId: "book", rank: 1, word: "Access", phonetic: "", phoneticUk: "", definition: "访问",
  phrases: [], sentences: [{content: "There is no access to the house from the road.", cn: "从路上无法进入这所房子。"}],
  exams: [{question: "There is no _____ to the house.", choices: [
    {choiceIndex: 1, choice: "access"}, {choiceIndex: 2, choice: "edge"},
    {choiceIndex: 3, choice: "avenue"}, {choiceIndex: 4, choice: "exposure"}],
    answer: {rightIndex: 1, explain: ""}}],
};

test("question probability is linear in FSRS difficulty, including both endpoints", () => {
  for (const [difficulty, probability] of [[1, 1], [3.25, .75], [5.5, .5], [7.75, .25], [10, 0]]) {
    assert.equal(reviewQuestionProbability(difficulty), probability);
    if (probability > 0) assert.ok(chooseReviewQuestion(word, false, difficulty, () => probability - Number.EPSILON));
    if (probability < 1) assert.equal(chooseReviewQuestion(word, false, difficulty, () => probability), null);
  }
  assert.equal(reviewQuestionProbability(0), 1);
  assert.equal(reviewQuestionProbability(11), 0);
  for (const invalid of [null, undefined, NaN, Infinity]) assert.equal(reviewQuestionProbability(invalid), 0);
});

test("new words and the ordinary-card branch do not become questions", () => {
  assert.equal(chooseReviewQuestion(word, true, 1, () => 0), null);
  assert.equal(chooseReviewQuestion(word, false, 5.5, () => reviewQuestionProbability(5.5)), null);
});

test("a review may use an existing sentence, with the answer hidden", () => {
  const quiz = chooseReviewQuestion(word, false, 1, () => 0);
  assert.equal(quiz?.kind, "cloze");
  assert.equal(quiz?.prompt, "There is no ______ to the house from the road.");
  assert.equal(quiz?.answer, "access");
  assert.equal(matchesClozeAnswer(" ACCESS ", "access"), true);
  assert.equal(matchesClozeAnswer("accessible", "access"), false);
});

test("a review may use the source multiple-choice question", () => {
  const values = [0, 0.8, 0];
  const quiz = chooseReviewQuestion(word, false, 1, () => values.shift());
  assert.equal(quiz?.kind, "choice");
  assert.equal(quiz?.rightIndex, 1);
  assert.equal(quiz?.choices.length, 4);
});

test("a word with no usable question stays an ordinary card", () => {
  assert.equal(chooseReviewQuestion({...word, sentences: [], exams: []}, false, 1, () => 0), null);
  assert.equal(chooseReviewQuestion({...word, word: "act", sentences: [{content: "Action matters.", cn: ""}], exams: []}, false, 1, () => 0), null);
});

test("cloze questions need a translation and show the count of letters in the answer", () => {
  assert.equal(chooseReviewQuestion({...word, sentences: [{content: "There is no access.", cn: ""}], exams: []}, false, 1, () => 0), null);
  assert.equal(answerLetterCount("access"), 6);
  assert.equal(answerLetterCount("re-enter"), 7);
  assert.equal(answerLetterCount("it's"), 3);
});
