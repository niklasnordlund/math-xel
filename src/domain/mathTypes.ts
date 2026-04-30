export type Difficulty = "easy" | "medium" | "hard";

export type MathCategory =
  | "addition"
  | "subtraction"
  | "multiplication"
  | "division"
  | "long-division";

export type GradeLevel = 1 | 2 | 3 | 4 | 5;

export type RoundSetup = {
  playerName: string;
  gradeLevel: GradeLevel;
  difficulty: Difficulty;
  category: MathCategory;
};

export type StandardMathCategory = Exclude<MathCategory, "long-division">;

type BaseQuestion = {
  id: string;
  prompt: string;
  answer: number;
};

export type StandardMathQuestion = BaseQuestion & {
  category: StandardMathCategory;
  operands: [number, number];
  operator: "+" | "-" | "x" | "÷";
};

export type LongDivisionStep =
  | {
      kind: "estimate-quotient";
      prompt: string;
      answer: number;
    }
  | {
      kind: "multiply";
      prompt: string;
      answer: number;
    }
  | {
      kind: "subtract";
      prompt: string;
      answer: number;
    }
  | {
      kind: "final-answer";
      prompt: string;
      answer: number;
    };

export type LongDivisionQuestion = BaseQuestion & {
  category: "long-division";
  dividend: number;
  divisor: number;
  quotient: number;
  remainder: number;
  steps: LongDivisionStep[];
};

export type MathQuestion = StandardMathQuestion | LongDivisionQuestion;

export type ActiveRound = RoundSetup & {
  id: string;
  questions: MathQuestion[];
  totalQuestions: 20;
  startedAt: string;
};

