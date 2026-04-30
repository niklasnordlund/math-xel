import type { Difficulty, GradeLevel, MathCategory } from "./mathTypes";

export const ROUND_QUESTION_COUNT = 20;

export const gradeLevels = [1, 2, 3, 4, 5] as const;

export const difficulties: Array<{ id: Difficulty; label: string }> = [
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
];

export const categories: Array<{ id: MathCategory; label: string }> = [
  { id: "addition", label: "Addition" },
  { id: "subtraction", label: "Subtraction" },
  { id: "multiplication", label: "Multiplication" },
  { id: "division", label: "Division" },
  { id: "long-division", label: "Long division" },
];

export type MathGenerationConfig = {
  addSubtractMax: number;
  multiplyFactorMax: number;
  longDivisionQuotientMax: number;
};

export const mathGenerationConfig: Record<
  GradeLevel,
  Record<Difficulty, MathGenerationConfig>
> = {
  1: {
    easy: {
      addSubtractMax: 10,
      multiplyFactorMax: 2,
      longDivisionQuotientMax: 5,
    },
    medium: {
      addSubtractMax: 20,
      multiplyFactorMax: 3,
      longDivisionQuotientMax: 8,
    },
    hard: {
      addSubtractMax: 50,
      multiplyFactorMax: 5,
      longDivisionQuotientMax: 10,
    },
  },
  2: {
    easy: {
      addSubtractMax: 25,
      multiplyFactorMax: 5,
      longDivisionQuotientMax: 10,
    },
    medium: {
      addSubtractMax: 50,
      multiplyFactorMax: 8,
      longDivisionQuotientMax: 12,
    },
    hard: {
      addSubtractMax: 100,
      multiplyFactorMax: 10,
      longDivisionQuotientMax: 20,
    },
  },
  3: {
    easy: {
      addSubtractMax: 100,
      multiplyFactorMax: 8,
      longDivisionQuotientMax: 20,
    },
    medium: {
      addSubtractMax: 250,
      multiplyFactorMax: 10,
      longDivisionQuotientMax: 40,
    },
    hard: {
      addSubtractMax: 500,
      multiplyFactorMax: 12,
      longDivisionQuotientMax: 60,
    },
  },
  4: {
    easy: {
      addSubtractMax: 250,
      multiplyFactorMax: 10,
      longDivisionQuotientMax: 50,
    },
    medium: {
      addSubtractMax: 500,
      multiplyFactorMax: 12,
      longDivisionQuotientMax: 80,
    },
    hard: {
      addSubtractMax: 1000,
      multiplyFactorMax: 12,
      longDivisionQuotientMax: 100,
    },
  },
  5: {
    easy: {
      addSubtractMax: 500,
      multiplyFactorMax: 12,
      longDivisionQuotientMax: 80,
    },
    medium: {
      addSubtractMax: 1000,
      multiplyFactorMax: 12,
      longDivisionQuotientMax: 100,
    },
    hard: {
      addSubtractMax: 1000,
      multiplyFactorMax: 12,
      longDivisionQuotientMax: 120,
    },
  },
};

export function getGenerationConfig(
  gradeLevel: GradeLevel,
  difficulty: Difficulty,
) {
  return mathGenerationConfig[gradeLevel][difficulty];
}

export function getCategoryLabel(category: MathCategory) {
  return categories.find((item) => item.id === category)?.label ?? category;
}

export function getDifficultyLabel(difficulty: Difficulty) {
  return difficulties.find((item) => item.id === difficulty)?.label ?? difficulty;
}

