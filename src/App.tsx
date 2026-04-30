import { FormEvent, useEffect, useMemo, useState } from "react";
import "./App.css";

type AppView =
  | "player"
  | "setup"
  | "practice"
  | "summary"
  | "hockey"
  | "scores"
  | "settings";

type Difficulty = "easy" | "medium" | "hard";
type MathCategory =
  | "addition"
  | "subtraction"
  | "multiplication"
  | "division"
  | "long-division";

type RoundSetup = {
  playerName: string;
  gradeLevel: number;
  difficulty: Difficulty;
  category: MathCategory;
};

type ActiveRound = RoundSetup & {
  id: string;
  totalQuestions: 20;
  startedAt: string;
};

const PLAYER_STORAGE_KEY = "mathXel.players";
const SETUP_STORAGE_KEY = "mathXel.lastSetup";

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

const gradeLevels = [1, 2, 3, 4, 5];

const difficulties: Array<{ id: Difficulty; label: string }> = [
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
];

const categories: Array<{ id: MathCategory; label: string }> = [
  { id: "addition", label: "Addition" },
  { id: "subtraction", label: "Subtraction" },
  { id: "multiplication", label: "Multiplication" },
  { id: "division", label: "Division" },
  { id: "long-division", label: "Long division" },
];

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

function getCategoryLabel(category: MathCategory) {
  return categories.find((item) => item.id === category)?.label ?? category;
}

function getDifficultyLabel(difficulty: Difficulty) {
  return difficulties.find((item) => item.id === difficulty)?.label ?? difficulty;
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
  const [nameError, setNameError] = useState("");

  const currentStep = useMemo(
    () => views.findIndex((view) => view.id === currentView) + 1,
    [currentView],
  );

  const trimmedName = setup.playerName.trim();
  const canStartRound = trimmedName.length > 0;

  useEffect(() => {
    saveJson(SETUP_STORAGE_KEY, setup);
  }, [setup]);

  useEffect(() => {
    saveJson(PLAYER_STORAGE_KEY, players);
  }, [players]);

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
      totalQuestions: 20,
      startedAt: new Date().toISOString(),
    };

    setSetup((current) => ({ ...current, playerName }));
    saveJson(SETUP_STORAGE_KEY, { ...setup, playerName });
    setActiveRound(nextRound);
    setCurrentView("practice");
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
                    onClick={() => updateSetup("gradeLevel", gradeLevel)}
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
        return activeRound ? (
          <section className="practice-preview">
            <div className="round-summary">
              <p className="panel-label">Round in progress</p>
              <h3>{activeRound.playerName}</h3>
              <p>
                Grade {activeRound.gradeLevel} ·{" "}
                {getDifficultyLabel(activeRound.difficulty)} ·{" "}
                {getCategoryLabel(activeRound.category)}
              </p>
            </div>
            <div className="question-grid" aria-label="20 math fact slots">
              {Array.from({ length: activeRound.totalQuestions }, (_, index) => (
                <div className="question-slot" key={index}>
                  {index + 1}
                </div>
              ))}
            </div>
          </section>
        ) : (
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
