import assert from "node:assert/strict";
import test from "node:test";

import { scoreSdqAssessment } from "./sdq.ts";

test("scores SDQ difficulty domains, reverse-scored questions, prosocial, and total", () => {
  const result = scoreSdqAssessment({
    answers: [
      2, 1, 0, 2, 1,
      2, 2, 1, 0, 2,
      2, 1, 2, 2, 0,
      1, 2, 2, 1, 0,
      2, 2, 1, 1, 0,
    ],
    impactAnswers: {
      problem: 1,
      duration: 2,
      distress: 3,
      home: 2,
      friends: 1,
      classroom: 0,
      leisure: 3,
      burden: 2,
    },
  });

  assert.deepEqual(result.scores, {
    emotional: 6,
    conduct: 5,
    hyperactivity: 7,
    peerProblems: 2,
    prosocial: 6,
    totalDifficulties: 20,
  });
  assert.deepEqual(result.interpretations, {
    emotional: "มีปัญหา",
    conduct: "มีปัญหา",
    hyperactivity: "มีปัญหา",
    peerProblems: "ปกติ",
    prosocial: "จุดแข็ง",
    total: "มีปัญหา",
  });
  assert.equal(result.impact.score, 5);
  assert.equal(result.impact.result, "มีปัญหา");
});

test("returns normal impact when question 26 says no problem", () => {
  const result = scoreSdqAssessment({
    answers: Array.from({ length: 25 }, () => 0),
    impactAnswers: {
      problem: 0,
      duration: 3,
      distress: 3,
      home: 3,
      friends: 3,
      classroom: 3,
      leisure: 3,
      burden: 3,
    },
  });

  assert.equal(result.impact.score, 0);
  assert.equal(result.impact.result, "ปกติ");
  assert.equal(result.interpretations.total, "ปกติ");
  assert.equal(result.interpretations.prosocial, "ควรปรับปรุง");
});

test("rejects incomplete or out-of-range answers", () => {
  assert.throws(
    () => scoreSdqAssessment({ answers: [0], impactAnswers: { problem: 0 } }),
    /25/,
  );
  assert.throws(
    () => scoreSdqAssessment({
      answers: [...Array.from({ length: 24 }, () => 0), 4],
      impactAnswers: { problem: 0 },
    }),
    /0, 1 หรือ 2/,
  );
});
