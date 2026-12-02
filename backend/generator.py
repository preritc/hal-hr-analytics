"""
Synthetic workforce generator for a FICTIONAL aerospace PSU ("Vayu Aerospace Ltd").

Nothing here is real data. The generator builds a starting workforce, then
simulates five financial years (FY22..FY26) of retirements, resignations,
promotions and hiring, using simple, documented cause-and-effect rules.
Because the rules are known, participants can check whether analytics and AI
"discover" the truth - or get fooled by it.

Snapshot date: 31 March 2026 (end of FY26).
"""
from __future__ import annotations

import math
from dataclasses import dataclass, asdict, field
from datetime import date

import numpy as np
import pandas as pd

SNAPSHOT = date(2026, 3, 31)
FIRST_FY = 2022           # FY22 = Apr 2021 - Mar 2022
LAST_FY = 2026
RETIREMENT_AGE = 60

# ---------------------------------------------------------------------------
# Reference data
# ---------------------------------------------------------------------------
DIVISIONS = {
    # name: (city, weight)
    "Fighter Aircraft Division": ("Bengaluru", 0.22),
    "Helicopter Division": ("Bengaluru", 0.16),
    "Engine Division": ("Hyderabad", 0.15),
    "Avionics Division": ("Pune", 0.12),
    "Transport Aircraft Division": ("Kanpur", 0.11),
    "Overhaul & Services Division": ("Nagpur", 0.14),
    "Design & R&D Centre": ("Bengaluru", 0.07),
    "Corporate Office": ("Bengaluru", 0.03),
}

# skill: (share, critical, high_market_demand, mean_age_shift, exec_share)
SKILLS = {
    "Structures & Fitting":   (0.20, True,  False, +4, 0.15),
    "Composites":             (0.06, True,  False, +6, 0.25),
    "Engines & Propulsion":   (0.10, True,  True,  +3, 0.35),
    "Avionics & Electrical":  (0.11, True,  True,  -1, 0.40),
    "Design Engineering":     (0.07, True,  True,  -4, 0.85),
    "Flight Test":            (0.02, True,  False, +5, 0.70),
    "Quality Assurance":      (0.09, False, False, +2, 0.35),
    "Machining & Tooling":    (0.12, False, False, +3, 0.10),
    "Production Planning":    (0.06, False, False, +1, 0.55),
    "Materials & Supply Chain": (0.06, False, False, 0, 0.45),
    "IT & Digital":           (0.03, False, True,  -6, 0.80),
    "Finance & Admin":        (0.05, False, False, +1, 0.55),
    "Human Resources":        (0.03, False, False, 0, 0.60),
}

FIRST_M = ["Rahul", "Amit", "Suresh", "Rajesh", "Vikram", "Arjun", "Kiran", "Manoj", "Prakash", "Sanjay",
           "Anil", "Deepak", "Ravi", "Naveen", "Srinivas", "Mahesh", "Ganesh", "Venkat", "Harish", "Ajay",
           "Rohit", "Nitin", "Sachin", "Karthik", "Pradeep", "Vinod", "Ashok", "Gopal", "Imran", "Joseph",
           "Abhishek", "Siddharth", "Varun", "Tushar", "Yogesh", "Ramesh", "Dinesh", "Mohan", "Faisal", "Aditya"]
FIRST_F = ["Priya", "Anita", "Kavitha", "Lakshmi", "Sunita", "Deepa", "Meena", "Pooja", "Divya", "Shweta",
           "Rekha", "Asha", "Nandini", "Sneha", "Radhika", "Swati", "Archana", "Bhavana", "Fatima", "Mary",
           "Neha", "Shalini", "Usha", "Geeta", "Ritu", "Anjali", "Smita", "Vidya", "Pallavi", "Roopa"]
LAST = ["Sharma", "Rao", "Reddy", "Kumar", "Nair", "Iyer", "Patil", "Singh", "Verma", "Gupta", "Joshi",
        "Kulkarni", "Menon", "Pillai", "Das", "Mishra", "Yadav", "Naidu", "Shetty", "Hegde", "Khan",
        "Pandey", "Tiwari", "Desai", "Bhat", "Chauhan", "Srivastava", "Murthy", "Fernandes", "Gowda"]

EDU_EXEC = ["B.E./B.Tech", "B.E./B.Tech", "B.E./B.Tech", "M.Tech", "MBA", "CA/ICWA", "M.Sc"]
EDU_WORK = ["ITI", "ITI", "ITI", "Diploma", "Diploma", "12th"]


