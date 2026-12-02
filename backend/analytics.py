"""Descriptive + diagnostic analytics and data-driven 'AI insights'."""
from __future__ import annotations

import numpy as np
import pandas as pd

from generator import SKILLS, FIRST_FY, LAST_FY


def active(emp):
    return emp[emp.status == "Active"]


def apply_filters(df, division=None, skill=None, cadre=None):
    if division and division != "All":
        df = df[df.division == division]
    if skill and skill != "All":
        df = df[df.skill == skill]
    if cadre and cadre != "All":
        df = df[df.cadre == cadre]
    return df


def headcount_trend(emp):
    rows = []
    for fy in range(FIRST_FY, LAST_FY + 1):
        # headcount at END of fy
        hired_by = emp.hire_fy.isna() | (emp.hire_fy <= fy)
        not_left = emp.exit_fy.isna() | (emp.exit_fy > fy)
        hc = int((hired_by & not_left).sum())
        res = int(((emp.exit_fy == fy) & (emp.exit_type == "Resignation")).sum())
        ret = int(((emp.exit_fy == fy) & (emp.exit_type == "Superannuation")).sum())
        hires = int((emp.hire_fy == fy).sum())
        rows.append({"fy": f"FY{fy % 100}", "headcount": hc, "resignations": res,
                     "retirements": ret, "hires": hires})
    return rows


def kpis(emp, panel):
    a = active(emp)
    last = panel[panel.fy == LAST_FY]
    return {
        "headcount": int(len(a)),
        "officers": int(a.is_exec.sum()),
        "workmen": int((~a.is_exec).sum()),
        "avg_age": round(float(a.age.mean()), 1),
        "women_pct": round(float(a.women.mean()) * 100, 1),
        "resignation_rate": round(float(last.resigned.mean()) * 100, 1),
        "retiring_5y": int((a.retire_fy <= LAST_FY + 5).sum()),
        "retiring_5y_pct": round(float((a.retire_fy <= LAST_FY + 5).mean()) * 100, 1),
        "critical_retiring_5y": int(((a.retire_fy <= LAST_FY + 5) & a.critical_skill).sum()),
        "avg_engagement": round(float(a.engagement.mean()), 2),
        "hires_last_fy": int((emp.hire_fy == LAST_FY).sum()),
    }


def age_pyramid(a):
    bands = [(20, 25), (25, 30), (30, 35), (35, 40), (40, 45), (45, 50), (50, 55), (55, 60)]
    out = []
    for lo, hi in bands:
        m = (a.age >= lo) & (a.age < hi)
        out.append({"band": f"{lo}-{hi - 1}",
                    "men": -int((m & (a.gender == "M")).sum()),
                    "women": int((m & (a.gender == "F")).sum()),
                    "total": int(m.sum())})
    return out[::-1]


def retirement_cliff(a, years=6):
    """Share of each skill's current headcount retiring per FY, FY27..FY32."""
    rows = []
    for s in SKILLS:
        g = a[a.skill == s]
        if len(g) == 0:
            continue
        row = {"skill": s, "headcount": int(len(g)), "critical": SKILLS[s][1]}
        cum = 0
        for k in range(1, years + 1):
            fy = LAST_FY + k
            n = int((g.retire_fy == fy).sum())
            cum += n
            row[f"FY{fy % 100}"] = n
        row["cum_pct"] = round(cum / len(g) * 100, 1)
        rows.append(row)
    return sorted(rows, key=lambda r: -r["cum_pct"])


def attrition_breakdown(panel, emp):
    p = panel.copy()
    p["age_band"] = pd.cut(p.age, [0, 25, 30, 35, 40, 50, 61], right=False,
                           labels=["<25", "25-29", "30-34", "35-39", "40-49", "50+"])
    p["promo_wait"] = pd.cut(p.years_since_promo, [-1, 2, 4, 6, 50], labels=["0-2 yrs", "3-4 yrs", "5-6 yrs", "7+ yrs"])
    p["eng_band"] = pd.cut(p.engagement, [0, 2.5, 3.0, 3.5, 4.0, 5.1], right=False,
                           labels=["<2.5", "2.5-3", "3-3.5", "3.5-4", "4+"])

    def rate(col):
        g = p.groupby(col, observed=True).resigned.agg(["mean", "size"])
        return [{"group": str(k), "rate": round(float(v["mean"]) * 100, 2), "n": int(v["size"])} for k, v in g.iterrows()]

    by_skill = p.groupby("skill").resigned.mean().sort_values(ascending=False)
    exits = emp[emp.exit_type == "Resignation"]
    return {
        "by_age": rate("age_band"),
        "by_promo_wait": rate("promo_wait"),
        "by_engagement": rate("eng_band"),
        "by_cadre": rate("cadre"),
        "by_skill": [{"group": k, "rate": round(float(v) * 100, 2)} for k, v in by_skill.items()],
        "leavers_by_division": exits.division.value_counts().rename_axis("group").reset_index(name="count").to_dict("records"),
    }


