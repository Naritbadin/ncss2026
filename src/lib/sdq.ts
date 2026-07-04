export type SdqDomain =
  | "emotional"
  | "conduct"
  | "hyperactivity"
  | "peerProblems"
  | "prosocial";

export type SdqEvaluatorRole = "student" | "parent" | "teacher";

export type SdqScores = {
  emotional: number;
  conduct: number;
  hyperactivity: number;
  peerProblems: number;
  prosocial: number;
  totalDifficulties: number;
};

export type SdqInterpretations = {
  emotional: string;
  conduct: string;
  hyperactivity: string;
  peerProblems: string;
  prosocial: string;
  total: string;
};

export type ImpactAnswers = {
  problem: number;
  duration?: number;
  distress?: number;
  home?: number;
  friends?: number;
  classroom?: number;
  leisure?: number;
  burden?: number;
};

export type NormalizedImpactAnswers = Required<ImpactAnswers>;

export type SdqAssessmentInput = {
  answers: number[];
  impactAnswers: ImpactAnswers;
};

export type SdqAssessmentScore = {
  answers: number[];
  scores: SdqScores;
  interpretations: SdqInterpretations;
  impact: {
    answers: NormalizedImpactAnswers;
    score: number;
    result: string;
  };
};

const reversedDifficultyIndexes = new Set([6, 13, 14, 16, 17]);

const domains: Record<SdqDomain, number[]> = {
  emotional: [0, 1, 2, 3, 4],
  conduct: [5, 6, 7, 8, 9],
  hyperactivity: [10, 11, 12, 13, 14],
  peerProblems: [15, 16, 17, 18, 19],
  prosocial: [20, 21, 22, 23, 24],
};

function validateCoreAnswers(answers: number[]) {
  if (!Array.isArray(answers) || answers.length !== 25) {
    throw new Error("จำนวนคำตอบ SDQ ไม่ถูกต้อง ต้องมี 25 ข้อ");
  }

  const invalidIndex = answers.findIndex((answer) => {
    return !Number.isInteger(answer) || answer < 0 || answer > 2;
  });

  if (invalidIndex !== -1) {
    throw new Error(`คำตอบ SDQ ข้อที่ ${invalidIndex + 1} ไม่ถูกต้อง ต้องเป็น 0, 1 หรือ 2 เท่านั้น`);
  }
}

function validImpactValue(value: number | undefined): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 3;
}

export function normalizeImpactAnswers(impactAnswers: ImpactAnswers): NormalizedImpactAnswers {
  const problem = Number(impactAnswers?.problem);
  const hasProblem = Number.isInteger(problem) && problem > 0;

  return {
    problem,
    duration: hasProblem ? Number(impactAnswers.duration) : 0,
    distress: hasProblem ? Number(impactAnswers.distress) : 0,
    home: hasProblem ? Number(impactAnswers.home) : 0,
    friends: hasProblem ? Number(impactAnswers.friends) : 0,
    classroom: hasProblem ? Number(impactAnswers.classroom) : 0,
    leisure: hasProblem ? Number(impactAnswers.leisure) : 0,
    burden: hasProblem ? Number(impactAnswers.burden) : 0,
  };
}

function validateImpactAnswers(impactAnswers: ImpactAnswers) {
  const normalized = normalizeImpactAnswers(impactAnswers);

  if (!validImpactValue(normalized.problem)) {
    throw new Error("กรุณาตอบแบบประเมินด้านหลัง ข้อ 26");
  }

  if (normalized.problem === 0) {
    return normalized;
  }

  const fields: Array<keyof NormalizedImpactAnswers> = [
    "duration",
    "distress",
    "home",
    "friends",
    "classroom",
    "leisure",
    "burden",
  ];

  for (const field of fields) {
    if (!validImpactValue(normalized[field])) {
      throw new Error("คำตอบแบบประเมินด้านหลังไม่ถูกต้อง");
    }
  }

  return normalized;
}

function impactItemScore(value: number) {
  if (value <= 1) return 0;
  if (value === 2) return 1;
  return 2;
}

export function calculateImpactResult(impactAnswers: ImpactAnswers) {
  const answers = validateImpactAnswers(impactAnswers);

  if (answers.problem === 0) {
    return {
      answers,
      score: 0,
      result: "ปกติ",
    };
  }

  const score =
    impactItemScore(answers.distress) +
    impactItemScore(answers.home) +
    impactItemScore(answers.friends) +
    impactItemScore(answers.classroom) +
    impactItemScore(answers.leisure);
  const result = score >= 3 ? "มีปัญหา" : score >= 1 ? "เสี่ยง" : "ปกติ";

  return {
    answers,
    score,
    result,
  };
}

function interpretDifficulty(score: number, normalMax: number, borderlineMax: number) {
  if (score <= normalMax) return "ปกติ";
  if (score <= borderlineMax) return "เสี่ยง";
  return "มีปัญหา";
}

export function interpretScores(scores: SdqScores): SdqInterpretations {
  return {
    emotional: interpretDifficulty(scores.emotional, 4, 5),
    conduct: interpretDifficulty(scores.conduct, 2, 3),
    hyperactivity: interpretDifficulty(scores.hyperactivity, 5, 6),
    peerProblems: interpretDifficulty(scores.peerProblems, 2, 3),
    prosocial: scores.prosocial >= 6 ? "จุดแข็ง" : scores.prosocial === 5 ? "ปกติ" : "ควรปรับปรุง",
    total: interpretDifficulty(scores.totalDifficulties, 11, 15),
  };
}

export function scoreSdqAssessment(input: SdqAssessmentInput): SdqAssessmentScore {
  validateCoreAnswers(input.answers);

  const scores: SdqScores = {
    emotional: 0,
    conduct: 0,
    hyperactivity: 0,
    peerProblems: 0,
    prosocial: 0,
    totalDifficulties: 0,
  };

  input.answers.forEach((answer, index) => {
    const difficultyScore = reversedDifficultyIndexes.has(index) ? 2 - answer : answer;

    if (domains.emotional.includes(index)) {
      scores.emotional += difficultyScore;
    } else if (domains.conduct.includes(index)) {
      scores.conduct += difficultyScore;
    } else if (domains.hyperactivity.includes(index)) {
      scores.hyperactivity += difficultyScore;
    } else if (domains.peerProblems.includes(index)) {
      scores.peerProblems += difficultyScore;
    } else if (domains.prosocial.includes(index)) {
      scores.prosocial += answer;
    }
  });

  scores.totalDifficulties =
    scores.emotional +
    scores.conduct +
    scores.hyperactivity +
    scores.peerProblems;

  return {
    answers: input.answers,
    scores,
    interpretations: interpretScores(scores),
    impact: calculateImpactResult(input.impactAnswers),
  };
}
