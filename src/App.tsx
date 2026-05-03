import {
  type CSSProperties,
  type FormEvent,
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import "./App.css";
import {
  categories,
  difficulties,
  getCategoryLabel,
  getDifficultyLabel,
  gradeLevels,
  ROUND_QUESTION_COUNT,
} from "./domain/mathConfig";
import {
  defaultHockeyTeamId,
  getHockeyTeamTheme,
  hockeyTeams,
} from "./domain/hockeyTeams";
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
const TEAM_STORAGE_KEY = "mathXel.lastSelectedTeam";
const SETTINGS_STORAGE_KEY = "mathXel.settings";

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

type RinkPoint = {
  x: number;
  y: number;
};

type HockeyState = {
  roundId: string;
  shotsEarned: number;
  shotsRemaining: number;
  shotsTaken: number;
  goals: number;
  puck: RinkPoint;
  puckStatus: "ready" | "dragging" | "moving" | "scored";
  shotHistory: Array<{
    shotNumber: number;
    wasGoal: boolean;
  }>;
  message: string;
};

type AppSettings = {
  muted: boolean;
};

type SoundEffect = "correct" | "incorrect" | "shot" | "goal";

const PUCK_START: RinkPoint = { x: 50, y: 84 };
const GOAL_BOX = {
  left: 36,
  right: 64,
  top: 5,
  bottom: 17,
};
const MIN_SHOT_DISTANCE = 4;
const SHOT_POWER = 2.45;
const SHOT_ANIMATION_MS = 720;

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

const defaultSettings: AppSettings = {
  muted: false,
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

function loadStoredTeamId() {
  const storedTeamId = loadJson<string>(TEAM_STORAGE_KEY, defaultHockeyTeamId);
  return getHockeyTeamTheme(storedTeamId).id;
}

function getCurrentStreak(answerRecords: AnswerRecord[]) {
  let streak = 0;

  for (let index = answerRecords.length - 1; index >= 0; index -= 1) {
    if (!answerRecords[index].isCorrect) {
      break;
    }

    streak += 1;
  }

  return streak;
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

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getDistance(first: RinkPoint, second: RinkPoint) {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function easeOutCubic(value: number) {
  return 1 - Math.pow(1 - value, 3);
}

function createHockeyState(roundId: string, shotsEarned: number): HockeyState {
  return {
    roundId,
    shotsEarned,
    shotsRemaining: shotsEarned,
    shotsTaken: 0,
    goals: 0,
    puck: PUCK_START,
    puckStatus: "ready",
    shotHistory: [],
    message:
      shotsEarned > 0
        ? "Ready for your first shot."
        : "No puck shots earned this round.",
  };
}

function pointIsInGoal(point: RinkPoint) {
  return (
    point.x >= GOAL_BOX.left &&
    point.x <= GOAL_BOX.right &&
    point.y >= GOAL_BOX.top &&
    point.y <= GOAL_BOX.bottom
  );
}

function pathHitsGoal(from: RinkPoint, to: RinkPoint) {
  for (let step = 0; step <= 60; step += 1) {
    const progress = step / 60;
    const point = {
      x: from.x + (to.x - from.x) * progress,
      y: from.y + (to.y - from.y) * progress,
    };

    if (pointIsInGoal(point)) {
      return true;
    }
  }

  return false;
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
  const rinkRef = useRef<HTMLDivElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const dragStartRef = useRef<RinkPoint | null>(null);
  const dragPointerIdRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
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
  const [settings, setSettings] = useState<AppSettings>(() =>
    ({
      ...defaultSettings,
      ...loadJson<Partial<AppSettings>>(SETTINGS_STORAGE_KEY, defaultSettings),
    }),
  );
  const [selectedTeamId, setSelectedTeamId] = useState(loadStoredTeamId);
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
  const [hockeyState, setHockeyState] = useState<HockeyState | null>(null);
  const [dragAim, setDragAim] = useState<{
    from: RinkPoint;
    to: RinkPoint;
  } | null>(null);
  const [lastGoalShotNumber, setLastGoalShotNumber] = useState<number | null>(
    null,
  );

  const currentStep = useMemo(
    () => views.findIndex((view) => view.id === currentView) + 1,
    [currentView],
  );

  const trimmedName = setup.playerName.trim();
  const canStartRound = trimmedName.length > 0;
  const correctCount = answerRecords.filter((record) => record.isCorrect).length;
  const answeredCount = answerRecords.length;
  const currentStreak = getCurrentStreak(answerRecords);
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
  const selectedTeam = getHockeyTeamTheme(selectedTeamId);
  const hockeyThemeStyle = {
    "--team-primary": selectedTeam.primary,
    "--team-secondary": selectedTeam.secondary,
    "--team-accent": selectedTeam.accent,
  } as CSSProperties;

  useEffect(() => {
    saveJson(SETUP_STORAGE_KEY, setup);
  }, [setup]);

  useEffect(() => {
    saveJson(SETTINGS_STORAGE_KEY, settings);
  }, [settings]);

  useEffect(() => {
    saveJson(TEAM_STORAGE_KEY, selectedTeamId);
  }, [selectedTeamId]);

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
    if (currentView !== "hockey" || !activeRound || !roundFinishedAt) {
      return;
    }

    setHockeyState((current) =>
      current?.roundId === activeRound.id
        ? current
        : createHockeyState(activeRound.id, correctCount),
    );
  }, [activeRound, correctCount, currentView, roundFinishedAt]);

  useEffect(() => {
    return () => {
      if (animationRef.current !== null) {
        window.cancelAnimationFrame(animationRef.current);
      }
      audioContextRef.current?.close();
    };
  }, []);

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

  const playTone = (
    frequency: number,
    startOffset: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ) => {
    if (settings.muted || typeof AudioContext === "undefined") {
      return;
    }

    const audioContext =
      audioContextRef.current ?? new AudioContext({ latencyHint: "interactive" });
    audioContextRef.current = audioContext;

    if (audioContext.state === "suspended") {
      void audioContext.resume();
    }

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const startTime = audioContext.currentTime + startOffset;
    const endTime = startTime + duration;

    oscillator.frequency.setValueAtTime(frequency, startTime);
    oscillator.type = type;
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, endTime);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(startTime);
    oscillator.stop(endTime + 0.02);
  };

  const playSound = (soundEffect: SoundEffect) => {
    if (settings.muted) {
      return;
    }

    if (soundEffect === "correct") {
      playTone(523.25, 0, 0.08, "sine", 0.08);
      playTone(659.25, 0.07, 0.08, "sine", 0.07);
      playTone(783.99, 0.14, 0.1, "triangle", 0.07);
      return;
    }

    if (soundEffect === "incorrect") {
      playTone(220, 0, 0.11, "triangle", 0.07);
      playTone(164.81, 0.1, 0.14, "sawtooth", 0.045);
      return;
    }

    if (soundEffect === "shot") {
      playTone(110, 0, 0.09, "square", 0.045);
      playTone(82.41, 0.05, 0.12, "triangle", 0.035);
      return;
    }

    playTone(392, 0, 0.09, "triangle", 0.07);
    playTone(523.25, 0.07, 0.1, "sine", 0.07);
    playTone(783.99, 0.15, 0.16, "triangle", 0.08);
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
    setHockeyState(null);
    setDragAim(null);
    setLastGoalShotNumber(null);
    if (animationRef.current !== null) {
      window.cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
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
    playSound(isCorrect ? "correct" : "incorrect");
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
    playSound(isCorrect ? "correct" : "incorrect");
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

  const goToHockey = () => {
    if (!activeRound || !roundFinishedAt) {
      setCurrentView("hockey");
      return;
    }

    setHockeyState((current) =>
      current?.roundId === activeRound.id
        ? current
        : createHockeyState(activeRound.id, correctCount),
    );
    setCurrentView("hockey");
  };

  const getRinkPoint = (event: PointerEvent<HTMLElement>): RinkPoint | null => {
    const rink = rinkRef.current;

    if (!rink) {
      return null;
    }

    const rect = rink.getBoundingClientRect();

    return {
      x: clamp(((event.clientX - rect.left) / rect.width) * 100, 6, 94),
      y: clamp(((event.clientY - rect.top) / rect.height) * 100, 6, 92),
    };
  };

  const finishShotAnimation = (
    shotNumber: number,
    wasGoal: boolean,
    remainingAfterShot: number,
  ) => {
    if (wasGoal) {
      setLastGoalShotNumber(shotNumber);
      playSound("goal");
    }

    setHockeyState((current) => {
      if (!current) {
        return current;
      }

      const nextGoals = current.goals + (wasGoal ? 1 : 0);
      const message = wasGoal
        ? remainingAfterShot > 0
          ? `Goal! ${remainingAfterShot} ${
              remainingAfterShot === 1 ? "shot" : "shots"
            } left.`
          : "Goal! That was your last shot."
        : remainingAfterShot > 0
          ? `Missed wide. ${remainingAfterShot} ${
              remainingAfterShot === 1 ? "shot" : "shots"
            } left.`
          : "No shots left this round.";

      return {
        ...current,
        goals: nextGoals,
        puck: PUCK_START,
        puckStatus: "ready",
        shotHistory: [
          ...current.shotHistory,
          {
            shotNumber,
            wasGoal,
          },
        ],
        message,
      };
    });
  };

  const animateShot = (
    from: RinkPoint,
    to: RinkPoint,
    wasGoal: boolean,
    remainingAfterShot: number,
    shotNumber: number,
  ) => {
    const startedAt = performance.now();

    const tick = (timestamp: number) => {
      const progress = clamp(
        (timestamp - startedAt) / SHOT_ANIMATION_MS,
        0,
        1,
      );
      const easedProgress = easeOutCubic(progress);
      const puck = {
        x: from.x + (to.x - from.x) * easedProgress,
        y: from.y + (to.y - from.y) * easedProgress,
      };

      setHockeyState((current) =>
        current
          ? {
              ...current,
              puck,
            }
          : current,
      );

      if (progress < 1) {
        animationRef.current = window.requestAnimationFrame(tick);
        return;
      }

      animationRef.current = null;
      finishShotAnimation(shotNumber, wasGoal, remainingAfterShot);
    };

    animationRef.current = window.requestAnimationFrame(tick);
  };

  const cancelDrag = () => {
    dragStartRef.current = null;
    dragPointerIdRef.current = null;
    setDragAim(null);
    setHockeyState((current) =>
      current
        ? {
            ...current,
            puck: PUCK_START,
            puckStatus: "ready",
          }
        : current,
    );
  };

  const handlePuckPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (
      !hockeyState ||
      hockeyState.shotsRemaining <= 0 ||
      hockeyState.puckStatus !== "ready"
    ) {
      return;
    }

    const point = getRinkPoint(event);

    if (!point) {
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    dragPointerIdRef.current = event.pointerId;
    dragStartRef.current = hockeyState.puck;
    setDragAim({ from: hockeyState.puck, to: point });
    setHockeyState((current) =>
      current
        ? {
            ...current,
            puck: point,
            puckStatus: "dragging",
            message: "Line up the shot.",
          }
        : current,
    );
  };

  const handlePuckPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (
      !hockeyState ||
      hockeyState.puckStatus !== "dragging" ||
      dragPointerIdRef.current !== event.pointerId ||
      !dragStartRef.current
    ) {
      return;
    }

    const point = getRinkPoint(event);

    if (!point) {
      return;
    }

    setDragAim({ from: dragStartRef.current, to: point });
    setHockeyState((current) =>
      current
        ? {
            ...current,
            puck: point,
          }
        : current,
    );
  };

  const handlePuckPointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    if (
      !hockeyState ||
      hockeyState.puckStatus !== "dragging" ||
      dragPointerIdRef.current !== event.pointerId ||
      !dragStartRef.current
    ) {
      return;
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const shotStart = dragStartRef.current;
    const releasePoint = getRinkPoint(event) ?? hockeyState.puck;
    const shotDistance = getDistance(shotStart, releasePoint);

    dragStartRef.current = null;
    dragPointerIdRef.current = null;
    setDragAim(null);

    if (shotDistance < MIN_SHOT_DISTANCE) {
      setHockeyState((current) =>
        current
          ? {
              ...current,
              puck: PUCK_START,
              puckStatus: "ready",
              message: "Ready for a stronger shot.",
            }
          : current,
      );
      return;
    }

    const target = {
      x: clamp(shotStart.x + (releasePoint.x - shotStart.x) * SHOT_POWER, 4, 96),
      y: clamp(shotStart.y + (releasePoint.y - shotStart.y) * SHOT_POWER, 4, 92),
    };
    const wasGoal = pathHitsGoal(releasePoint, target);
    const remainingAfterShot = Math.max(0, hockeyState.shotsRemaining - 1);
    const shotNumber = hockeyState.shotsTaken + 1;

    setLastGoalShotNumber(null);
    playSound("shot");
    setHockeyState((current) =>
      current
        ? {
            ...current,
            shotsRemaining: remainingAfterShot,
            shotsTaken: shotNumber,
            puckStatus: "moving",
            message: "Shot away.",
          }
        : current,
    );
    animateShot(releasePoint, target, wasGoal, remainingAfterShot, shotNumber);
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

            <section className="panel">
              <p className="panel-label">Hockey team theme</p>
              <div className="team-grid">
                {hockeyTeams.map((team) => (
                  <button
                    className={`team-card ${
                      selectedTeamId === team.id ? "team-card--active" : ""
                    }`}
                    key={team.id}
                    onClick={() => setSelectedTeamId(team.id)}
                    type="button"
                  >
                    <span className="team-card__swatches" aria-hidden="true">
                      <span style={{ background: team.primary }} />
                      <span style={{ background: team.secondary }} />
                      <span style={{ background: team.accent }} />
                    </span>
                    <span className="team-card__name">
                      <strong>{team.city}</strong>
                      {team.name}
                    </span>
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
                  {getCategoryLabel(setup.category)} · {selectedTeam.city}{" "}
                  {selectedTeam.name} · 20 facts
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
                {currentStreak > 1 ? (
                  <p className="streak-pill">Streak {currentStreak}</p>
                ) : null}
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
                  const freshClass =
                    record && index === answerRecords.length - 1
                      ? "question-slot--fresh"
                      : "";

                  return (
                    <div
                      className={`question-slot ${statusClass} ${freshClass}`}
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
                    } feedback-box--pop`}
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
              {currentStreak > 1 ? (
                <p className="streak-pill">Streak {currentStreak}</p>
              ) : null}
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
                const freshClass =
                  record && index === answerRecords.length - 1
                    ? "question-slot--fresh"
                    : "";

                return (
                  <div
                    className={`question-slot ${statusClass} ${freshClass}`}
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
                  } feedback-box--pop`}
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
          <section className="summary-grid summary-grid--enter">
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
              <p>One shot for every correct answer.</p>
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
                disabled={correctCount === 0}
                onClick={goToHockey}
                type="button"
              >
                Shoot pucks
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
      case "hockey":
        if (!activeRound || !roundFinishedAt) {
          return (
            <section className="panel panel--sunny">
              <p className="panel-label">No completed round</p>
              <p className="empty-state">
                Finish a practice round to earn puck shots.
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

        if (!hockeyState || hockeyState.roundId !== activeRound.id) {
          return (
            <section className="panel panel--sunny">
              <p className="panel-label">Preparing rink</p>
              <p className="empty-state">Loading your puck shots.</p>
            </section>
          );
        }

        return (
          <section className="hockey-screen" style={hockeyThemeStyle}>
            <div className="hockey-theme-bar">
              <div className="hockey-theme-bar__badge" aria-hidden="true">
                <span style={{ background: selectedTeam.primary }} />
                <span style={{ background: selectedTeam.secondary }} />
                <span style={{ background: selectedTeam.accent }} />
              </div>
              <div>
                <p className="panel-label">Team theme</p>
                <h3>
                  {selectedTeam.city} {selectedTeam.name}
                </h3>
              </div>
              <label className="field hockey-team-field">
                <span>Change team</span>
                <select
                  className="team-select"
                  onChange={(event) => setSelectedTeamId(event.target.value)}
                  value={selectedTeamId}
                >
                  {hockeyTeams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.city} {team.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="hockey-scoreboard" aria-label="Hockey reward score">
              <div>
                <p className="panel-label">Shots remaining</p>
                <strong>{hockeyState.shotsRemaining}</strong>
              </div>
              <div>
                <p className="panel-label">Goals</p>
                <strong>{hockeyState.goals}</strong>
              </div>
              <div>
                <p className="panel-label">Shots earned</p>
                <strong>{hockeyState.shotsEarned}</strong>
              </div>
            </div>

            <div
              className={`hockey-rink ${
                hockeyState.puckStatus === "moving" ? "hockey-rink--shot" : ""
              }`}
              ref={rinkRef}
            >
              <div className="hockey-rink__zone hockey-rink__zone--top" />
              <div className="hockey-rink__line hockey-rink__line--blue hockey-rink__line--one" />
              <div className="hockey-rink__line hockey-rink__line--center" />
              <div className="hockey-rink__line hockey-rink__line--blue hockey-rink__line--two" />
              <div className="hockey-crease" />
              <div
                className={`hockey-goal ${
                  lastGoalShotNumber === hockeyState.shotsTaken
                    ? "hockey-goal--flash"
                    : ""
                }`}
                aria-hidden="true"
              />
              {dragAim ? (
                <svg
                  aria-hidden="true"
                  className="shot-aim"
                  viewBox="0 0 100 100"
                >
                  <line
                    x1={dragAim.from.x}
                    y1={dragAim.from.y}
                    x2={dragAim.to.x}
                    y2={dragAim.to.y}
                  />
                </svg>
              ) : null}
              <button
                aria-label="Hockey puck"
                className={`hockey-puck hockey-puck--${hockeyState.puckStatus}`}
                disabled={
                  hockeyState.shotsRemaining === 0 ||
                  hockeyState.puckStatus === "moving"
                }
                onPointerCancel={cancelDrag}
                onPointerDown={handlePuckPointerDown}
                onPointerMove={handlePuckPointerMove}
                onPointerUp={handlePuckPointerUp}
                style={{
                  left: `${hockeyState.puck.x}%`,
                  top: `${hockeyState.puck.y}%`,
                }}
                type="button"
              />
            </div>

            <div className="hockey-footer">
              <p className="hockey-status" role="status">
                {hockeyState.message}
              </p>
              <div className="shot-history" aria-label="Shot results">
                {Array.from({ length: hockeyState.shotsEarned }, (_, index) => {
                  const shot = hockeyState.shotHistory[index];
                  const statusClass = shot
                    ? shot.wasGoal
                      ? "shot-dot--goal"
                      : "shot-dot--miss"
                    : index === hockeyState.shotsTaken &&
                        hockeyState.shotsRemaining > 0
                      ? "shot-dot--current"
                      : "";
                  const freshClass =
                    shot && index === hockeyState.shotHistory.length - 1
                      ? "shot-dot--fresh"
                      : "";

                  return (
                    <span
                      aria-label={
                        shot
                          ? shot.wasGoal
                            ? `Shot ${index + 1}: goal`
                            : `Shot ${index + 1}: miss`
                          : `Shot ${index + 1}: not taken`
                      }
                      className={`shot-dot ${statusClass} ${freshClass}`}
                      key={index}
                      role="img"
                    />
                  );
                })}
              </div>
            </div>

            {hockeyState.shotsRemaining === 0 &&
            hockeyState.puckStatus !== "moving" ? (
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
                  onClick={() => setCurrentView("scores")}
                  type="button"
                >
                  View scores
                </button>
              </div>
            ) : null}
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
            <section className="panel">
              <p className="panel-label">Sound</p>
              <label className="settings-toggle">
                <input
                  checked={!settings.muted}
                  onChange={(event) =>
                    setSettings((current) => ({
                      ...current,
                      muted: !event.target.checked,
                    }))
                  }
                  type="checkbox"
                />
                <span aria-hidden="true" />
                <strong>{settings.muted ? "Muted" : "Sound on"}</strong>
              </label>
            </section>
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
