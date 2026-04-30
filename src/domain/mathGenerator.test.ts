import { describe, expect, it } from "vitest";
import {
  categories,
  difficulties,
  getGenerationConfig,
  gradeLevels,
  ROUND_QUESTION_COUNT,
} from "./mathConfig";
import { generateQuestion, generateRoundQuestions } from "./mathGenerator";
import type { MathCategory, RoundSetup } from "./mathTypes";

const baseSetup: RoundSetup = {
  playerName: "Axel",
  gradeLevel: 3,
  difficulty: "medium",
  category: "addition",
};

function setupFor(category: MathCategory): RoundSetup {
  return {
    ...baseSetup,
    category,
  };
}

describe("generateRoundQuestions", () => {
  it("creates a 20-question round", () => {
    const questions = generateRoundQuestions(setupFor("multiplication"));

    expect(questions).toHaveLength(ROUND_QUESTION_COUNT);
  });

  it("generates every configured category", () => {
    for (const category of categories) {
      const question = generateQuestion(setupFor(category.id));

      expect(question.category).toBe(category.id);
      expect(Number.isInteger(question.answer)).toBe(true);
    }
  });
});

describe("addition and subtraction", () => {
  it("keeps addition totals inside the configured range", () => {
    for (const gradeLevel of gradeLevels) {
      for (const difficulty of difficulties) {
        const setup: RoundSetup = {
          ...baseSetup,
          gradeLevel,
          difficulty: difficulty.id,
          category: "addition",
        };
        const config = getGenerationConfig(gradeLevel, difficulty.id);
        const questions = generateRoundQuestions(setup, 100);

        for (const question of questions) {
          expect(question.answer).toBeGreaterThanOrEqual(0);
          expect(question.answer).toBeLessThanOrEqual(config.addSubtractMax);
        }
      }
    }
  });

  it("never creates negative subtraction answers", () => {
    for (const gradeLevel of gradeLevels) {
      for (const difficulty of difficulties) {
        const setup: RoundSetup = {
          ...baseSetup,
          gradeLevel,
          difficulty: difficulty.id,
          category: "subtraction",
        };
        const config = getGenerationConfig(gradeLevel, difficulty.id);
        const questions = generateRoundQuestions(setup, 100);

        for (const question of questions) {
          expect(question.answer).toBeGreaterThanOrEqual(0);
          expect(question.answer).toBeLessThanOrEqual(config.addSubtractMax);
        }
      }
    }
  });
});

describe("multiplication and division", () => {
  it("keeps multiplication factors within 1-12", () => {
    for (const gradeLevel of gradeLevels) {
      for (const difficulty of difficulties) {
        const setup: RoundSetup = {
          ...baseSetup,
          gradeLevel,
          difficulty: difficulty.id,
          category: "multiplication",
        };
        const config = getGenerationConfig(gradeLevel, difficulty.id);
        const questions = generateRoundQuestions(setup, 100);

        for (const question of questions) {
          if (question.category !== "multiplication") {
            throw new Error("Expected multiplication question");
          }

          expect(question.operands[0]).toBeGreaterThanOrEqual(1);
          expect(question.operands[0]).toBeLessThanOrEqual(12);
          expect(question.operands[0]).toBeLessThanOrEqual(
            config.multiplyFactorMax,
          );
          expect(question.operands[1]).toBeGreaterThanOrEqual(1);
          expect(question.operands[1]).toBeLessThanOrEqual(12);
          expect(question.operands[1]).toBeLessThanOrEqual(
            config.multiplyFactorMax,
          );
        }
      }
    }
  });

  it("always creates whole-number division facts", () => {
    for (const gradeLevel of gradeLevels) {
      for (const difficulty of difficulties) {
        const setup: RoundSetup = {
          ...baseSetup,
          gradeLevel,
          difficulty: difficulty.id,
          category: "division",
        };
        const questions = generateRoundQuestions(setup, 100);

        for (const question of questions) {
          if (question.category !== "division") {
            throw new Error("Expected division question");
          }

          const [dividend, divisor] = question.operands;
          expect(dividend % divisor).toBe(0);
          expect(question.answer).toBe(dividend / divisor);
          expect(question.answer).toBeGreaterThanOrEqual(1);
          expect(question.answer).toBeLessThanOrEqual(12);
        }
      }
    }
  });
});

describe("long division", () => {
  it("creates whole-number long division with guided steps", () => {
    const questions = generateRoundQuestions(setupFor("long-division"), 100);

    for (const question of questions) {
      if (question.category !== "long-division") {
        throw new Error("Expected long division question");
      }

      expect(question.dividend % question.divisor).toBe(0);
      expect(question.quotient).toBe(question.dividend / question.divisor);
      expect(question.answer).toBe(question.quotient);
      expect(question.remainder).toBe(0);
      expect(question.steps.map((step) => step.kind)).toEqual([
        "estimate-quotient",
        "multiply",
        "subtract",
        "final-answer",
      ]);
    }
  });
});

