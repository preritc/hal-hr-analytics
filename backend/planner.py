"""
Workforce Planner - "Mission Ramp-Up".

A 5-year (FY27-FY31) expected-value projection of capability vs demand per skill.
Teams pull levers (hiring, retention, mentoring, reskilling, re-employing
retirees) and face shocks. Every number is traceable to simple rules below.
"""
from __future__ import annotations

from dataclasses import dataclass, asdict

import numpy as np
import pandas as pd

from generator import SKILLS, LAST_FY

YEARS = [LAST_FY + k for k in range(1, 6)]           # FY27..FY31
SURPLUS_SKILLS = ["Finance & Admin", "Human Resources", "Materials & Supply Chain", "Production Planning"]

# cost assumptions, Rs crore per person-year (fictional, round numbers)
COST_FRESH = 0.12
COST_LATERAL = 0.24
COST_RESKILL = 0.05       # one-time per seat
COST_CONSULT = 0.10
COST_KT_PER_PAIR = 0.03
RETENTION = {0: (1.00, 0.0), 1: (0.85, 4.0), 2: (0.70, 9.0), 3: (0.58, 16.0)}   # (risk multiplier, Rs cr / yr)
RAMP = {0: 0.40, 1: 0.70}          # fresh-hire productivity in year 1 and 2 (1.0 after)
RAMP_KT = {0: 0.55, 1: 0.85}       # ... when paired with a retiring expert


@dataclass
class Levers:
    fresh_hires: int = 200            # per year
    lateral_hires: int = 20           # per year
    strategy: str = "proportional"    # or "gap" (AI-recommended allocation)
    retention_level: int = 0          # 0..3
    kt_coverage: int = 0              # % of retiring experts paired with a successor
    reskill_seats: int = 0            # per year, from surplus to shortage skills
    reemploy: int = 0                 # retirees re-employed as consultants per year
    budget: float = 600.0             # Rs crore, total over 5 years
    shock_poaching: bool = False
    shock_engine: bool = False
    shock_freeze: bool = False


def demand_path(a: pd.DataFrame, engine_shock: bool):
    base = a.groupby("skill").size().reindex(list(SKILLS), fill_value=0).astype(float)
    out = {}
    for i, fy in enumerate(YEARS):
        d = {}
        for s, hc in base.items():
            crit, hd = SKILLS[s][1], SKILLS[s][2]
            sanctioned = hc * 1.06                       # already 6% short today
            growth = 0.04 if crit else (0.0 if s in SURPLUS_SKILLS else 0.015)
            v = sanctioned * (1 + growth) ** (i + 1)
            if s in SURPLUS_SKILLS:
                v = hc * (0.97 ** (i + 1))               # digitisation shrinks admin demand
            if engine_shock and fy >= 2028 and s in ("Engines & Propulsion", "Avionics & Electrical", "Design Engineering"):
                v *= 1.20
            d[s] = v
        out[fy] = d
    return out