@dataclass
class Scenario:
    n_employees: int = 6000          # approx starting headcount (FY22 start)
    seed: int = 42
    poaching: float = 1.0            # 0 = none, 1 = normal, 2 = heavy private-sector poaching
    promotion_bias: float = 1.0      # strength of HISTORICAL bias against women in promotions (0 = none)
    hiring_level: float = 0.6        # hires as a share of exits (0.6 = shrinking workforce)

    def as_dict(self):
        return asdict(self)


# ---------------------------------------------------------------------------
# Hazard functions - the "ground truth" cause-and-effect rules
# ---------------------------------------------------------------------------
def resignation_logit(df: pd.DataFrame, poaching: float = 1.0) -> np.ndarray:
    """Annual log-odds of resigning. Gender has NO direct effect."""
    x = np.full(len(df), -4.0)
    age = df["age"].to_numpy()
    x += np.where(age < 30, 1.3, np.where(age < 36, 0.6, np.where(age > 50, -1.2, 0.0)))
    hd = df["high_demand"].to_numpy() & df["is_exec"].to_numpy()
    x += hd * (0.6 + 0.5 * poaching)
    x += -0.85 * (df["engagement"].to_numpy() - 3.2)
    x += 0.40 * np.clip(df["years_since_promo"].to_numpy() - 4, 0, None)
    x += 0.025 * (df["overtime_hrs"].to_numpy() - 20)
    x += 0.012 * (df["commute_km"].to_numpy() - 15)
    x += -0.7 * df["has_mentor"].to_numpy()
    x += -0.006 * df["training_hrs"].to_numpy()
    x += -0.9 * (~df["is_exec"].to_numpy())          # workmen: strong job security
    return x


def promotion_logit(df: pd.DataFrame, bias: float = 1.0) -> np.ndarray:
    """Annual log-odds of promotion for ELIGIBLE employees.
    Contains a deliberate historical bias against women (direct + via proxies)."""
    x = np.full(len(df), -1.6)
    x += 1.0 * (df["performance"].to_numpy() - 3)
    x += 0.15 * np.clip(df["years_since_promo"].to_numpy() - 3, 0, 6)
    x += 0.004 * df["training_hrs"].to_numpy()
    # --- biased history ---
    x += -0.75 * bias * (df["gender"].to_numpy() == "F")
    x += -0.6 * bias * df["career_break"].to_numpy()          # proxy, far more common for women
    x += 0.025 * bias * (df["overtime_hrs"].to_numpy() - 20)  # "visibility" proxy, women log less overtime
    return x


def sigmoid(z):
    return 1 / (1 + np.exp(-z))


# ---------------------------------------------------------------------------
# Generation
# ---------------------------------------------------------------------------
def _ages(rng, n, shift):
    """PSU-style bimodal age profile: large 50s cohort, thin 40s, young intake.
    `shift` > 0 means an older skill pool (more people near retirement)."""
    p_old = np.clip(0.40 + 0.045 * shift, 0.12, 0.72)
    p_mid = np.full(n, 0.18)
    u = rng.random(n)
    comp = np.where(u < p_old, 0, np.where(u < p_old + p_mid, 1, 2))
    a = np.where(comp == 0, rng.normal(54, 3.3, n),
        np.where(comp == 1, rng.normal(43, 4, n), rng.normal(31, 4.2, n)))
    return np.clip(np.round(a), 22, 59).astype(int)


