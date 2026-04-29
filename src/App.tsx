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

const views: Array<{ id: AppView; label: string }> = [
  { id: "player", label: "Player" },
  { id: "setup", label: "Setup" },
  { id: "practice", label: "Practice" },
  { id: "summary", label: "Summary" },
  { id: "hockey", label: "Hockey" },
  { id: "scores", label: "Scores" },
  { id: "settings", label: "Settings" },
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
      <section className="hero-band" aria-labelledby="app-title">
        <div>
          <p className="eyebrow">Math facts + hockey rewards</p>
          <h1 id="app-title">Math-xel</h1>
          <p className="intro">
            A playful practice app for elementary math facts, built for iPad
            and ready for Cloudflare Pages.
          </p>
        </div>
        <div className="score-puck" aria-hidden="true">
          <span>20</span>
        </div>
      </section>

      <section className="workspace" aria-label="App scaffold preview">
        <nav className="step-list" aria-label="Planned app screens">
          {views.map((view) => (
            <button
              className={view.id === currentView ? "active" : ""}
              key={view.id}
              onClick={() => setCurrentView(view.id)}
              type="button"
            >
              {view.label}
            </button>
          ))}
        </nav>

        <article className="screen-card">
          <p className="step-count">Step {currentStep} of 7</p>
          <h2>{views[currentStep - 1].label}</h2>
          <p>{viewDescriptions[currentView]}</p>
          <div className="placeholder-panel">
            <span aria-hidden="true">🏒</span>
            <p>Slice 1 app shell is ready. Feature screens arrive next.</p>
          </div>
        </article>
      </section>
    </main>
  );
}

export default App;

