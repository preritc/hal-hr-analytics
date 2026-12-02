"""Employee-voice text analytics: a transparent keyword classifier + simple sentiment.

Deliberately simple so participants can SEE why a comment got its label, and
see where it gets things wrong (accuracy is measured against the true theme).
"""
from __future__ import annotations

import re

import pandas as pd

THEME_KEYWORDS = {
    "Workload & Overtime": ["overtime", "workload", "short of people", "understaffed", "targets", "tiring", "deadline", "weekend"],
    "Career & Promotion": ["promotion", "career", "growth", "dpc", "stagnant", "eligible", "opportunit"],
    "Pay & Benefits": ["salary", "pay", "earn", "allowance", "take-home", "double", "competitive"],
    "Manager & Recognition": ["supervisor", "manager", "feedback", "recognis", "appreciation", "management", "listen"],
    "Commute & Township": ["bus", "commute", "travel", "township", "quarters", "traffic", "route"],
    "Training & Skills": ["training", "skill", "learning", "knowledge", "exposure", "documented"],
    "Safety & Facilities": ["safety", "ventilation", "canteen", "restroom", "equipment", "tools"],
    "Positive": ["proud", "meaningful", "excellent", "helped", "team spirit", "support each other", "good job security"],
}
NEG = ["not", "no ", "never", "poor", "slow", "bad", "low", "short", "tiring", "suffering", "problem", "inadequate",
       "exhausting", "unrealistic", "blame", "stagnant", "difficult", "old", "gone down", "late"]
POS = ["good", "proud", "excellent", "helped", "meaningful", "support", "spirit", "security"]


def classify(text: str) -> dict:
    t = text.lower()
    scores = {th: sum(1 for k in kws if k in t) for th, kws in THEME_KEYWORDS.items()}
    hits = {th: [k for k in kws if k in t] for th, kws in THEME_KEYWORDS.items()}
    best = max(scores, key=scores.get)
    theme = best if scores[best] > 0 else "Unclassified"
    neg = sum(t.count(w) for w in NEG)
    pos = sum(t.count(w) for w in POS)
    s = pos - neg
    sentiment = "Positive" if s > 0 else "Negative" if s < 0 else "Neutral"
    return {"theme": theme, "matched": hits.get(theme, []), "sentiment": sentiment,
            "scores": {k: v for k, v in scores.items() if v}}


def summarise(voice: pd.DataFrame, division: str | None = None) -> dict:
    v = voice if not division or division == "All" else voice[voice.division == division]
    if len(v) == 0:
        return {"total": 0, "themes": [], "accuracy": None, "samples": [], "by_division": [], "misses": []}
    cls = v.text.apply(classify)
    v = v.assign(theme=[c["theme"] for c in cls], sentiment=[c["sentiment"] for c in cls],
                 matched=[", ".join(c["matched"]) for c in cls])
    counts = v.theme.value_counts()
    themes = [{"theme": k, "count": int(c), "share": round(c / len(v) * 100, 1),
               "negative_pct": round(float((v[v.theme == k].sentiment == "Negative").mean()) * 100)}
              for k, c in counts.items()]
    acc = round(float((v.theme == v.true_theme).mean()) * 100, 1)
    samples = v.sample(min(25, len(v)), random_state=1)[["division", "cadre", "text", "theme", "sentiment", "matched", "true_theme"]]
    pivot = (voice.assign(theme=voice.text.apply(lambda x: classify(x)["theme"]))
             .groupby(["division", "theme"]).size().unstack(fill_value=0))
    by_div = []
    for d, row in pivot.iterrows():
        tot = row.sum()
        rec = {"division": d}
        for th in ["Workload & Overtime", "Career & Promotion", "Pay & Benefits", "Manager & Recognition", "Positive"]:
            rec[th] = round(float(row.get(th, 0)) / tot * 100, 1) if tot else 0
        by_div.append(rec)
    wrong = v[v.theme != v.true_theme].drop_duplicates("text").head(15)
    misses = wrong[["text", "theme", "true_theme"]].to_dict("records")
    return {"total": int(len(v)), "themes": themes, "accuracy": acc, "misses": misses,
            "sentiment": v.sentiment.value_counts().to_dict(),
            "samples": samples.to_dict("records"), "by_division": by_div}
