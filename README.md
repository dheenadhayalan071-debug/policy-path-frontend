# PolicyPath AI

A React + Vite UPSC Civil Services preparation app with an AI mentor, learning modules, quizzes, progress tracking, and a personalized exam plan.

## Run locally

```bash
npm ci
npm run dev
```

The dev server listens on `0.0.0.0:5000`. Create a production build with `npm run build` and run the study-plan unit tests with `npm test`.

## Personalized UPSC plan

From Home, aspirants can:

- Set confirmed Prelims, Mains, and interview dates. The countdown is based on the user's local calendar; no unconfirmed exam dates are prefilled.
- Select from Prelims GS, CSAT, Mains GS I–IV, Essay, qualifying language papers, core GS subjects, and the full UPSC optional-subject list.
- Set available study hours per day and preferred morning, afternoon, and evening windows; the page breaks the workload into chosen blocks.
- Take a subject-matched baseline diagnostic without signing in. Scores are used to order weak areas first and are saved in browser storage.
- See a subject-by-subject syllabus breakdown and practice that subject from the roadmap.
- Get a 7-day AI-generated plan based on selected subjects, study time, exam countdown, diagnostic results, and subsequent subject practice. Local priorities remain visible if the AI service is offline.

The exam plan and diagnostic are stored in this browser, scoped by guest/account ID; signing in on a different browser does not sync these plan settings. Diagnostic and quiz data sent to the configured AI service are used to create study recommendations. Existing account features (profile, saved topics, and exam history) use Supabase.

## Configuration

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for Supabase. Set `VITE_POLICY_PATH_API_URL` to override the default UPSC AI backend for chat, lesson notes, quizzes, and roadmap generation.
