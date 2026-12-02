# HR AI Lab: HR Analytics & AI for a Defence PSU

**Live demo (runs in the browser, no install):** see the GitHub Pages link in this repo's About box, served from `docs/index.html`.

An interactive teaching app for HR professionals. A Python backend generates a realistic, **fully fictional**
workforce for "Vayu Aerospace Ltd" (an aerospace PSU of about 5,000 people), runs real analytics and explainable AI
models on it, and serves a React dashboard.

No real employee or company data is used anywhere, so it is safe to run in any classroom.

---

## Run it (no internet needed once installed)

You need **Python 3.10+**. Node.js is *not* needed: the dashboard is already built (`frontend/dist`).

```bash
# Mac / Linux
./run.sh

# Windows
run.bat
```

…or manually:

```bash
pip install -r backend/requirements.txt
python backend/main.py
```

Open **http://localhost:8000**. API explorer: **http://localhost:8000/docs**

**Teams on their own laptops:** connect everyone to the same Wi-Fi/LAN and have them open
`http://<trainer-laptop-IP>:8000`. All teams then submit to the same Workforce Planner leaderboard.

---

## What's in each tab

| Tab | What participants do | Key lesson |
|---|---|---|
| **Overview** | KPIs, 7 "AI insights" computed live, each with *How do we know?* | Insights must be traceable. Raw numbers can mislead (the mentoring paradox). |
| **Workforce** | Age pyramid, retirement cliff by skill, who resigns and why; filter by division and cadre | Descriptive → diagnostic analytics. The retirement cliff is a *certain* forecast. |
| **Attrition Risk** | Model report card, drivers, ranked list, employee profile with **what-if sliders** | Predictive AI is useful but wrong about most individuals; use it for conversations, never decisions. |
| **Fairness Lab** | Train a promotion recommender 3 ways on biased history | AI copies past bias, even with the gender column removed (proxies). |
| **Employee Voice** | Theme analysis of 1,500 comments, live classifier, where it fails | Keyword AI misses Hinglish and context; GenAI does better but needs secure deployment. |
| **Workforce Planner** | 5-year "Mission Ramp-Up" game with levers, shocks and a team leaderboard | Prescriptive analytics. Retention, knowledge transfer and reskilling beat brute-force hiring. |
| **Data Studio** | Regenerate the company (size, poaching, bias, hiring), download CSVs, reveal the hidden rules | Change the history and the AI changes. Nobody hands you the rules in real life. |

---

## Suggested run-sheet for the practical session (2 hrs)

| Time | Activity |
|---|---|
| 0:00–0:10 | **Overview**: read the insights together, open "How do we know?" on card 3 (mentoring paradox). |
| 0:10–0:25 | **Workforce**: teams find the 2 most dangerous skill cliffs and the division with the worst engagement. |
| 0:25–0:45 | **Attrition Risk**: read the report card ("77 of 100 flagged people stayed"). Each team opens one high-risk employee and finds the *cheapest* action that brings them below 6%. Debate who may see this list. |
| 0:45–1:00 | **Fairness Lab**: walk models A → B → C. Then Data Studio → set promotion bias to 0 → regenerate → back to Fairness Lab. |
| 1:00–1:40 | **Workforce Planner**: Round 1 (no shocks) → Round 2 (poaching on) → Round 3 (engine programme + hiring freeze). Teams submit to the leaderboard after each round. |
| 1:40–1:50 | **Employee Voice**: classify a few comments live (try the Hinglish one), then compare with an LLM using the CSV. |
| 1:50–2:00 | **Data Studio → Reveal hidden rules**. What did the model get right? What can no model know? |

Before class: run once, click through every tab, and on the Planner tab clear the leaderboard.

---

## How it works

```
backend/
  generator.py   synthetic workforce: 5 years of hires, promotions, resignations, retirements, comments
                 (the cause-and-effect "ground truth" rules are at the top: edit them freely)
  analytics.py   KPIs, age pyramid, retirement cliff, attrition breakdowns, computed insights
  models.py      attrition model (logistic regression, trained FY22-25, tested FY26) + fairness lab
  voice.py       keyword theme classifier + sentiment (transparent on purpose)
  planner.py     5-year workforce projection with levers, shocks, cost and scoring
  main.py        FastAPI: all /api endpoints + serves the dashboard
frontend/        React + Vite + Tailwind + Recharts (source in src/, built app in dist/)
```

**Changing the frontend:** `cd frontend && npm install && npm run dev` (hot reload on :5173, calls the API on :8000),
then `npm run build` to update `dist/`.

**Defaults:** 6,000 starting employees, seed 42, poaching 1×, promotion bias 1×, hiring replaces 60% of exits.
The same seed always gives the same company, so your slides will match the screen.

*All names, divisions, numbers and comments are computer-generated for training purposes.*

---

## Browser-only demo build

`cd frontend && VITE_STATIC=1 npx vite build` produces **`frontend/dist-demo/index.html`**: one self-contained file
that runs with no Python. It uses the default company (seed 42), with the attrition what-if, comment classifier and
workforce planner ported to JavaScript (results match the Python backend exactly). Company regeneration needs the full version.
To refresh its data after changing the backend: `python export_static.py` (see `backend/`), then rebuild.
