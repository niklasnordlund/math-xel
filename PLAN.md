# mAth-xel App Plan

## Current Understanding

Build mAth-xel, a Cloudflare-friendly web app for elementary students to practice math facts. The name is a play on the creator's name, Axel, and the word math. Students enter a name, choose a grade level, difficulty, and math category, then answer 20 questions. Correct answers become puck shots in a skill-based hockey reward game. High scores are stored locally and shown by category and difficulty.

The app should be playful, classroom-game oriented, touch-friendly on iPad, blue/yellow dominant, installable as a PWA, and usable offline after first load.

## Assumptions

1. The five grade levels will be Grades 1-5 unless we decide otherwise.
2. High scores are ranked by correct answers first, then fastest elapsed math-practice time.
3. There are no time limits, but elapsed time is measured for scoring.
4. NHL team selection will use team names and color themes only. Official NHL logos, marks, and uniforms should be avoided unless licensed/provided.
5. Sound effects will be simple app-generated sounds using browser audio, with a mute setting.
6. Long division will include a guided step-by-step input flow instead of only a final answer.

## Recommended Stack

Use a static React app with TypeScript and Vite.

Why:

1. Cloudflare Pages can publish it as static assets.
2. Vite keeps the setup small and fast.
3. React is a good fit for the stateful quiz flow and hockey interaction.
4. TypeScript helps keep math generation, scoring, and storage contracts reliable.
5. A service worker/PWA setup can support installability and offline use.

Suggested libraries:

1. `vite`
2. `react`
3. `typescript`
4. `@vite-pwa/vite-plugin` or equivalent PWA plugin
5. A small test setup such as `vitest` for math generation and scoring logic

## Core App Flow

1. Student opens the app.
2. Student enters or selects their name.
3. Student chooses:
   - Grade level
   - Difficulty
   - Math category
   - Hockey team theme
4. Student answers 20 math facts.
5. The app gives immediate feedback after each answer.
6. After 20 facts, the app saves the round score.
7. Student gets one puck shot for every correct answer.
8. Student can view high scores or start another round.

## Math Categories

### Addition

Generate two whole numbers. Result should stay appropriate for the selected grade and difficulty, up to 0-1000.

### Subtraction

Generate two whole numbers where the first number is greater than or equal to the second. No negative answers. Range up to 0-1000.

### Multiplication

Generate multiplication facts using factors from 1-12.

### Division

Generate division facts from multiplication pairs so answers are always whole numbers. Divisors and quotients use 1-12.

### Long Division

Generate dividend/divisor problems with whole-number answers. The student works through guided steps such as:

1. Estimate quotient.
2. Multiply.
3. Subtract.
4. Bring down next digit when needed.
5. Enter final quotient, and remainder if applicable.

For the first implementation, keep long division to problems that fit cleanly in the guided UI. Expand complexity after the base flow is stable.

## Grade and Difficulty Model

Define a central configuration file for grade/difficulty ranges so it is easy to tune later.

Initial proposal:

1. Grade 1: addition/subtraction within 20, early multiplication optional or hidden.
2. Grade 2: addition/subtraction within 100, multiplication/division basics.
3. Grade 3: addition/subtraction within 500, multiplication/division 1-12.
4. Grade 4: addition/subtraction within 1000, division and early long division.
5. Grade 5: full 0-1000 add/subtract, 1-12 multiply/divide, richer long division.

Difficulty changes the range and complexity inside each grade.

## Local Storage

All persistent data stays in browser local storage.

Suggested keys:

1. `mathXel.players`
2. `mathXel.settings`
3. `mathXel.highScores`
4. `mathXel.lastSetup`
5. `mathXel.lastSelectedTeam`

Suggested high score record:

```ts
type HighScore = {
  id: string;
  playerName: string;
  gradeLevel: number;
  difficulty: "easy" | "medium" | "hard";
  category: "addition" | "subtraction" | "multiplication" | "division" | "long-division";
  correctCount: number;
  totalQuestions: 20;
  elapsedMs: number;
  createdAt: string;
};
```

Keep the top 10 per category, difficulty, and grade level.

## Screens

1. Start / player selection
2. Practice setup
3. Math practice
4. Round summary
5. Hockey reward game
6. High scores
7. Settings

## Design Direction

Use a bright, playful classroom-game style.

Primary visual language:

1. Blue and yellow as dominant colors.
2. Clean large touch targets for iPad.
3. Friendly rounded panels, but avoid excessive nesting.
4. Light animations for progress, correct answers, streaks, and hockey shots.
5. Hockey rink visuals on the reward screen.
6. Team color accents after the student picks an NHL team theme.

Accessibility baseline:

1. Strong contrast for text and buttons.
2. Keyboard-accessible form controls.
3. Large answer inputs.
4. Motion kept lightweight.
5. Sound can be muted.

## Iterative Work Slices

### Slice 1: Project Scaffold

Goal: Create the deployable app foundation.

Tasks:

1. Set up Vite, React, and TypeScript.
2. Add basic app shell and routing/state structure.
3. Add build scripts.
4. Add initial Cloudflare Pages notes.

Acceptance:

1. App runs locally.
2. Static production build succeeds.
3. Empty app shell renders on desktop and iPad-sized viewport.

