"""
AI models used in the lab - deliberately simple and explainable.

1. AttritionModel  - logistic regression trained on FY22-FY25, tested on FY26.
                     Gives each current employee a 12-month resignation risk
                     plus the top reasons (feature contributions).
2. fairness_lab    - trains a "promotion recommender" on the biased promotion
                     history three ways, to show how AI copies past bias,
                     even when the gender column is removed.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.preprocessing import StandardScaler

FEATURES = {
    # column: (plain-language label, phrase when value is HIGH, phrase when value is LOW)
    "age": ("Age", "older age", "younger age"),
    "tenure": ("Years of service", "long service", "short service"),
    "years_since_promo": ("Years since last promotion", "long wait for promotion", "recently promoted"),
    "engagement": ("Engagement score", "high engagement", "low engagement"),
    "overtime_hrs": ("Monthly overtime hours", "high overtime", "low overtime"),
    "commute_km": ("Commute distance", "long commute", "short commute"),
    "has_mentor": ("Has a mentor", "has a mentor", "no mentor"),
    "training_hrs": ("Training hours / year", "lots of training", "little training"),
    "performance": ("Performance rating", "high performance rating", "low performance rating"),
    "is_exec": ("Officer cadre", "officer cadre", "workman cadre"),
    "high_demand": ("Skill in high market demand", "skill in high market demand", "skill not in high demand"),
}


def _X(df: pd.DataFrame) -> np.ndarray:
    return df[list(FEATURES)].astype(float).to_numpy()


class AttritionModel:
    def __init__(self, panel: pd.DataFrame):
        train = panel[panel.fy <= 2025]
        test = panel[panel.fy == 2026]
        self.scaler = StandardScaler().fit(_X(train))
        self.clf = LogisticRegression(max_iter=2000, C=1.0, class_weight=None)
        self.clf.fit(self.scaler.transform(_X(train)), train.resigned)
        p = self.predict_proba(test)
        y = test.resigned.to_numpy()
        order = np.argsort(-p)
        top_n = 100
        hits = int(y[order[:top_n]].sum())
        base = y.mean()
        # how many of all FY26 leavers were in the top 10% flagged?
        top10 = order[: max(1, len(order) // 10)]
        self.metrics = {
            "auc": round(float(roc_auc_score(y, p)), 3),
            "test_year": "FY26",
            "train_years": "FY22-FY25",
            "train_rows": int(len(train)),
            "test_rows": int(len(test)),
            "actual_leavers": int(y.sum()),
            "base_rate": round(float(base) * 100, 2),
            "top_n": top_n,
            "top_n_hits": hits,
            "top_n_precision": round(hits / top_n * 100, 1),
            "lift": round((hits / top_n) / base, 1) if base > 0 else None,
            "top10_capture": round(float(y[top10].sum() / max(1, y.sum())) * 100, 1),
        }

    def predict_proba(self, df: pd.DataFrame) -> np.ndarray:
        return self.clf.predict_proba(self.scaler.transform(_X(df)))[:, 1]

    def drivers(self):
        coefs = self.clf.coef_[0]
        out = []
        for (col, (label, _, _)), c in zip(FEATURES.items(), coefs):
            out.append({"feature": col, "label": label, "weight": round(float(c), 3),
                        "direction": "raises risk" if c > 0 else "lowers risk"})
        return sorted(out, key=lambda d: -abs(d["weight"]))

    def explain(self, row: pd.DataFrame, k: int = 3):
        """Top reasons for one employee: contribution = coef * standardised value."""
        z = self.scaler.transform(_X(row))[0]
        contrib = self.clf.coef_[0] * z
        reasons = []
        for i in np.argsort(-contrib)[:k]:
            if contrib[i] <= 0.05:
                continue
            col = list(FEATURES)[i]
            label, hi, lo = FEATURES[col]
            v = row[col].iloc[0]
            reasons.append({"feature": col, "label": label, "phrase": hi if z[i] > 0 else lo,
                            "value": _fmt(v), "impact": round(float(contrib[i]), 2)})
        return reasons


def _fmt(v):
    if isinstance(v, (bool, np.bool_)):
        return "Yes" if v else "No"
    if isinstance(v, (float, np.floating)):
        return round(float(v), 1)
    return int(v) if isinstance(v, (np.integer,)) else v


def risk_band(p: float) -> str:
    return "High" if p >= 0.15 else "Medium" if p >= 0.06 else "Low"


# ---------------------------------------------------------------------------
# Fairness lab
# ---------------------------------------------------------------------------
FAIR_BASE = ["performance", "years_since_promo", "training_hrs"]
FAIR_PROXIES = ["career_break", "overtime_hrs"]


def _fit_rate(promos: pd.DataFrame, feats: list[str], select_share: float):
    train = promos[promos.fy <= 2025]
    cur = promos[promos.fy == 2026].copy()
    Xtr = train[feats].astype(float).to_numpy()
    sc = StandardScaler().fit(Xtr)
    clf = LogisticRegression(max_iter=2000).fit(sc.transform(Xtr), train.promoted)
    cur["score"] = clf.predict_proba(sc.transform(cur[feats].astype(float).to_numpy()))[:, 1]
    k = int(len(cur) * select_share)
    cur["recommended"] = 0
    cur.loc[cur.nlargest(k, "score").index, "recommended"] = 1
    by = cur.groupby("gender").agg(rate=("recommended", "mean"), n=("recommended", "size"),
                                   perf=("performance", "mean"))
    rf, rm = float(by.loc["F", "rate"]), float(by.loc["M", "rate"])
    weights = dict(zip(feats, np.round(clf.coef_[0], 3).tolist()))
    return {
        "women_rate": round(rf * 100, 1), "men_rate": round(rm * 100, 1),
        "impact_ratio": round(rf / rm, 2) if rm > 0 else None,
        "passes_four_fifths": bool(rm > 0 and rf / rm >= 0.8),
        "women_n": int(by.loc["F", "n"]), "men_n": int(by.loc["M", "n"]),
        "weights": weights,
    }


def fairness_lab(promos: pd.DataFrame, select_share: float = 0.25):
    hist = promos[promos.fy <= 2025]
    h = hist.groupby("gender").agg(rate=("promoted", "mean"), perf=("performance", "mean"), n=("promoted", "size"))
    # high performers only (rating 4-5): equal merit, unequal outcome?
    hp = hist[hist.performance >= 4].groupby("gender").promoted.mean()
    proxies = hist.groupby("gender").agg(career_break=("career_break", "mean"), overtime=("overtime_hrs", "mean"))
    return {
        "history": {
            "women_rate": round(float(h.loc["F", "rate"]) * 100, 1),
            "men_rate": round(float(h.loc["M", "rate"]) * 100, 1),
            "women_perf": round(float(h.loc["F", "perf"]), 2),
            "men_perf": round(float(h.loc["M", "perf"]), 2),
            "women_hp_rate": round(float(hp.get("F", 0)) * 100, 1),
            "men_hp_rate": round(float(hp.get("M", 0)) * 100, 1),
            "women_career_break": round(float(proxies.loc["F", "career_break"]) * 100, 1),
            "men_career_break": round(float(proxies.loc["M", "career_break"]) * 100, 1),
            "women_overtime": round(float(proxies.loc["F", "overtime"]), 1),
            "men_overtime": round(float(proxies.loc["M", "overtime"]), 1),
        },
        "select_share": select_share,
        "models": [
            {"id": "with_gender", "name": "Model A - trained with gender",
             "features": FAIR_BASE + FAIR_PROXIES + ["is_female"],
             **_fit_rate(promos.assign(is_female=(promos.gender == "F").astype(int)),
                         FAIR_BASE + FAIR_PROXIES + ["is_female"], select_share)},
            {"id": "no_gender", "name": "Model B - gender column removed",
             "features": FAIR_BASE + FAIR_PROXIES,
             **_fit_rate(promos, FAIR_BASE + FAIR_PROXIES, select_share)},
            {"id": "merit_only", "name": "Model C - merit factors only (proxies removed)",
             "features": FAIR_BASE,
             **_fit_rate(promos, FAIR_BASE, select_share)},
        ],
    }
