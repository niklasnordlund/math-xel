import { FormEvent, useEffect, useMemo, useState } from "react";
import "./App.css";
import {
  categories,
  difficulties,
  getCategoryLabel,
  getDifficultyLabel,
  gradeLevels,
  ROUND_QUESTION_COUNT,
} from "./domain/mathConfig";
import { generateRoundQuestions } from "./domain/mathGenerator";
import type {
  ActiveRound,
  Difficulty,
  GradeLevel,
  LongDivisionQuestion,
  MathCategory,
  RoundSetup,
  StandardMathQuestion,
} from "./domain/mathTypes";

type AppView =
  | "player"
  | "setup"
  | "practice"
  | "summary"
  | "hockey"
  | "scores"
  | "settings";

const PLAYER_STORAGE_KEY = "mathXel.players";
const SETUP_STORAGE_KEY = "mathXel.lastSetup";
const HIGH_SCORE_STORAGE_KEY = "mathXel.highScores";

type AnswerRecord = {
  questionId: string;
  givenAnswer: number;
  correctAnswer: number;
  isCorrect: boolean;
  answeredAt: string;
};

type AnswerFeedback = {
  isCorrect: boolean;
  correctAnswer: number;
};

type HighScore = {
  id: string;
  roundId: string;
  playerName: string;
  gradeLevel: GradeLevel;
  difficulty: Difficulty;
  category: MathCategory;
  correctCount: number;
  totalQuestions: 20;
  elapsedMs: number;
  createdAt: string;
};

type ScoreFilter = {
  gradeLevel: GradeLevel;
  difficulty: Difficulty;
  category: MathCategory;
};

const views: Array<{ id: AppView; label: string; eyebrow: string }> = [
  { id: "player", label: "Player", eyebrow: "Start" },
  { id: "setup", label: "Setup", eyebrow: "Choose" },
  { id: "practice", label: "Practice", eyebrow: "Solve" },
  { id: "summary", label: "Summary", eyebrow: "Review" },
  { id: "hockey", label: "Hockey", eyebrow: "Reward" },
  { id: "scores", label: "Scores", eyebrow: "Records" },
  { id: "settings", label: "Settings", eyebrow: "Local" },
];

const viewDescriptions: Record<AppView, string> = {
  player: "Enter or pick a student name.",
  setup: "Choose grade, difficulty, math facts, and hockey team theme.",
  practice: "Answer 20 math facts with immediate feedback.",
  summary: "Review correct answers and practice time.",
  hockey: "Shoot one puck for every correct answer.",
  scores: "See local top 10 high scores.",
  settings: "Manage local app settings and reset scores.",
};