def run(a: pd.DataFrame, risk: np.ndarray, lv: Levers) -> dict:
    skills = list(SKILLS)
    sidx = {s: i for i, s in enumerate(skills)}
    S = len(skills)
    sk = a.skill.map(sidx).to_numpy()
    retire_fy = a.retire_fy.to_numpy()
    expert = (a.tenure.to_numpy() >= 20) & a.critical_skill.to_numpy()
    hd_off = a.high_demand.to_numpy() & a.is_exec.to_numpy()
    tenure0 = a.tenure.to_numpy()

    rmult, rcost = RETENTION[int(lv.retention_level)]
    p = risk * rmult
    if lv.shock_poaching:
        p = np.where(hd_off, np.minimum(p * 1.8, 0.9), p)
    w = np.ones(len(a))

    # young-hire resignation rate per skill (mean risk of under-30s, adjusted)
    young = a.age.to_numpy() < 30
    yrate = np.array([risk[(sk == i) & young].mean() if ((sk == i) & young).any() else 0.03 for i in range(S)]) * rmult
    if lv.shock_poaching:
        hd_skill = np.array([SKILLS[s][2] for s in skills])
        yrate = np.where(hd_skill, np.minimum(yrate * 1.8, 0.9), yrate)

    demand = demand_path(a, lv.shock_engine)
    cohorts = []          # dicts: skill idx, n, year_hired, kind
    consultants = []      # (skill idx, n, until_fy)
    years_out, skill_out = [], {s: [] for s in skills}
    kt = lv.kt_coverage / 100.0
    total_cost = 0.0
    knowledge_lost_total = 0.0

    for yi, fy in enumerate(YEARS):
        # --- exits from incumbents ---
        retiring = retire_fy == fy
        ret_n = np.bincount(sk, weights=w * retiring, minlength=S)
        exp_ret = float((w * retiring * expert).sum())
        w = np.where(retiring, 0, w)
        res = w * p
        res_n = np.bincount(sk, weights=res, minlength=S)
        w = w - res
        # incumbent capability (people with <3 yrs service still ramping)
        ten = tenure0 + yi + 1
        prod = np.where(ten >= 3, 1.0, np.where(ten == 2, 0.85, 0.7))
        cap = np.bincount(sk, weights=w * prod, minlength=S)

        # --- cohort exits & capability ---
        for c in cohorts:
            age_y = fy - c["year"]
            c["n"] *= (1 - yrate[c["skill"]] * (0.8 if c["kind"] == "lateral" else 1.0))
        # gap before this year's hiring decisions (supply from incumbents + earlier cohorts at full rate)
        supply_est = cap.copy()
        for c in cohorts:
            supply_est[c["skill"]] += c["n"]
        dvec = np.array([demand[fy][s] for s in skills])
        gap = np.clip(dvec - supply_est, 0, None)

        # --- hiring allocation ---
        freeze = lv.shock_freeze and fy == 2028
        F = 0 if freeze else lv.fresh_hires
        L = 0 if freeze else lv.lateral_hires
        hireable = np.array([s not in SURPLUS_SKILLS for s in skills], dtype=float)
        if lv.strategy == "gap" and gap.sum() > 0:
            share = gap * hireable
            share = share / share.sum() if share.sum() > 0 else hireable / hireable.sum()
        else:
            base = np.bincount(sk, minlength=S).astype(float) * hireable
            share = base / base.sum()
        for i in range(S):
            if F * share[i] > 0:
                cohorts.append({"skill": i, "n": F * share[i], "year": fy, "kind": "fresh", "kt": kt})
            if L * share[i] > 0:
                cohorts.append({"skill": i, "n": L * share[i], "year": fy, "kind": "lateral", "kt": kt})

        # --- reskilling: from surplus skills to biggest gaps (productive next year) ---
        R = lv.reskill_seats
        if R > 0:
            surplus_i = [sidx[s] for s in SURPLUS_SKILLS]
            sur = np.clip(cap[surplus_i] - np.array([demand[fy][skills[i]] for i in surplus_i]), 0, None)
            R = min(R, float(sur.sum()))
            if R > 0:
                take = sur / sur.sum() * R
                for j, i in enumerate(surplus_i):
                    # remove from incumbents proportionally
                    m = sk == i
                    tot = (w * m).sum()
                    if tot > 0:
                        w = np.where(m, w * (1 - take[j] / tot), w)
                tgt = gap * hireable
                tgt = tgt / tgt.sum() if tgt.sum() > 0 else share
                for i in range(S):
                    if tgt[i] > 0:
                        cohorts.append({"skill": i, "n": R * tgt[i], "year": fy, "kind": "reskill", "kt": 0})

        # --- re-employ retirees in critical skills with gaps ---
        if lv.reemploy > 0:
            crit = np.array([SKILLS[s][1] for s in skills], dtype=float)
            tgt = gap * crit
            tgt = tgt / tgt.sum() if tgt.sum() > 0 else crit / crit.sum()
            for i in range(S):
                if tgt[i] > 0:
                    consultants.append((i, lv.reemploy * tgt[i], fy + 1))

        # --- capability from cohorts this year ---
        for c in cohorts:
            age_y = fy - c["year"]
            if c["kind"] == "fresh":
                ramp = RAMP_KT if c["kt"] > 0 else RAMP
                f = (c["kt"] * RAMP_KT.get(age_y, 1.0) + (1 - c["kt"]) * RAMP.get(age_y, 1.0))
            elif c["kind"] == "lateral":
                f = 0.85 if age_y == 0 else 1.0
            else:  # reskill
                f = 0.0 if age_y == 0 else 0.8
            cap[c["skill"]] += c["n"] * f
        for (i, n, until) in consultants:
            if fy <= until:
                cap[i] += n * 0.6

        readiness = np.minimum(cap / np.maximum(dvec, 1), 1.0)
        crit_mask = np.array([SKILLS[s][1] for s in skills])
        overall = float((np.minimum(cap, dvec)).sum() / dvec.sum())
        crit_ready = float(np.minimum(cap, dvec)[crit_mask].sum() / dvec[crit_mask].sum())
        knowledge_lost = exp_ret * (1 - kt)
        knowledge_lost_total += knowledge_lost

        # --- cost (incremental, Rs crore) ---
        n_fresh = sum(c["n"] for c in cohorts if c["kind"] == "fresh")
        n_lat = sum(c["n"] for c in cohorts if c["kind"] == "lateral")
        n_cons = sum(n for (i, n, u) in consultants if fy <= u)
        cost = (n_fresh * COST_FRESH + n_lat * COST_LATERAL + R * COST_RESKILL
                + n_cons * COST_CONSULT + rcost + exp_ret * kt * COST_KT_PER_PAIR)
        total_cost += cost
        hc = float(w.sum() + sum(c["n"] for c in cohorts))

        years_out.append({
            "fy": f"FY{fy % 100}", "readiness": round(overall * 100, 1), "critical_readiness": round(crit_ready * 100, 1),
            "headcount": round(hc), "retirements": round(float(ret_n.sum())), "resignations": round(float(res_n.sum())),
            "hires": 0 if freeze else lv.fresh_hires + lv.lateral_hires, "cost": round(cost, 1),
            "knowledge_lost": round(knowledge_lost), "demand": round(float(dvec.sum())), "capability": round(float(cap.sum())),
        })
        for i, s in enumerate(skills):
            skill_out[s].append(round(float(readiness[i]) * 100, 1))

    final = years_out[-1]
    avg_cost = total_cost / len(YEARS)
    over = max(0.0, total_cost - lv.budget) / max(lv.budget, 1)
    expert_total = float(expert.sum()) or 1.0
    red = [s for s in skills if SKILLS[s][1] and min(skill_out[s]) < 85]
    # Mission score: readiness (critical skills weigh more) minus budget overrun and lost expertise
    score = (0.6 * np.mean([y["critical_readiness"] for y in years_out]) + 0.4 * np.mean([y["readiness"] for y in years_out])
             - 40 * over - 10 * knowledge_lost_total / expert_total)
    return {
        "levers": asdict(lv),
        "years": years_out,
        "skills": [{"skill": s, "critical": SKILLS[s][1], "readiness": skill_out[s]} for s in skills],
        "summary": {
            "score": round(float(score), 1),
            "final_readiness": final["readiness"], "final_critical_readiness": final["critical_readiness"],
            "total_cost": round(total_cost), "avg_cost": round(avg_cost, 1), "budget": lv.budget,
            "over_budget": total_cost > lv.budget,
            "knowledge_lost": round(knowledge_lost_total), "red_flags": red,
        },
    }
