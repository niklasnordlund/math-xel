import {
  getGenerationConfig,
  ROUND_QUESTION_COUNT,
} from "./mathConfig";
import type {
  MathQuestion,
  RoundSetup,
  StandardMathQuestion,
} from "./mathTypes";

type RandomSource = () => number;

function randomInt(min: number, max: number, random: RandomSource) {
  return Math.floor(random() * (max - min + 1)) + min;
}

function questionId(category: RoundSetup["category"], index: number) {
  return `${category}-${index + 1}`;
}

function generateAdditionQuestion(
  setup: RoundSetup,
  index: number,
  random: RandomSource,
): StandardMathQuestion {
  const { addSubtractMax } = getGenerationConfig(
    setup.gradeLevel,
    setup.difficulty,
  );
  const first = randomInt(0, addSubtractMax, random);
  const second = randomInt(0, addSubtractMax - first, random);
  const answer = first + second;

  return {
    id: questionId("addition", index),
    category: "addition",
    operands: [first, second],
    operator: "+",
    prompt: `${first} + ${second}`,
    answer,
  };
}

function generateSubtractionQuestion(
  setup: RoundSetup,
  index: number,
  random: RandomSource,
): StandardMathQuestion {
  const { addSubtractMax } = getGenerationConfig(
    setup.gradeLevel,
    setup.difficulty,
  );
  const answer = randomInt(0, addSubtractMax, random);
  const second = randomInt(0, addSubtractMax - answer, random);
  const first = answer + second;

  return {
    id: questionId("subtraction", index),
    category: "subtraction",
    operands: [first, second],
    operator: "-",
    prompt: `${first} - ${second}`,
    answer,
  };
}

function generateMultiplicationQuestion(
  setup: RoundSetup,
  index: number,
  random: RandomSource,
): StandardMathQuestion {
  const { multiplyFactorMax } = getGenerationConfig(
    setup.gradeLevel,
    setup.difficulty,
  );
  const first = randomInt(1, multiplyFactorMax, random);
  const second = randomInt(1, multiplyFactorMax, random);

  return {
    id: questionId("multiplication", index),
    category: "multiplication",
    operands: [first, second],
    operator: "x",
    prompt: `${first} x ${second}`,
    answer: first * second,
  };
}

function generateDivisionQuestion(
  setup: RoundSetup,
  index: number,
  random: RandomSource,
): StandardMathQuestion {
  const { multiplyFactorMax } = getGenerationConfig(
    setup.gradeLevel,
    setup.difficulty,
  );
  const divisor = randomInt(1, multiplyFactorMax, random);
  const quotient = randomInt(1, multiplyFactorMax, random);
  const dividend = divisor * quotient;

  return {
    id: questionId("division", index),
    category: "division",
    operands: [dividend, divisor],
    operator: "÷",
    prompt: `${dividend} ÷ ${divisor}`,
    answer: quotient,
  };
}

function generateLongDivisionQuestion(
  setup: RoundSetup,
  index: number,
  random: RandomSource,
): MathQuestion {
  const { multiplyFactorMax, longDivisionQuotientMax } = getGenerationConfig(
    setup.gradeLevel,
    setup.difficulty,
  );
  const divisor = randomInt(1, multiplyFactorMax, random);
  const quotient = randomInt(2, longDivisionQuotientMax, random);
  const dividend = divisor * quotient;
  const product = divisor * quotient;
  const remainder = dividend - product;

  return {
    id: questionId("long-division", index),
    category: "long-division",
    dividend,
    divisor,
    quotient,
    remainder,
    prompt: `${dividend} ÷ ${divisor}`,
    answer: quotient,
    steps: [
      {
        kind: "estimate-quotient",
        prompt: `How many times does ${divisor} go into ${dividend}?`,
        answer: quotient,
      },
      {
        kind: "multiply",
        prompt: `Multiply ${quotient} x ${divisor}`,
        answer: product,
      },
      {
        kind: "subtract",
        prompt: `Subtract ${product} from ${dividend}`,
        answer: remainder,
      },
      {
        kind: "final-answer",
        prompt: "Enter the quotient",
        answer: quotient,
      },
    ],
  };
}

export function generateQuestion(
  setup: RoundSetup,
  index = 0,
  random: RandomSource = Math.random,
): MathQuestion {
  switch (setup.category) {
    case "addition":
      return generateAdditionQuestion(setup, index, random);
    case "subtraction":
      return generateSubtractionQuestion(setup, index, random);
    case "multiplication":
      return generateMultiplicationQuestion(setup, index, random);
    case "division":
      return generateDivisionQuestion(setup, index, random);
    case "long-division":
      return generateLongDivisionQuestion(setup, index, random);
  }
}

export function generateRoundQuestions(
  setup: RoundSetup,
  count = ROUND_QUESTION_COUNT,
  random: RandomSource = Math.random,
) {
  return Array.from({ length: count }, (_, index) =>
    generateQuestion(setup, index, random),
  );
}

