"""
HR AI Lab - FastAPI backend.

Run:   python main.py            (serves API + dashboard on http://localhost:8000)
Docs:  http://localhost:8000/docs (interactive API explorer - good for showing 'what an API is')
"""
from __future__ import annotations

import io
import os
from dataclasses import asdict, fields
from pathlib import Path
from threading import Lock

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import analytics as an
import planner as pl
import voice as vc
from generator import DIVISIONS, SKILLS, Scenario, generate
from models import FEATURES, AttritionModel, fairness_lab, risk_band

app = FastAPI(title="HR AI Lab API", version="1.0",
              description="Synthetic workforce analytics for a fictional aerospace PSU. No real data.")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

STATE: dict = {}
LOCK = Lock()


def build(sc: Scenario):
    d = generate(sc)
    emp = d["employees"]
    model = AttritionModel(d["panel"])
    act = emp[emp.status == "Active"].copy()
    act["risk"] = model.predict_proba(act)
    emp["risk"] = np.nan
    emp.loc[act.index, "risk"] = act["risk"]
    vs = vc.summarise(d["voice"])
    with LOCK:
        STATE.clear()
        STATE.update(d)
        STATE["employees"] = emp
        STATE["model"] = model
        STATE["voice_summary"] = vs
        STATE["fairness"] = fairness_lab(d["promotions"])


build(Scenario())


def _act(division=None, skill=None, cadre=None):
    return an.apply_filters(an.active(STATE["employees"]), division, skill, cadre)