def mentor_paradox(panel):
    """Raw comparison vs like-for-like comparison (confounding lesson)."""
    raw = panel.groupby("has_mentor").resigned.mean()
    young = panel[(panel.age < 30) & panel.is_exec]
    yy = young.groupby("has_mentor").resigned.mean()
    return {
        "raw_with": round(float(raw.get(True, 0)) * 100, 2),
        "raw_without": round(float(raw.get(False, 0)) * 100, 2),
        "young_with": round(float(yy.get(True, 0)) * 100, 2),
        "young_without": round(float(yy.get(False, 0)) * 100, 2),
    }


def insights(emp, panel, model, voice_summary):
    """Every insight is COMPUTED from the data and carries its 'how we know'."""
    a = active(emp)
    out = []
    cliff = retirement_cliff(a, 5)
    crit = [c for c in cliff if c["critical"]]
    if crit:
        c = crit[0]
        out.append({"type": "risk", "title": "Skill cliff ahead",
                    "text": f"{c['cum_pct']}% of {c['skill']} staff ({c['headcount']} people) retire by FY31, "
                            f"the steepest drop among critical skills.",
                    "how": "Retirement year = 2026 + (60 - current age), counted per skill."})

    p = panel[panel.fy >= 2024]
    grp = (p.age < 30) & p.high_demand & p.is_exec
    r_grp, r_all = p[grp].resigned.mean(), p.resigned.mean()
    if r_all > 0:
        out.append({"type": "risk", "title": "Young engineers are leaving",
                    "text": f"Officers under 30 in high-demand skills resign at {r_grp * 100:.1f}% a year, "
                            f"{r_grp / r_all:.1f}x the company average of {r_all * 100:.1f}%.",
                    "how": "Resignation rate FY24-FY26 by group, from exit records."})

    mp = mentor_paradox(panel)
    out.append({"type": "lesson", "title": "Mentoring works, but raw data hides it",
                "text": f"Overall, mentees resign at {mp['raw_with']}% vs {mp['raw_without']}% for others. That looks bad. "
                        f"But compared like-for-like (young officers), mentees resign at {mp['young_with']}% vs {mp['young_without']}%.",
                "how": "Mentors are given to young staff, who resign more anyway. Compare similar people before concluding."})

    yo = panel[panel.is_exec & (panel.age < 40)]
    w = yo[yo.years_since_promo >= 6].resigned.mean()
    s = yo[yo.years_since_promo <= 3].resigned.mean()
    if s > 0:
        out.append({"type": "risk", "title": "Promotion stagnation drives exits",
                    "text": f"Officers under 40 who have waited 6+ years for promotion resign at {w * 100:.1f}% a year, "
                            f"{w / s:.1f}x the rate of peers promoted in the last 3 years ({s * 100:.1f}%).",
                    "how": "Resignation rate FY22-FY26, officers under 40, grouped by years since last promotion."})

    d = a.groupby("division").agg(eng=("engagement", "mean"), ot=("overtime_hrs", "mean"))
    low = d.eng.idxmin()
    out.append({"type": "watch", "title": "Engagement hotspot",
                "text": f"{low} has the lowest engagement ({d.loc[low, 'eng']:.2f}/5) "
                        f"with average overtime of {d.loc[low, 'ot']:.0f} hrs/month.",
                "how": "Mean engagement survey score by division, current employees."})

    if voice_summary:
        t = next(x for x in voice_summary["themes"] if x["theme"] not in ("Unclassified", "Positive"))
        out.append({"type": "watch", "title": "What employees are saying",
                    "text": f"'{t['theme']}' is the top theme in employee comments ({t['share']}% of {voice_summary['total']} comments).",
                    "how": "Keyword-based theme classifier over free-text survey comments."})

    m = model.metrics
    out.append({"type": "model", "title": "How good is the attrition model?",
                "text": f"Of the 100 people it flagged as highest risk at the start of FY26, {m['top_n_hits']} actually resigned. "
                        f"Random picking would find about {round(m['base_rate'])}. Useful, but most flagged people stayed.",
                "how": f"Trained on {m['train_years']}, tested on {m['test_year']} data the model never saw."})
    return out
