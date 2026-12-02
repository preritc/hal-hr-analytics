import json, sys, numpy as np, pandas as pd
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fastapi.testclient import TestClient
import main, analytics as an
from generator import SKILLS, DIVISIONS, Scenario
from models import FEATURES, fairness_lab
import voice as vc
c = TestClient(main.app)
main.build(Scenario())
S = main.STATE
out = {}
out['meta'] = c.get('/api/meta').json()
out['overview'] = c.get('/api/overview').json()
out['risk_model'] = c.get('/api/risk/model').json()
out['workforce'] = {}
for d in ['All'] + list(DIVISIONS):
    for k in ['All', 'Officer', 'Workman']:
        out['workforce'][f'{d}|{k}'] = c.get('/api/workforce', params={'division': d, 'cadre': k}).json()
out['voice'] = {d: c.get('/api/voice', params={'division': d}).json() for d in ['All'] + list(DIVISIONS)}
out['fairness'] = {'1': {}, '0': {}}
for sh in range(10, 55, 5):
    out['fairness']['1'][str(sh)] = main._clean(fairness_lab(S['promotions'], sh / 100))
# bias-free history
main.build(Scenario(promotion_bias=0))
for sh in range(10, 55, 5):
    out['fairness']['0'][str(sh)] = main._clean(fairness_lab(main.STATE['promotions'], sh / 100))
main.build(Scenario())
S = main.STATE
m = S['model']
out['model'] = {'features': list(FEATURES), 'labels': {k: list(v) for k, v in FEATURES.items()},
                'mean': m.scaler.mean_.tolist(), 'scale': m.scaler.scale_.tolist(),
                'coef': m.clf.coef_[0].tolist(), 'intercept': float(m.clf.intercept_[0])}
a = an.active(S['employees'])
cols = ['emp_id','name','gender','age','tenure','skill','division','location','cadre','grade_num','education','performance',
        'engagement','overtime_hrs','commute_km','has_mentor','training_hrs','years_since_promo','retire_fy','critical_skill',
        'is_exec','high_demand','risk']
emps = a[cols].copy()
emps['retire_fy'] = emps['retire_fy'].astype(int)
emps['risk'] = emps['risk'].round(5)
out['employees'] = {'cols': cols, 'rows': json.loads(emps.to_json(orient='values'))}
cm = S['voice'].groupby('emp_id').text.apply(list).to_dict()
out['comments'] = {k: v for k, v in cm.items() if k in set(emps.emp_id)}
out['skills'] = {s: list(v) for s, v in SKILLS.items()}
out['themes'] = vc.THEME_KEYWORDS; out['neg'] = vc.NEG; out['pos'] = vc.POS
# downloads: small CSVs only
out['csv'] = {'recruitment_funnel': S['funnel'].to_csv(index=False),
              'employee_comments': S['voice'].drop(columns=['true_theme']).to_csv(index=False)}
# reference planner results for JS parity tests
import planner as pl
refs = []
for kw in [dict(), dict(strategy='gap', retention_level=2, kt_coverage=80, reskill_seats=100, reemploy=60, fresh_hires=300),
           dict(shock_poaching=True, shock_engine=True, shock_freeze=True, lateral_hires=60)]:
    refs.append({'levers': kw, 'summary': c.post('/api/planner', json=kw).json()['summary']})
json.dump(refs, open('/tmp/planner_refs.json', 'w'))
# reference explain for parity
e0 = a.sort_values('risk', ascending=False).iloc[[0]]
json.dump({'emp_id': e0.emp_id.iloc[0], 'risk': c.get(f'/api/employee/{e0.emp_id.iloc[0]}').json()['risk'],
           'reasons': [r['phrase'] for r in m.explain(e0, 4)]}, open('/tmp/explain_ref.json', 'w'))
s = json.dumps(main._clean(out), separators=(',', ':'))
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'frontend', 'src', 'static-data.json'), 'w').write(s)
print(len(s) / 1e6, 'MB', len(emps), 'employees')