def _clean(obj):
    """Make numpy / pandas values JSON-safe."""
    if isinstance(obj, dict):
        return {k: _clean(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_clean(v) for v in obj]
    if isinstance(obj, (np.integer,)):
        return int(obj)
    if isinstance(obj, (np.floating,)):
        return None if np.isnan(obj) else float(obj)
    if isinstance(obj, np.bool_):
        return bool(obj)
    if obj is pd.NA or (isinstance(obj, float) and np.isnan(obj)):
        return None
    return obj


# ---------------------------------------------------------------------------
# Meta & data generation
# ---------------------------------------------------------------------------
@app.get("/api/meta")
def meta():
    return _clean({"company": "Vayu Aerospace Ltd (fictional)", "snapshot": "31 Mar 2026",
                   "divisions": list(DIVISIONS), "skills": list(SKILLS),
                   "critical_skills": [s for s in SKILLS if SKILLS[s][1]],
                   "scenario": STATE["scenario"].as_dict(),
                   "rows": {"employees": len(STATE["employees"]), "panel": len(STATE["panel"]),
                            "promotions": len(STATE["promotions"]), "voice": len(STATE["voice"])}})


class ScenarioIn(BaseModel):
    n_employees: int = 6000
    seed: int = 42
    poaching: float = 1.0
    promotion_bias: float = 1.0
    hiring_level: float = 0.6


@app.post("/api/generate")
def regenerate(s: ScenarioIn):
    if not 500 <= s.n_employees <= 30000:
        raise HTTPException(400, "n_employees must be between 500 and 30000")
    build(Scenario(**s.model_dump()))
    return meta()


@app.get("/api/download/{name}")
def download(name: str):
    tables = {"employees": STATE["employees"], "exits": STATE["employees"][STATE["employees"].status == "Exited"],
              "promotions_history": STATE["promotions"], "employee_comments": STATE["voice"],
              "recruitment_funnel": STATE["funnel"]}
    if name not in tables:
        raise HTTPException(404, f"choose one of {list(tables)}")
    df = tables[name].drop(columns=[c for c in ["idx", "true_theme"] if c in tables[name].columns])
    buf = io.StringIO()
    df.to_csv(buf, index=False)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": f"attachment; filename=vayu_{name}.csv"})


# ---------------------------------------------------------------------------
# Overview
# ---------------------------------------------------------------------------
@app.get("/api/overview")
def overview():
    emp, panel = STATE["employees"], STATE["panel"]
    return _clean({"kpis": an.kpis(emp, panel), "trend": an.headcount_trend(emp),
                   "insights": an.insights(emp, panel, STATE["model"], STATE["voice_summary"]),
                   "funnel": STATE["funnel"].to_dict("records")})


# ---------------------------------------------------------------------------
# Workforce
# ---------------------------------------------------------------------------
@app.get("/api/workforce")
def workforce(division: str = "All", cadre: str = "All"):
    a = _act(division, None, cadre)
    by_div = (a.groupby("division").agg(headcount=("emp_id", "size"), avg_age=("age", "mean"),
                                         engagement=("engagement", "mean"), overtime=("overtime_hrs", "mean"),
                                         women=("women", "mean"))
              .round(2).reset_index().to_dict("records"))
    return _clean({"headcount": len(a), "pyramid": an.age_pyramid(a), "cliff": an.retirement_cliff(a),
                   "by_division": by_div, "attrition": an.attrition_breakdown(
                       an.apply_filters(STATE["panel"], division, None, cadre), STATE["employees"])})


# ---------------------------------------------------------------------------
# Attrition risk (AI)
# ---------------------------------------------------------------------------
@app.get("/api/risk/model")
def risk_model():
    m = STATE["model"]
    a = an.active(STATE["employees"])
    bands = a.risk.apply(risk_band).value_counts().to_dict()
    return _clean({"metrics": m.metrics, "drivers": m.drivers(), "bands": bands,
                   "expected_leavers": round(float(a.risk.sum()))})


@app.get("/api/risk/employees")
def risk_employees(division: str = "All", skill: str = "All", cadre: str = "All",
                   band: str = "All", limit: int = Query(50, le=500)):
    a = _act(division, skill, cadre).sort_values("risk", ascending=False)
    if band != "All":
        a = a[a.risk.apply(risk_band) == band]
    m = STATE["model"]
    out = []
    for _, r in a.head(limit).iterrows():
        out.append({"emp_id": r.emp_id, "name": r["name"], "age": r.age, "gender": r.gender, "skill": r.skill,
                    "division": r.division, "cadre": r.cadre, "risk": round(float(r.risk) * 100, 1),
                    "band": risk_band(r.risk), "reasons": [x["phrase"] for x in m.explain(a.loc[[r.name]])]})
    return _clean({"total": len(a), "rows": out})


def _employee_payload(r: pd.DataFrame):
    m = STATE["model"]
    p = float(m.predict_proba(r)[0])
    row = r.iloc[0]
    return {"risk": round(p * 100, 1), "band": risk_band(p), "reasons": m.explain(r, k=4),
            "features": {k: (bool(row[k]) if isinstance(row[k], (bool, np.bool_)) else row[k]) for k in FEATURES}}


@app.get("/api/employee/{emp_id}")
def employee(emp_id: str):
    e = STATE["employees"]
    r = e[e.emp_id == emp_id]
    if r.empty:
        raise HTTPException(404, "not found")
    row = r.iloc[0]
    profile = {k: row[k] for k in ["emp_id", "name", "gender", "age", "tenure", "skill", "division", "location",
                                    "cadre", "grade_num", "education", "performance", "engagement", "overtime_hrs",
                                    "commute_km", "has_mentor", "training_hrs", "years_since_promo", "retire_fy",
                                    "critical_skill"]}
    comments = STATE["voice"][STATE["voice"].emp_id == emp_id].text.tolist()
    return _clean({"profile": profile, **_employee_payload(r), "comments": comments})


class WhatIf(BaseModel):
    emp_id: str
    changes: dict


@app.post("/api/whatif")
def whatif(w: WhatIf):
    e = STATE["employees"]
    r = e[e.emp_id == w.emp_id].copy()
    if r.empty:
        raise HTTPException(404, "not found")
    for k, v in w.changes.items():
        if k in FEATURES:
            r[k] = v
    return _clean(_employee_payload(r))


# ---------------------------------------------------------------------------
# Fairness lab
# ---------------------------------------------------------------------------
@app.get("/api/fairness")
def fairness(select_share: float = 0.25):
    if abs(select_share - STATE["fairness"]["select_share"]) > 1e-6:
        return _clean(fairness_lab(STATE["promotions"], select_share))
    return _clean(STATE["fairness"])


# ---------------------------------------------------------------------------
# Employee voice
# ---------------------------------------------------------------------------
@app.get("/api/voice")
def voice(division: str = "All"):
    return _clean(vc.summarise(STATE["voice"], division))


class Comment(BaseModel):
    text: str


@app.post("/api/voice/classify")
def classify(c: Comment):
    return vc.classify(c.text)


# ---------------------------------------------------------------------------
# Workforce planner
# ---------------------------------------------------------------------------
class LeversIn(BaseModel):
    fresh_hires: int = 200
    lateral_hires: int = 20
    strategy: str = "proportional"
    retention_level: int = 0
    kt_coverage: int = 0
    reskill_seats: int = 0
    reemploy: int = 0
    budget: float = 600.0
    shock_poaching: bool = False
    shock_engine: bool = False
    shock_freeze: bool = False


@app.post("/api/planner")
def planner(l: LeversIn):
    a = an.active(STATE["employees"])
    return _clean(pl.run(a, a.risk.to_numpy(), pl.Levers(**l.model_dump())))


LEADERBOARD: dict = {}


class Entry(BaseModel):
    team: str
    levers: dict
    summary: dict


@app.get("/api/leaderboard")
def leaderboard():
    return sorted(LEADERBOARD.values(), key=lambda e: -e["summary"]["score"])


@app.post("/api/leaderboard")
def submit(e: Entry):
    LEADERBOARD[e.team[:40]] = {"team": e.team[:40], "levers": e.levers, "summary": e.summary}
    return leaderboard()


@app.delete("/api/leaderboard")
def clear_board():
    LEADERBOARD.clear()
    return []


# ---------------------------------------------------------------------------
# Frontend (built React app)
# ---------------------------------------------------------------------------
DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        f = DIST / path
        return FileResponse(f if path and f.is_file() else DIST / "index.html")


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    print(f"\n  HR AI Lab running ->  http://localhost:{port}\n  API docs         ->  http://localhost:{port}/docs\n")
    uvicorn.run(app, host="0.0.0.0", port=port)