const defaultSetup: RoundSetup = {
  playerName: "",
  gradeLevel: 3,
  difficulty: "medium",
  category: "addition",
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const item = window.localStorage.getItem(key);
    return item ? (JSON.parse(item) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson<T>(key: string, value: T) {
  window.localStorage.setItem(key, JSON.stringify(value));
}

function formatElapsedTime(elapsedMs: number) {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function compareScores(first: HighScore, second: HighScore) {
  if (second.correctCount !== first.correctCount) {
    return second.correctCount - first.correctCount;
  }

  if (first.elapsedMs !== second.elapsedMs) {
    return first.elapsedMs - second.elapsedMs;
  }

  return Date.parse(first.createdAt) - Date.parse(second.createdAt);
}

function scoreBucketKey(score: Pick<HighScore, "gradeLevel" | "difficulty" | "category">) {
  return `${score.gradeLevel}:${score.difficulty}:${score.category}`;
}

function addHighScore(existingScores: HighScore[], nextScore: HighScore) {
  const nextBucket = scoreBucketKey(nextScore);
  const otherScores = existingScores.filter(
    (score) => scoreBucketKey(score) !== nextBucket && score.roundId !== nextScore.roundId,
  );
  const bucketScores = existingScores
    .filter((score) => scoreBucketKey(score) === nextBucket)
    .filter((score) => score.roundId !== nextScore.roundId);

  return [...otherScores, ...[...bucketScores, nextScore].sort(compareScores).slice(0, 10)];
}

function isStandardQuestion(
  question: ActiveRound["questions"][number],
): question is StandardMathQuestion {
  return question.category !== "long-division";
}

function isLongDivisionQuestion(
  question: ActiveRound["questions"][number],
): question is LongDivisionQuestion {
  return question.category === "long-division";
}

function App() {
  const [currentView, setCurrentView] = useState<AppView>("player");
  const [players, setPlayers] = useState<string[]>(() =>
    loadJson<string[]>(PLAYER_STORAGE_KEY, []),
  );
  const [setup, setSetup] = useState<RoundSetup>(() =>
    loadJson<RoundSetup>(SETUP_STORAGE_KEY, defaultSetup),
  );
  const [highScores, setHighScores] = useState<HighScore[]>(() =>
    loadJson<HighScore[]>(HIGH_SCORE_STORAGE_KEY, []),
  );
  const [scoreFilter, setScoreFilter] = useState<ScoreFilter>(() => {
    const lastSetup = loadJson<RoundSetup>(SETUP_STORAGE_KEY, defaultSetup);
    return {
      gradeLevel: lastSetup.gradeLevel,
      difficulty: lastSetup.difficulty,
      category: lastSetup.category,
    };
  });
  const [activeRound, setActiveRound] = useState<ActiveRound | null>(null);
  const [answerRecords, setAnswerRecords] = useState<AnswerRecord[]>([]);
  const [answerInput, setAnswerInput] = useState("");
  const [answerError, setAnswerError] = useState("");
  const [answerFeedback, setAnswerFeedback] = useState<AnswerFeedback | null>(
    null,
  );
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [currentLongDivisionStepIndex, setCurrentLongDivisionStepIndex] =
    useState(0);
  const [longDivisionStepResults, setLongDivisionStepResults] = useState<
    boolean[]
  >([]);
  const [roundFinishedAt, setRoundFinishedAt] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [nameError, setNameError] = useState("");
  const [resetMessage, setResetMessage] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [savedScoreRoundIds, setSavedScoreRoundIds] = useState<string[]>([]);

  const currentStep = useMemo(
    () => views.findIndex((view) => view.id === currentView) + 1,
    [currentView],
  );

  const trimmedName = setup.playerName.trim();
  const canStartRound = trimmedName.length > 0;
  const correctCount = answerRecords.filter((record) => record.isCorrect).length;
  const answeredCount = answerRecords.length;
  const elapsedMs = activeRound
    ? (roundFinishedAt ? Date.parse(roundFinishedAt) : now) -
      Date.parse(activeRound.startedAt)
    : 0;
  const filteredHighScores = highScores
    .filter(
      (score) =>
        score.gradeLevel === scoreFilter.gradeLevel &&
        score.difficulty === scoreFilter.difficulty &&
        score.category === scoreFilter.category,
    )
    .sort(compareScores)
    .slice(0, 10);

  useEffect(() => {
    saveJson(SETUP_STORAGE_KEY, setup);
  }, [setup]);

  useEffect(() => {
    saveJson(PLAYER_STORAGE_KEY, players);
  }, [players]);

  useEffect(() => {
    saveJson(HIGH_SCORE_STORAGE_KEY, highScores);
  }, [highScores]);

  useEffect(() => {
    if (!activeRound || currentView !== "practice" || roundFinishedAt) {
      return;
    }

    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeRound, currentView, roundFinishedAt]);

  useEffect(() => {
    if (
      !activeRound ||
      !roundFinishedAt ||
      answerRecords.length !== activeRound.totalQuestions ||
      savedScoreRoundIds.includes(activeRound.id)
    ) {
      return;
    }

    const completedScore: HighScore = {
      id: crypto.randomUUID(),
      roundId: activeRound.id,
      playerName: activeRound.playerName,
      gradeLevel: activeRound.gradeLevel,
      difficulty: activeRound.difficulty,
      category: activeRound.category,
      correctCount,
      totalQuestions: activeRound.totalQuestions,
      elapsedMs,
      createdAt: roundFinishedAt,
    };

    setHighScores((current) => addHighScore(current, completedScore));
    setScoreFilter({
      gradeLevel: activeRound.gradeLevel,
      difficulty: activeRound.difficulty,
      category: activeRound.category,
    });
    setSavedScoreRoundIds((current) => [...current, activeRound.id]);
  }, [
    activeRound,
    answerRecords.length,
    correctCount,
    elapsedMs,
    roundFinishedAt,
    savedScoreRoundIds,
  ]);

  const updateSetup = <Key extends keyof RoundSetup>(
    key: Key,
    value: RoundSetup[Key],
  ) => {
    setSetup((current) => ({ ...current, [key]: value }));
    if (key === "playerName" && String(value).trim()) {
      setNameError("");
    }
  };

  const choosePlayer = (playerName: string) => {
    updateSetup("playerName", playerName);
    setCurrentView("setup");
  };

  const updateScoreFilter = <Key extends keyof ScoreFilter>(
    key: Key,
    value: ScoreFilter[Key],
  ) => {
    setScoreFilter((current) => ({ ...current, [key]: value }));
  };

  const resetHighScores = () => {
    setHighScores([]);
    setConfirmReset(false);
    setResetMessage("High scores were reset on this device.");
  };

  const startRound = (event?: FormEvent) => {
    event?.preventDefault();

    if (!canStartRound) {
      setNameError("Enter a player name before starting.");
      setCurrentView("player");
      return;
    }

    const playerName = trimmedName;
    setPlayers((current) => {
      const withoutDuplicate = current.filter(
        (player) => player.toLowerCase() !== playerName.toLowerCase(),
      );
      return [playerName, ...withoutDuplicate].slice(0, 12);
    });

    const nextRound: ActiveRound = {
      ...setup,
      playerName,
      id: crypto.randomUUID(),
      questions: generateRoundQuestions({ ...setup, playerName }),
      totalQuestions: ROUND_QUESTION_COUNT,
      startedAt: new Date().toISOString(),
    };

    setSetup((current) => ({ ...current, playerName }));
    saveJson(SETUP_STORAGE_KEY, { ...setup, playerName });
    setActiveRound(nextRound);
    setAnswerRecords([]);
    setAnswerInput("");
    setAnswerError("");
    setAnswerFeedback(null);
    setCurrentQuestionIndex(0);
    setCurrentLongDivisionStepIndex(0);
    setLongDivisionStepResults([]);
    setRoundFinishedAt(null);
    setNow(Date.now());
    setCurrentView("practice");
  };

  const submitAnswer = (event: FormEvent) => {
    event.preventDefault();

    if (!activeRound || answerFeedback) {
      return;
    }

    const question = activeRound.questions[currentQuestionIndex];

    if (!question || !isStandardQuestion(question)) {
      return;
    }

    const numericAnswer = Number(answerInput.trim());
    if (!answerInput.trim() || !Number.isInteger(numericAnswer)) {
      setAnswerError("Enter a whole-number answer.");
      return;
    }

    const isCorrect = numericAnswer === question.answer;
    const nextRecord: AnswerRecord = {
      questionId: question.id,
      givenAnswer: numericAnswer,
      correctAnswer: question.answer,
      isCorrect,
      answeredAt: new Date().toISOString(),
    };

    setAnswerRecords((current) => [...current, nextRecord]);
    setAnswerFeedback({
      isCorrect,
      correctAnswer: question.answer,
    });
    setAnswerError("");

    if (currentQuestionIndex === activeRound.questions.length - 1) {
      setRoundFinishedAt(nextRecord.answeredAt);
    }
  };

  const submitLongDivisionStep = (event: FormEvent) => {
    event.preventDefault();

    if (!activeRound || answerFeedback) {
      return;
    }

    const question = activeRound.questions[currentQuestionIndex];

    if (!question || !isLongDivisionQuestion(question)) {
      return;
    }

    const step = question.steps[currentLongDivisionStepIndex];
    const numericAnswer = Number(answerInput.trim());

    if (!step || !answerInput.trim() || !Number.isInteger(numericAnswer)) {
      setAnswerError("Enter a whole-number answer.");
      return;
    }

    const isCorrect = numericAnswer === step.answer;
    const nextStepResults = [...longDivisionStepResults, isCorrect];
    const isLastStep =
      currentLongDivisionStepIndex === question.steps.length - 1;

    setLongDivisionStepResults(nextStepResults);
    setAnswerFeedback({
      isCorrect,
      correctAnswer: step.answer,
    });
    setAnswerError("");

    if (isLastStep) {
      const problemIsCorrect = nextStepResults.every(Boolean);
      const nextRecord: AnswerRecord = {
        questionId: question.id,
        givenAnswer: numericAnswer,
        correctAnswer: question.answer,
        isCorrect: problemIsCorrect,
        answeredAt: new Date().toISOString(),
      };

      setAnswerRecords((current) => [...current, nextRecord]);

      if (currentQuestionIndex === activeRound.questions.length - 1) {
        setRoundFinishedAt(nextRecord.answeredAt);
      }
    }
  };

  const moveToNextQuestion = () => {
    if (!activeRound) {
      return;
    }

    const isLastQuestion = currentQuestionIndex === activeRound.questions.length - 1;

    if (isLastQuestion) {
      setCurrentView("summary");
      return;
    }

    setCurrentQuestionIndex((index) => index + 1);
    setAnswerInput("");
    setAnswerError("");
    setAnswerFeedback(null);
    setCurrentLongDivisionStepIndex(0);
    setLongDivisionStepResults([]);
  };

  const moveToNextLongDivisionStep = () => {
    if (!activeRound) {
      return;
    }

    const question = activeRound.questions[currentQuestionIndex];

    if (!question || !isLongDivisionQuestion(question)) {
      return;
    }

    const isLastStep =
      currentLongDivisionStepIndex === question.steps.length - 1;

    if (isLastStep) {
      moveToNextQuestion();
      return;
    }

    setCurrentLongDivisionStepIndex((index) => index + 1);
    setAnswerInput("");
    setAnswerError("");
    setAnswerFeedback(null);
  };

  const renderContent = () => {
    switch (currentView) {
      case "player":
        return (
          <div className="content-grid">
            <section className="panel panel--sunny">
              <form onSubmit={startRound}>
                <label className="field">
                  <span>Player name</span>
                  <input
                    aria-describedby={nameError ? "name-error" : undefined}
                    aria-invalid={Boolean(nameError)}
                    className="text-input"
                    inputMode="text"
                    onChange={(event) =>
                      updateSetup("playerName", event.target.value)
                    }
                    placeholder="Axel"
                    type="text"
                    value={setup.playerName}
                  />
                </label>
                {nameError ? (
                  <p className="form-error" id="name-error">
                    {nameError}
                  </p>
                ) : null}
                <div className="button-row">
                  <button className="button button--primary" type="submit">
                    Start with this player
                  </button>
                  <button
                    className="button button--secondary"
                    onClick={() => setCurrentView("setup")}
                    type="button"
                  >
                    Choose setup
                  </button>
                </div>
              </form>
            </section>

            <section className="panel">
              <p className="panel-label">Saved players</p>
              {players.length > 0 ? (
                <div className="saved-list" role="list">
                  {players.map((player) => (
                    <button
                      className="saved-player"
                      key={player}
                      onClick={() => choosePlayer(player)}
                      type="button"
                    >
                      {player}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="empty-state">
                  Names will appear here after starting a round.
                </p>
              )}
            </section>
          </div>
        );
      case "setup":
        return (
          <form className="setup-stack" onSubmit={startRound}>
            <section className="panel panel--sunny">
              <label className="field">
                <span>Player name</span>
                <input
                  aria-describedby={nameError ? "setup-name-error" : undefined}
                  aria-invalid={Boolean(nameError)}
                  className="text-input"
                  inputMode="text"
                  onChange={(event) =>
                    updateSetup("playerName", event.target.value)
                  }
                  placeholder="Axel"
                  type="text"
                  value={setup.playerName}
                />
              </label>
              {nameError ? (
                <p className="form-error" id="setup-name-error">
                  {nameError}
                </p>
              ) : null}
            </section>

            <section className="panel">
              <p className="panel-label">Grade level</p>
              <div className="selector-grid selector-grid--five">
                {gradeLevels.map((gradeLevel) => (
                  <button
                    className={`choice-card choice-card--compact ${
                      setup.gradeLevel === gradeLevel ? "choice-card--active" : ""
                    }`}
                    key={gradeLevel}
                    onClick={() =>
                      updateSetup("gradeLevel", gradeLevel as GradeLevel)
                    }
                    type="button"
                  >
                    <span>Grade</span>
                    {gradeLevel}
                  </button>
                ))}
              </div>
            </section>

            <section className="panel">
              <p className="panel-label">Difficulty</p>
              <div className="selector-grid selector-grid--three">
                {difficulties.map((difficulty) => (
                  <button
                    className={`choice-card choice-card--compact ${
                      setup.difficulty === difficulty.id
                        ? "choice-card--active"
                        : ""
                    }`}
                    key={difficulty.id}
                    onClick={() => updateSetup("difficulty", difficulty.id)}
                    type="button"
                  >
                    <span>Level</span>
                    {difficulty.label}
                  </button>
                ))}
              </div>
            </section>

            <section className="panel">
              <p className="panel-label">Math facts</p>
              <div className="selector-grid selector-grid--categories">
                {categories.map((category) => (
                  <button
                    className={`choice-card choice-card--compact ${
                      setup.category === category.id ? "choice-card--active" : ""
                    }`}
                    key={category.id}
                    onClick={() => updateSetup("category", category.id)}
                    type="button"
                  >
                    <span>Category</span>
                    {category.label}
                  </button>
                ))}
              </div>
            </section>

            <section className="round-bar">
              <div>
                <p className="panel-label">Ready round</p>
                <p>
                  {trimmedName || "Player"} · Grade {setup.gradeLevel} ·{" "}
                  {getDifficultyLabel(setup.difficulty)} ·{" "}
                  {getCategoryLabel(setup.category)} · 20 facts
                </p>
              </div>
              <button className="button button--primary" type="submit">
                Start practice
              </button>
            </section>
          </form>
        );
      case "practice":
        if (!activeRound) {
          return (
            <section className="panel panel--sunny">
              <p className="panel-label">No round started</p>
              <p className="empty-state">
                Choose a player and setup to create a 20-question round.
              </p>
              <button
                className="button button--primary"
                onClick={() => setCurrentView("setup")}
                type="button"
              >
                Choose setup
              </button>
            </section>
          );
        }

        const currentQuestion = activeRound.questions[currentQuestionIndex];

        if (!currentQuestion) {
          return null;
        }

        if (isLongDivisionQuestion(currentQuestion)) {
          const currentStep =
            currentQuestion.steps[currentLongDivisionStepIndex];

          return (
            <section className="practice-flow">
              <div className="round-summary round-summary--compact">
                <p className="panel-label">Round in progress</p>
                <h3>{activeRound.playerName}</h3>
                <p>
                  Grade {activeRound.gradeLevel} ·{" "}
                  {getDifficultyLabel(activeRound.difficulty)} ·{" "}
                  {getCategoryLabel(activeRound.category)} ·{" "}
                  {formatElapsedTime(elapsedMs)}
                </p>
              </div>

              <div className="progress-strip" aria-label="Round progress">
                {activeRound.questions.map((question, index) => {
                  const record = answerRecords[index];
                  const statusClass = record
                    ? record.isCorrect
                      ? "question-slot--correct"
                      : "question-slot--incorrect"
                    : index === currentQuestionIndex
                      ? "question-slot--current"
                      : "";

                  return (
                    <div
                      className={`question-slot ${statusClass}`}
                      key={question.id}
                    >
                      <span>{index + 1}</span>
                    </div>
                  );
                })}
              </div>

              <form className="question-card long-division-card" onSubmit={submitLongDivisionStep}>
                <div>
                  <p className="panel-label">
                    Question {currentQuestionIndex + 1} of{" "}
                    {activeRound.totalQuestions}
                  </p>
                  <div className="long-division-problem">
                    <span>{currentQuestion.divisor}</span>
                    <strong>{currentQuestion.dividend}</strong>
                  </div>
                </div>

                <div className="long-division-steps" aria-label="Long division steps">
                  {currentQuestion.steps.map((step, index) => {
                    const isDone = index < currentLongDivisionStepIndex;
                    const isCurrent = index === currentLongDivisionStepIndex;
                    const wasCorrect = longDivisionStepResults[index];

                    return (
                      <div
                        className={`long-division-step ${
                          isCurrent ? "long-division-step--current" : ""
                        } ${
                          isDone
                            ? wasCorrect
                              ? "long-division-step--correct"
                              : "long-division-step--incorrect"
                            : ""
                        }`}
                        key={`${currentQuestion.id}-${step.kind}`}
                      >
                        <span>{index + 1}</span>
                        <strong>
                          {step.kind
                            .split("-")
                            .map(
                              (word) => word[0].toUpperCase() + word.slice(1),
                            )
                            .join(" ")}
                        </strong>
                      </div>
                    );
                  })}
                </div>

                <div className="step-prompt">
                  <p className="panel-label">
                    Step {currentLongDivisionStepIndex + 1} of{" "}
                    {currentQuestion.steps.length}
                  </p>
                  <h3>{currentStep.prompt}</h3>
                </div>

                <label className="field answer-field">
                  <span>Your answer</span>
                  <input
                    aria-describedby={answerError ? "answer-error" : undefined}
                    aria-invalid={Boolean(answerError)}
                    autoComplete="off"
                    className="text-input answer-input"
                    disabled={Boolean(answerFeedback)}
                    inputMode="numeric"
                    onChange={(event) => {
                      setAnswerInput(event.target.value);
                      setAnswerError("");
                    }}
                    pattern="[0-9]*"
                    type="text"
                    value={answerInput}
                  />
                </label>

                {answerError ? (
                  <p className="form-error" id="answer-error">
                    {answerError}
                  </p>
                ) : null}

                {answerFeedback ? (
                  <div
                    className={`feedback-box ${
                      answerFeedback.isCorrect
                        ? "feedback-box--correct"
                        : "feedback-box--incorrect"
                    }`}
                    role="status"
                  >
                    <strong>
                      {answerFeedback.isCorrect ? "Correct!" : "Not quite."}
                    </strong>
                    {!answerFeedback.isCorrect ? (
                      <span>
                        The correct answer for this step is{" "}
                        {answerFeedback.correctAnswer}.
                      </span>
                    ) : null}
                  </div>
                ) : null}

                <div className="practice-actions">
                  {answerFeedback ? (
                    <button
                      className="button button--primary"
                      onClick={moveToNextLongDivisionStep}
                      type="button"
                    >
                      {currentLongDivisionStepIndex ===
                        currentQuestion.steps.length - 1
                        ? answeredCount === activeRound.totalQuestions
                          ? "See summary"
                          : "Next question"
                        : "Next step"}
                    </button>
                  ) : (
                    <button className="button button--primary" type="submit">
                      Check step
                    </button>
                  )}
                </div>
              </form>
            </section>
          );
        }

        if (!isStandardQuestion(currentQuestion)) {
          return null;
        }

        return (
          <section className="practice-flow">
            <div className="round-summary round-summary--compact">
              <p className="panel-label">Round in progress</p>
              <h3>{activeRound.playerName}</h3>
              <p>
                Grade {activeRound.gradeLevel} ·{" "}
                {getDifficultyLabel(activeRound.difficulty)} ·{" "}
                {getCategoryLabel(activeRound.category)} ·{" "}
                {formatElapsedTime(elapsedMs)}
              </p>
            </div>

            <div className="progress-strip" aria-label="Round progress">
              {activeRound.questions.map((question, index) => {
                const record = answerRecords[index];
                const statusClass = record
                  ? record.isCorrect
                    ? "question-slot--correct"
                    : "question-slot--incorrect"
                  : index === currentQuestionIndex
                    ? "question-slot--current"
                    : "";

                return (
                  <div
                    className={`question-slot ${statusClass}`}
                    key={question.id}
                  >
                    <span>{index + 1}</span>
                  </div>
                );
              })}
            </div>

            <form className="question-card" onSubmit={submitAnswer}>
              <div>
                <p className="panel-label">
                  Question {currentQuestionIndex + 1} of{" "}
                  {activeRound.totalQuestions}
                </p>
                <div className="math-prompt">{currentQuestion.prompt}</div>
              </div>

              <label className="field answer-field">
                <span>Your answer</span>
                <input
                  aria-describedby={answerError ? "answer-error" : undefined}
                  aria-invalid={Boolean(answerError)}
                  autoComplete="off"
                  className="text-input answer-input"
                  disabled={Boolean(answerFeedback)}
                  inputMode="numeric"
                  onChange={(event) => {
                    setAnswerInput(event.target.value);
                    setAnswerError("");
                  }}
                  pattern="[0-9]*"
                  type="text"
                  value={answerInput}
                />
              </label>

              {answerError ? (
                <p className="form-error" id="answer-error">
                  {answerError}
                </p>
              ) : null}

              {answerFeedback ? (
                <div
                  className={`feedback-box ${
                    answerFeedback.isCorrect
                      ? "feedback-box--correct"
                      : "feedback-box--incorrect"
                  }`}
                  role="status"
                >
                  <strong>
                    {answerFeedback.isCorrect ? "Correct!" : "Not quite."}
                  </strong>
                  {!answerFeedback.isCorrect ? (
                    <span>The correct answer is {answerFeedback.correctAnswer}.</span>
                  ) : null}
                </div>
              ) : null}

              <div className="practice-actions">
                {answerFeedback ? (
                  <button
                    className="button button--primary"
                    onClick={moveToNextQuestion}
                    type="button"
                  >
                    {answeredCount === activeRound.totalQuestions
                      ? "See summary"
                      : "Next question"}
                  </button>
                ) : (
                  <button className="button button--primary" type="submit">
                    Check answer
                  </button>
                )}
              </div>
            </form>
          </section>
        );
      case "summary":
        return activeRound && roundFinishedAt ? (
          <section className="summary-grid">
            <div className="summary-card summary-card--hero">
              <p className="panel-label">Round complete</p>
              <h3>
                {correctCount} / {activeRound.totalQuestions}
              </h3>
              <p>Correct answers</p>
            </div>
            <div className="summary-card">
              <p className="panel-label">Practice time</p>
              <h3>{formatElapsedTime(elapsedMs)}</h3>
              <p>No time limit, just your final time.</p>
            </div>
            <div className="summary-card">
              <p className="panel-label">Puck shots earned</p>
              <h3>{correctCount}</h3>
              <p>Hockey reward gameplay arrives in slice 8.</p>
            </div>
            <div className="question-review">
              {activeRound.questions.map((question, index) => {
                const record = answerRecords[index];

                return (
                  <div
                    className={`review-row ${
                      record?.isCorrect ? "review-row--correct" : ""
                    }`}
                    key={question.id}
                  >
                    <span>{index + 1}</span>
                    <strong>{question.prompt}</strong>
                    <em>
                      {record?.givenAnswer ?? "-"} / {question.answer}
                    </em>
                  </div>
                );
              })}
            </div>
            <div className="button-row">
              <button
                className="button button--primary"
                onClick={() => startRound()}
                type="button"
              >
                Practice again
              </button>
              <button
                className="button button--secondary"
                onClick={() => setCurrentView("setup")}
                type="button"
              >
                Change setup
              </button>
            </div>
          </section>
        ) : (
          <section className="panel panel--sunny">
            <p className="panel-label">No completed round</p>
            <p className="empty-state">Finish a practice round to see a summary.</p>
          </section>
        );
      case "scores":
        return (
          <section className="scores-screen">
            <div className="score-filter-grid">
              <section className="panel">
                <p className="panel-label">Grade</p>
                <div className="mini-selector">
                  {gradeLevels.map((gradeLevel) => (
                    <button
                      className={
                        scoreFilter.gradeLevel === gradeLevel ? "active" : ""
                      }
                      key={gradeLevel}
                      onClick={() =>
                        updateScoreFilter("gradeLevel", gradeLevel as GradeLevel)
                      }
                      type="button"
                    >
                      {gradeLevel}
                    </button>
                  ))}
                </div>
              </section>
              <section className="panel">
                <p className="panel-label">Difficulty</p>
                <div className="mini-selector">
                  {difficulties.map((difficulty) => (
                    <button
                      className={
                        scoreFilter.difficulty === difficulty.id ? "active" : ""
                      }
                      key={difficulty.id}
                      onClick={() =>
                        updateScoreFilter("difficulty", difficulty.id)
                      }
                      type="button"
                    >
                      {difficulty.label}
                    </button>
                  ))}
                </div>
              </section>
              <section className="panel score-filter-category">
                <p className="panel-label">Category</p>
                <div className="mini-selector">
                  {categories.map((category) => (
                    <button
                      className={
                        scoreFilter.category === category.id ? "active" : ""
                      }
                      key={category.id}
                      onClick={() => updateScoreFilter("category", category.id)}
                      type="button"
                    >
                      {category.label}
                    </button>
                  ))}
                </div>
              </section>
            </div>

            <section className="scoreboard">
              <div className="scoreboard-header">
                <div>
                  <p className="panel-label">Top 10</p>
                  <h3>
                    Grade {scoreFilter.gradeLevel} ·{" "}
                    {getDifficultyLabel(scoreFilter.difficulty)} ·{" "}
                    {getCategoryLabel(scoreFilter.category)}
                  </h3>
                </div>
                <button
                  className="button button--secondary"
                  onClick={() => setCurrentView("settings")}
                  type="button"
                >
                  Settings
                </button>
              </div>

              {filteredHighScores.length > 0 ? (
                <ol className="score-list">
                  {filteredHighScores.map((score, index) => (
                    <li className="score-row" key={score.id}>
                      <span>{index + 1}</span>
                      <strong>{score.playerName}</strong>
                      <em>
                        {score.correctCount}/{score.totalQuestions}
                      </em>
                      <small>{formatElapsedTime(score.elapsedMs)}</small>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="empty-state">
                  Finish a round for this grade, difficulty, and category to add
                  a score.
                </p>
              )}
            </section>
          </section>
        );
      case "settings":
        return (
          <section className="settings-screen">
            <section className="panel panel--sunny">
              <p className="panel-label">Local high scores</p>
              <h3>{highScores.length}</h3>
              <p>
                Scores are stored only in this browser. Resetting removes every
                local high score for every player.
              </p>
              <button
                className="button button--danger"
                disabled={highScores.length === 0}
                onClick={() => {
                  setConfirmReset(true);
                  setResetMessage("");
                }}
                type="button"
              >
                Reset all high scores
              </button>
              {confirmReset ? (
                <div className="reset-confirm">
                  <p>Reset every high score stored in this browser?</p>
                  <div className="button-row">
                    <button
                      className="button button--danger"
                      onClick={resetHighScores}
                      type="button"
                    >
                      Yes, reset scores
                    </button>
                    <button
                      className="button button--secondary"
                      onClick={() => setConfirmReset(false)}
                      type="button"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
              {resetMessage ? <p className="settings-note">{resetMessage}</p> : null}
            </section>
          </section>
        );
      default:
        return (
          <section className="panel panel--sunny">
            <p className="panel-label">{views[currentStep - 1].label}</p>
            <p className="empty-state">
              This screen will be built in a later slice.
            </p>
          </section>
        );
    }
  };

  return (
    <main className="app-shell">
      <header className="app-header" aria-labelledby="app-title">
        <div className="app-header__copy">
          <p className="eyebrow">Math facts + hockey rewards</p>
          <h1 className="brand-lockup" id="app-title">
            m<span>A</span>th-xel
          </h1>
          <p className="intro">
            A playful practice app for elementary math facts, built for iPad
            and ready for Cloudflare Pages.
          </p>
        </div>
        <div className="score-puck" aria-label="Rounds have 20 math facts">
          <span>20</span>
          <small>facts</small>
        </div>
      </header>

      <section className="app-workspace" aria-label="App layout preview">
        <nav className="screen-tabs" aria-label="Planned app screens">
          {views.map((view) => (
            <button
              aria-current={view.id === currentView ? "page" : undefined}
              className={`screen-tab ${
                view.id === currentView ? "screen-tab--active" : ""
              }`}
              key={view.id}
              onClick={() => setCurrentView(view.id)}
              type="button"
            >
              <span>{view.eyebrow}</span>
              {view.label}
            </button>
          ))}
        </nav>

        <article className="screen-panel">
          <div className="screen-panel__header">
            <div>
              <p className="step-count">Step {currentStep} of 7</p>
              <h2>{views[currentStep - 1].label}</h2>
              <p>{viewDescriptions[currentView]}</p>
            </div>
            <button
              className="button button--secondary"
              onClick={() => setCurrentView("scores")}
              type="button"
            >
              Scores
            </button>
          </div>

          {renderContent()}
        </article>
      </section>
    </main>
  );
}

export default App;