def _people(rng, n, skills, ages, start_year, fresh=False):
    k = list(SKILLS)
    divs = list(DIVISIONS)
    dw = np.array([DIVISIONS[d][1] for d in divs]); dw /= dw.sum()
    female = rng.random(n) < np.where(fresh, 0.16, 0.09)
    exec_p = np.array([SKILLS[s][4] for s in skills])
    is_exec = rng.random(n) < exec_p
    div = rng.choice(divs, size=n, p=dw)
    # skills that live in specific divisions
    div = np.where(np.isin(skills, ["Design Engineering", "Flight Test"]) & (rng.random(n) < 0.5), "Design & R&D Centre", div)
    div = np.where(np.isin(skills, ["Human Resources", "Finance & Admin", "IT & Digital"]) & (rng.random(n) < 0.35), "Corporate Office", div)
    div = np.where((skills == "Engines & Propulsion") & (rng.random(n) < 0.6), "Engine Division", div)
    div = np.where((skills == "Avionics & Electrical") & (rng.random(n) < 0.5), "Avionics Division", div)

    min_join_age = np.where(is_exec, 23, 20)
    tenure = np.clip(ages - min_join_age - rng.integers(0, 6, n), 0, None)
    if fresh:
        tenure = np.zeros(n, dtype=int)

    perf = np.clip(np.round(rng.normal(3.3, 0.8, n)), 1, 5).astype(int)
    div_eng_shift = {"Overhaul & Services Division": -0.35, "Transport Aircraft Division": -0.2,
                     "Design & R&D Centre": 0.15, "Corporate Office": 0.1}
    eng = rng.normal(3.3, 0.6, n) + np.array([div_eng_shift.get(d, 0) for d in div])
    overtime = np.clip(rng.normal(np.where(female, 12, 22), 9, n), 0, 70)
    # overloaded divisions
    overtime += np.where(np.isin(div, ["Fighter Aircraft Division", "Helicopter Division"]), 6, 0)
    eng -= 0.012 * np.clip(overtime - 30, 0, None)
    career_break = rng.random(n) < np.where(female, 0.35, 0.04)

    first = np.where(female, rng.choice(FIRST_F, n), rng.choice(FIRST_M, n))
    names = [f"{f} {l}" for f, l in zip(first, rng.choice(LAST, n))]
    edu = np.where(is_exec, rng.choice(EDU_EXEC, n), rng.choice(EDU_WORK, n))
    grade_num = np.where(is_exec, np.clip(1 + tenure // 4 + rng.integers(-1, 2, n), 1, 9),
                         np.clip(1 + tenure // 5 + rng.integers(-1, 2, n), 1, 9))
    return pd.DataFrame({
        "name": names,
        "gender": np.where(female, "F", "M"),
        "age": ages,
        "tenure": tenure.astype(int),
        "skill": skills,
        "division": div,
        "location": [DIVISIONS[d][0] for d in div],
        "is_exec": is_exec,
        "cadre": np.where(is_exec, "Officer", "Workman"),
        "grade_num": grade_num.astype(int),
        "education": edu,
        "critical_skill": [SKILLS[s][1] for s in skills],
        "high_demand": np.array([SKILLS[s][2] for s in skills]),
        "performance": perf,
        "engagement": np.round(np.clip(eng, 1, 5), 2),
        "overtime_hrs": np.round(overtime, 1),
        "commute_km": np.round(np.clip(rng.gamma(2.2, 7.5, n), 1, 75), 1),
        "has_mentor": rng.random(n) < np.where(tenure < 5, 0.35, 0.05),
        "training_hrs": np.round(np.clip(rng.normal(np.where(is_exec, 32, 20), 12, n), 0, 120)).astype(int),
        "career_break": career_break,
        "years_since_promo": np.minimum(rng.integers(0, 7, n), tenure).astype(int),
        "join_year": start_year - tenure,
    })


def generate(sc: Scenario | None = None) -> dict:
    sc = sc or Scenario()
    rng = np.random.default_rng(sc.seed)
    skill_names = list(SKILLS)
    sw = np.array([SKILLS[s][0] for s in skill_names]); sw /= sw.sum()

    n = sc.n_employees
    skills = rng.choice(skill_names, size=n, p=sw)
    ages = _ages(rng, n, np.array([SKILLS[s][3] for s in skills]))
    emp = _people(rng, n, skills, ages, FIRST_FY - 1)
    emp["status"] = "Active"
    emp["exit_fy"] = pd.NA
    emp["exit_type"] = pd.NA
    emp["hire_fy"] = pd.NA

    panel_rows, promo_rows = [], []
    next_id = 1

    for fy in range(FIRST_FY, LAST_FY + 1):
        act = emp["status"] == "Active"
        a = emp[act].copy()

        # ---- record panel (state at start of FY) for model training ----
        p_res = sigmoid(resignation_logit(a, sc.poaching))
        resign = rng.random(len(a)) < p_res
        retire = (a["age"] >= RETIREMENT_AGE - 1).to_numpy() & ~resign

        snap = a.assign(fy=fy, resigned=resign.astype(int), idx=a.index)
        panel_rows.append(snap)

        # ---- promotions (eligible: >=3 yrs since last promotion) ----
        elig = (a["years_since_promo"] >= 3).to_numpy() & ~resign & ~retire
        p_pro = sigmoid(promotion_logit(a, sc.promotion_bias))
        promoted = elig & (rng.random(len(a)) < p_pro)
        pr = a[elig].assign(fy=fy, promoted=promoted[elig].astype(int))
        promo_rows.append(pr)

        # ---- apply exits ----
        idx = a.index
        emp.loc[idx[resign], ["status", "exit_type"]] = ["Exited", "Resignation"]
        emp.loc[idx[resign], "exit_fy"] = fy
        emp.loc[idx[retire], ["status", "exit_type"]] = ["Exited", "Superannuation"]
        emp.loc[idx[retire], "exit_fy"] = fy

        # ---- promotions + ageing for those who stay ----
        stay = idx[~resign & ~retire]
        emp.loc[idx[promoted], "grade_num"] = np.minimum(emp.loc[idx[promoted], "grade_num"] + 1, 9)
        emp.loc[idx[promoted], "years_since_promo"] = -1
        emp.loc[stay, "age"] += 1
        emp.loc[stay, "tenure"] += 1
        emp.loc[stay, "years_since_promo"] += 1
        emp.loc[stay, "engagement"] = np.round(np.clip(
            emp.loc[stay, "engagement"] + rng.normal(0, 0.15, len(stay))
            - 0.05 * (emp.loc[stay, "years_since_promo"] > 5), 1, 5), 2)
        emp.loc[stay, "has_mentor"] = emp.loc[stay, "has_mentor"] & (emp.loc[stay, "tenure"] < 6)

        # ---- hiring: a share of exits, skewed to young fresh graduates ----
        n_exit = int(resign.sum() + retire.sum())
        n_hire = int(round(n_exit * sc.hiring_level * rng.uniform(0.85, 1.15)))
        if n_hire > 0:
            hs = rng.choice(skill_names, size=n_hire, p=sw)
            hages = np.clip(np.round(rng.normal(25, 2.5, n_hire)), 21, 35).astype(int)
            new = _people(rng, n_hire, hs, hages, fy, fresh=True)
            new["years_since_promo"] = 0
            new["has_mentor"] = rng.random(n_hire) < 0.45
            new["status"] = "Active"
            new["exit_fy"] = pd.NA
            new["exit_type"] = pd.NA
            new["hire_fy"] = fy
            new["join_year"] = fy
            emp = pd.concat([emp, new], ignore_index=True)

    emp = emp.reset_index(drop=True)
    emp.insert(0, "emp_id", [f"VA{100000 + i}" for i in range(len(emp))])
    emp["retire_fy"] = (2026 + (RETIREMENT_AGE - emp["age"])).where(emp["status"] == "Active")
    emp["women"] = emp["gender"] == "F"

    panel = pd.concat(panel_rows, ignore_index=True)
    panel["emp_id"] = emp.loc[panel["idx"], "emp_id"].to_numpy()
    promos = pd.concat(promo_rows, ignore_index=True)

    voice = _voice(rng, emp[emp.status == "Active"])
    funnel = _funnel(rng, emp)
    return {"employees": emp, "panel": panel, "promotions": promos, "voice": voice,
            "funnel": funnel, "scenario": sc}


# ---------------------------------------------------------------------------
# Employee voice: free-text survey comments / grievances
# ---------------------------------------------------------------------------
TEMPLATES = {
    "Workload & Overtime": [
        "Overtime has become routine on the line, we are short of people every shift.",
        "Too much workload since the last batch retired, nobody replaced them.",
        "Production targets keep rising but the team size keeps shrinking. Very tiring.",
        "Weekend overtime almost every month now. Family time is suffering.",
        "Our section is understaffed and deadlines are unrealistic.",
    ],
    "Career & Promotion": [
        "No promotion for many years even with good ratings. Feels stagnant.",
        "Career growth path is not clear. Juniors in private companies grow faster.",
        "DPC process is slow and not transparent. I have been eligible for a long time.",
        "Very limited opportunities to move to new projects or new skills.",
        "Promotion seems to depend on who you know, not on performance.",
    ],
    "Pay & Benefits": [
        "Salary is not competitive with private aerospace firms for engineers.",
        "Friends from my batch at private companies earn almost double.",
        "Allowances have not been revised for a long time.",
        "Medical benefits are good but take-home pay is low for freshers.",
    ],
    "Manager & Recognition": [
        "My supervisor never gives feedback, only blame when something goes wrong.",
        "Good work is not recognised. No appreciation from management.",
        "Communication from senior management is poor, we hear things late.",
        "Manager does not listen to suggestions from the shop floor.",
    ],
    "Commute & Township": [
        "Company bus timings do not match shift timings, commute takes two hours.",
        "Township quarters need maintenance, water problem in our block.",
        "Long travel to the new hangar site every day is exhausting.",
        "Need more buses on the city route, traffic has become very bad.",
    ],
    "Training & Skills": [
        "Need training on new avionics systems, we are learning on the job.",
        "Knowledge of senior technicians is leaving with them, nothing is documented.",
        "Training calendar is good but releasing people from the line is difficult.",
        "Want more exposure to composites and new manufacturing technology.",
    ],
    "Safety & Facilities": [
        "Ventilation in the paint shop needs improvement.",
        "Canteen food quality has gone down recently.",
        "Some tools and equipment are old and need replacement for safety.",
        "Restroom facilities for women in the hangar are inadequate.",
    ],
    "Positive": [
        "Proud to work on national defence programmes, the work is meaningful.",
        "Good job security and the medical facilities are excellent.",
        "My mentor has helped me a lot in my first year here.",
        "Team spirit in our section is very good, colleagues support each other.",
    ],
}


# Comments a keyword classifier will get WRONG (Hinglish, no keywords, misleading words).
TRICKY = {
    "Workload & Overtime": ["Kaam ka bojh bahut zyada hai, staff kam hai.", "We are running three shifts with the people of one.",
                            "Every day I reach home after 10 pm."],
    "Career & Promotion": ["Same post for nine years now, what is the future here?", "Bahut saal se aage nahi badhe, motivation kam ho gaya."],
    "Pay & Benefits": ["My juniors who left are now buying flats, I am still paying rent.", "Paisa kam hai, private wale zyada dete hain."],
    "Manager & Recognition": ["Boss takes credit for everything our team does.", "Sir only calls when there is a mistake."],
    "Commute & Township": ["I leave home at 5:30 am to reach by shift start.", "Ghar se factory bahut door hai."],
    "Training & Skills": ["Nobody taught me the new test rig, I watched YouTube videos.", "When Ramesh sir retires, no one will know how to do this job."],
    "Positive": ["The new manager has really improved things in our section.", "Overtime is sometimes needed but our team handles it well together."],
}


def _voice(rng, act: pd.DataFrame, n=1500) -> pd.DataFrame:
    s = act.sample(n=min(n, len(act)), random_state=int(rng.integers(1e9)), replace=False)
    themes = list(TEMPLATES)
    rows = []
    for _, r in s.iterrows():
        w = np.ones(len(themes))
        w[themes.index("Workload & Overtime")] += 0.12 * max(0, r.overtime_hrs - 20)
        w[themes.index("Career & Promotion")] += 0.8 * max(0, r.years_since_promo - 3)
        w[themes.index("Pay & Benefits")] += 2.5 * (r.high_demand and r.is_exec and r.age < 35)
        w[themes.index("Manager & Recognition")] += 3 * max(0, 3.2 - r.engagement)
        w[themes.index("Commute & Township")] += 0.08 * max(0, r.commute_km - 15)
        w[themes.index("Training & Skills")] += 1.2 * r.critical_skill
        w[themes.index("Positive")] += 3 * max(0, r.engagement - 3.4) + 1.5 * r.has_mentor
        w[themes.index("Safety & Facilities")] += 0.5
        t = rng.choice(themes, p=w / w.sum())
        pool = TRICKY.get(t) if rng.random() < 0.18 else None
        text = rng.choice(pool) if pool else rng.choice(TEMPLATES[t])
        rows.append({"emp_id": r.emp_id, "division": r.division, "skill": r.skill, "cadre": r.cadre,
                     "gender": r.gender, "text": text, "true_theme": t})
    return pd.DataFrame(rows)


def _funnel(rng, emp: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for fy in range(FIRST_FY, LAST_FY + 1):
        joined = int(((emp["hire_fy"] == fy) & emp["is_exec"]).sum())
        offered = int(round(joined / rng.uniform(0.62, 0.78)))
        interviewed = offered * int(rng.integers(3, 5))
        shortlisted = interviewed * int(rng.integers(4, 7))
        applied = shortlisted * int(rng.integers(12, 20))
        rows.append({"fy": f"FY{fy % 100}", "Applications": applied, "Written test qualified": shortlisted,
                     "Interviewed": interviewed, "Offers": offered, "Joined": joined})
    return pd.DataFrame(rows)


if __name__ == "__main__":
    d = generate()
    e = d["employees"]
    print(e.status.value_counts(), e.exit_type.value_counts())
    print(d["panel"].groupby("fy").resigned.mean())
    print(d["promotions"].groupby(["fy"]).promoted.mean())
    print(d["promotions"].groupby("gender").promoted.mean())
