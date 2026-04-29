import { useMemo, useState } from "react";
import "./App.css";

type AppView =
  | "player"
  | "setup"
  | "practice"
  | "summary"
  | "hockey"
  | "scores"
  | "settings";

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

function App() {
  const [currentView, setCurrentView] = useState<AppView>("player");

  const currentStep = useMemo(
    () => views.findIndex((view) => view.id === currentView) + 1,
    [currentView],
  );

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
            <button className="button button--secondary" type="button">
              Scores
            </button>
          </div>

          <div className="preview-grid" aria-label="Reusable interface elements">
            <section className="panel panel--sunny">
              <p className="panel-label">Round Setup</p>
              <div className="choice-grid">
                <button className="choice-card choice-card--active" type="button">
                  <span>Grade</span>
                  3
                </button>
                <button className="choice-card" type="button">
                  <span>Level</span>
                  Medium
                </button>
                <button className="choice-card" type="button">
                  <span>Facts</span>
                  20
                </button>
              </div>
            </section>

            <section className="panel">
              <label className="field">
                <span>Name</span>
                <input
                  className="text-input"
                  inputMode="text"
                  placeholder="Axel"
                  type="text"
                />
              </label>
              <button className="button button--primary" type="button">
                Start practice
              </button>
            </section>
          </div>
        </article>
      </section>
    </main>
  );
}

export default App;
