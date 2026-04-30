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
  GradeLevel,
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

function isStandardQuestion(
  question: ActiveRound["questions"][number],
): question is StandardMathQuestion {
  return question.category !== "long-division";
}

function App() {
  const [currentView, setCurrentView] = useState<AppView>("player");
  const [players, setPlayers] = useState<string[]>(() =>
    loadJson<string[]>(PLAYER_STORAGE_KEY, []),
  );
  const [setup, setSetup] = useState<RoundSetup>(() =>
    loadJson<RoundSetup>(SETUP_STORAGE_KEY, defaultSetup),
  );
  const [activeRound, setActiveRound] = useState<ActiveRound | null>(null);
  const [answerRecords, setAnswerRecords] = useState<AnswerRecord[]>([]);
  const [answerInput, setAnswerInput] = useState("");
  const [answerError, setAnswerError] = useState("");
  const [answerFeedback, setAnswerFeedback] = useState<AnswerFeedback | null>(
    null,
  );
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [roundFinishedAt, setRoundFinishedAt] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [nameError, setNameError] = useState("");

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

  useEffect(() => {
    saveJson(SETUP_STORAGE_KEY, setup);
  }, [setup]);

  useEffect(() => {
    saveJson(PLAYER_STORAGE_KEY, players);
  }, [players]);

  useEffect(() => {
    if (!activeRound || currentView !== "practice" || roundFinishedAt) {
      return;
    }

    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeRound, currentView, roundFinishedAt]);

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

        if (activeRound.category === "long-division") {
          return (
            <section className="panel panel--sunny">
              <p className="panel-label">Long division</p>
              <p className="empty-state">
                Guided long division practice starts in slice 6. Choose addition,
                subtraction, multiplication, or division for the slice 5 flow.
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

        if (!currentQuestion || !isStandardQuestion(currentQuestion)) {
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
          <section className="panel panel--sunny">
            <p className="panel-label">High scores</p>
            <p className="empty-state">
              High score storage and ranking arrive in slice 7.
            </p>
          </section>
        );
      case "settings":
        return (
          <section className="panel panel--sunny">
            <p className="panel-label">Settings</p>
            <p className="empty-state">
              Local reset controls arrive with the high score slice.
            </p>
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