### Slice 2: Theme and Layout System

Goal: Establish the playful blue/yellow UI foundation.

Tasks:

1. Define colors, typography, spacing, buttons, inputs, and panels.
2. Build reusable layout components.
3. Add responsive behavior for iPad portrait and landscape.

Acceptance:

1. Main screens have consistent styling.
2. Touch targets are comfortable.
3. No text overlap at common iPad sizes.

### Slice 3: Player, Grade, Difficulty, and Category Setup

Goal: Let students configure a round.

Tasks:

1. Add player name entry and saved player list.
2. Add grade selector.
3. Add difficulty selector.
4. Add category selector.
5. Save last-used setup locally.

Acceptance:

1. Student cannot start without a name.
2. Student can start a configured 20-question round.
3. Returning users can pick an existing local name.

### Slice 4: Math Fact Generator

Goal: Create reliable question generation.

Tasks:

1. Implement typed question models.
2. Implement generators for addition, subtraction, multiplication, division, and long division.
3. Add grade/difficulty configuration.
4. Add unit tests for ranges, whole-number division, and non-negative subtraction.

Acceptance:

1. Each category generates valid questions.
2. A round contains 20 questions.
3. Tests cover the major generation rules.

### Slice 5: Standard Math Practice Flow

Goal: Build the quiz experience for addition, subtraction, multiplication, and division.

Tasks:

1. Show one question at a time.
2. Accept typed numeric answers.
3. Give immediate feedback.
4. Show correct answer after incorrect answers.
5. Track correct count and elapsed time.
6. Show progress through 20 questions.

Acceptance:

1. Student can complete a full 20-question round.
2. Correct count is accurate.
3. Elapsed time is recorded without imposing a limit.

### Slice 6: Long Division Practice Flow

Goal: Add guided long division.

Tasks:

1. Design a step-by-step long division UI.
2. Validate each step.
3. Give immediate feedback per step.
4. Count the problem correct only when the full guided solution is correct.

Acceptance:

1. Student can complete long division rounds.
2. Step validation is understandable.
3. Long division results integrate with the same round summary and score system.

### Slice 7: High Scores

Goal: Persist and display local high scores.

Tasks:

1. Save completed round scores to local storage.
2. Rank by correct answers, then elapsed time.
3. Show top 10 by grade, difficulty, and category.
4. Add high score reset in settings.

Acceptance:

1. Scores persist after refresh.
2. Top 10 lists are separated correctly.
3. Reset removes local high scores after confirmation.

### Slice 8: Hockey Reward Game MVP

Goal: Let students shoot pucks after completing a round.

Tasks:

1. Build a touch-friendly rink and open goal scene.
2. Give one puck per correct answer.
3. Implement drag-to-shoot interaction.
4. Animate puck movement.
5. Detect whether the puck enters the goal.
6. Show shots remaining.

Acceptance:

1. Student gets exactly one shot per correct answer.
2. Drag interaction works with mouse and touch.
3. Goals are detected, but do not affect high score.

### Slice 9: Hockey Team Themes

Goal: Add NHL team selection without relying on official logo assets.

Tasks:

1. Add a team selector.
2. Store selected team locally.
3. Apply team colors to the hockey reward screen.
4. Keep blue/yellow as the overall app identity.

Acceptance:

1. Student can choose a team before shooting.
2. Selected team persists locally.
3. No official logos are included unless supplied later.

### Slice 10: Sound, Animation, and Polish

Goal: Make the app feel playful and responsive.

Tasks:

1. Add correct/incorrect feedback animations.
2. Add progress/streak effects.
3. Add puck shooting and goal sounds.
4. Add a mute setting.
5. Refine transitions between practice, summary, and hockey.

Acceptance:

1. Animations are lightweight and do not block input.
2. Sound can be muted.
3. App still feels smooth on iPad.

### Slice 11: PWA and Offline Support

Goal: Make the app installable and offline-capable.

Tasks:

1. Add web app manifest.
2. Add app icons.
3. Add service worker caching.
4. Verify offline reload after first visit.

Acceptance:

1. App can be installed on iPad.
2. App loads offline after first successful load.
3. Local storage data remains available offline.

### Slice 12: QA and Cloudflare Deployment Readiness

Goal: Prepare the app for publishing.

Tasks:

1. Test desktop, iPad portrait, and iPad landscape layouts.
2. Run unit tests.
3. Run production build.
4. Document Cloudflare Pages build command and output directory.
5. Verify local storage behavior after refresh.

Acceptance:

1. Production build passes.
2. Core flows work on iPad-sized viewports.
3. Deployment instructions are documented.

## Suggested First Build Milestone

The first useful milestone should include:

1. Static React app scaffold.
2. Player name entry.
3. Grade, difficulty, and category selection.
4. Addition/subtraction/multiplication/division generators.
5. Full 20-question practice flow.
6. Local high score saving.

This gives us a working math practice app before adding the more complex long division and hockey interactions.

## Known Follow-Up Decisions

These do not block the first implementation:

1. Exact grade/difficulty ranges can be tuned after trying the first generator.
2. Long division step complexity can start simple and become more advanced.
3. Hockey shot physics can start with simple drag velocity and improve later.
4. Official team logos should only be added if licensed/provided assets are available.
