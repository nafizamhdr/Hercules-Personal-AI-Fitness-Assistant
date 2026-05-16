# Hercules — Personal AI Fitness Assistant

Hercules is a serverless, browser-based AI fitness assistant powered by Google Gemini Flash API. It generates personalized workout programs, tracks training sessions, provides AI-driven progress analysis, and offers nutrition guidance — all without a backend server or database. Every piece of user data lives in the browser's localStorage.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [Project Structure](#project-structure)
- [How It Works](#how-it-works)
- [Safety Rules](#safety-rules)
- [License](#license)

---

## Features

- **AI-Powered Onboarding** — Conversational onboarding chat that builds a complete fitness profile (goals, experience level, equipment, injuries, schedule).
- **Workout Generator** — Gemini generates personalized workout programs based on the user's profile, equipment, and training history.
- **Session Logging** — Log exercises, sets, reps, and load for every workout session with a built-in rest timer.
- **Dashboard** — Overview of training metrics, recent sessions, strength progression chart, and AI-generated insights.
- **Progress Analysis** — AI-powered summary of training trends with actionable recommendations.
- **Form and Technique Coach** — Chat-based Q&A for exercise form guidance, technique corrections, and training advice.
- **Nutrition Estimator** — TDEE calculation using Harris-Benedict formula with AI-assisted food logging and macro estimation.
- **Data Export/Import** — Full data portability via JSON export and import through the settings page.
- **Offline-Aware** — Detects network status and gracefully handles offline scenarios.

---

## Tech Stack

| Layer         | Technology                                  |
|---------------|---------------------------------------------|
| Framework     | React 18 + Vite                             |
| Language      | TypeScript                                  |
| Styling       | Tailwind CSS v4 (CSS-first configuration)   |
| Routing       | React Router v7                             |
| State         | Zustand                                     |
| AI            | Google Gemini Flash API (gemini-2.5-flash-lite) |
| Persistence   | Browser localStorage                        |
| Typography    | DM Sans + DM Mono (Google Fonts)            |
| UI Language   | Bahasa Indonesia                            |

---

## Architecture

Hercules follows a strict **no-backend** architecture:

- **No server** — The app is a static single-page application.
- **No database** — All user data (profile, sessions, chat history) is stored in `localStorage` under the key `hercules_user`.
- **No authentication** — Users bring their own Gemini API key, stored locally in `localStorage` under `hercules_api_key`.
- **Single external dependency** — All AI functionality is powered by direct browser-to-API calls to Google Gemini Flash.

---

## Getting Started

### Prerequisites

- Node.js 18 or later
- A Google Gemini API key (free tier available at [Google AI Studio](https://aistudio.google.com/apikey))

### Installation

```bash
# Clone the repository
git clone https://github.com/nafizamhdr/Hercules-Personal-AI-Fitness-Assistant.git
cd Hercules-Personal-AI-Fitness-Assistant

# Install dependencies
npm install

# Start the development server
npm run dev
```

The app will be available at `http://localhost:5174`.

### First Run

1. Open the app in your browser.
2. Enter your Gemini API key on the settings screen.
3. Complete the onboarding chat to build your fitness profile.
4. Start generating workouts and tracking your sessions.

---

## Project Structure

```
hercules/
├── index.html
├── vite.config.ts
├── tsconfig.json
├── package.json
├── src/
│   ├── main.tsx                           — App entry point
│   ├── App.tsx                            — Router setup + route guards
│   ├── index.css                          — CSS variables + Tailwind base
│   │
│   ├── lib/                               — Pure utilities (no React)
│   │   ├── storage.ts                     — localStorage get/set/validate
│   │   ├── gemini.ts                      — Gemini API wrapper
│   │   ├── tdee.ts                        — Harris-Benedict TDEE calculator
│   │   ├── errors.ts                      — Error types + handler
│   │   ├── prompts.ts                     — System prompt templates
│   │   └── metrics.ts                     — Metric calculations
│   │
│   ├── store/
│   │   └── useAppStore.ts                 — Zustand store (profile, sessions, UI)
│   │
│   ├── hooks/
│   │   ├── useGemini.ts                   — React hook for Gemini calls
│   │   ├── useStorage.ts                  — React hook for localStorage
│   │   ├── useRestTimer.ts                — Countdown timer for workouts
│   │   └── useOnlineStatus.ts             — Network status detection
│   │
│   ├── components/
│   │   ├── ui/                            — Reusable UI primitives
│   │   │   ├── Button.tsx
│   │   │   ├── Tag.tsx
│   │   │   ├── Toast.tsx
│   │   │   ├── Modal.tsx
│   │   │   ├── Spinner.tsx
│   │   │   └── SwapApiKeyButton.tsx
│   │   ├── layout/
│   │   │   ├── AppShell.tsx               — Sidebar + main content area
│   │   │   └── Sidebar.tsx
│   │   └── ErrorBoundary.tsx
│   │
│   ├── features/                          — Feature modules
│   │   ├── onboarding/                    — Profile setup chat flow
│   │   ├── workout/                       — Workout generation + logging
│   │   ├── dashboard/                     — Metrics + AI insights
│   │   ├── progress/                      — Training trend analysis
│   │   ├── coach/                         — Form and technique Q&A
│   │   ├── nutrition/                     — TDEE + food estimation
│   │   └── settings/                      — API key + data management
│   │
│   └── types/
│       └── index.ts                       — Shared TypeScript types
```

---

## How It Works

### Route Flow

```
/                  — Redirects to /onboarding (no profile) or /dashboard
/onboarding        — Conversational profile builder
/dashboard         — Main home screen after onboarding
/workout           — Generate + log workout sessions
/progress          — AI-powered training analysis
/coach             — Form and technique chat
/nutrition         — TDEE calculator + food estimator
/settings          — API key management, data export/import
```

### Route Guards

- Missing API key redirects to `/settings`
- Missing profile redirects to `/onboarding`
- All other routes are accessible after setup

### Data Flow

1. User completes onboarding via conversational AI chat.
2. Profile is saved to localStorage and loaded into Zustand store.
3. Workout generation sends profile + recent sessions to Gemini for personalized programs.
4. Completed sessions are logged and stored (max 30, FIFO trimmed).
5. Dashboard and progress pages aggregate session data for metrics and AI analysis.

---

## Safety Rules

Hercules enforces the following safety rules in every AI interaction. These are hardcoded and cannot be overridden by user input:

1. Never recommend a caloric deficit greater than 500 kcal/day.
2. If a user mentions pain or injury, always advise medical consultation. Do not recommend any program until the condition improves.
3. Never increase training volume more than 20% from the previous session in one week.
4. For beginners, avoid programs exceeding 4 days/week.
5. Always include the disclaimer: "Hercules adalah AI assistant, bukan pengganti konsultasi medis."
6. If overtraining signs are detected (extreme fatigue, persistent pain), recommend a deload week.

---

## Available Scripts

| Command           | Description                        |
|-------------------|------------------------------------|
| `npm run dev`     | Start the Vite development server  |
| `npm run build`   | Type-check and build for production|
| `npm run preview` | Preview the production build       |
| `npm run typecheck` | Run TypeScript type checking     |

---

## License

This project is for personal and educational use.
