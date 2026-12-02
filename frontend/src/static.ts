// Browser-only "backend" for the hosted demo build (VITE_STATIC=1).
// Precomputed results for the default company + JavaScript ports of the
// interactive parts (risk model what-if, comment classifier, workforce planner).
import D from './static-data.json';

const data: any = D;
const COLS: string[] = data.employees.cols;
const EMP: any[] = data.employees.rows.map((r: any[]) => Object.fromEntries(COLS.map((c, i) => [c, r[i]])));
const BY_ID: Record<string, any> = Object.fromEntries(EMP.map((e) => [e.emp_id, e]));
const SK: Record<string, any[]> = data.skills;   // skill: [share, critical, high_demand, shift, exec_share]
const SKILLS = Object.keys(SK);
const M = data.model;
export let fairnessBias = '1';
export const setFairnessBias = (b: string) => { fairnessBias = b; };

// ---------------- risk model ----------------
const num = (v: any) => (typeof v === 'boolean' ? (v ? 1 : 0) : Number(v));
function zs(e: any) { return M.features.map((f: string, i: number) => (num(e[f]) - M.mean[i]) / M.scale[i]); }
function proba(e: any) {
  const z = zs(e);
  const s = z.reduce((a: number, v: number, i: number) => a + v * M.coef[i], M.intercept);
  return 1 / (1 + Math.exp(-s));
}
const band = (p: number) => (p >= 0.15 ? 'High' : p >= 0.06 ? 'Medium' : 'Low');
const fmt = (v: any) => (typeof v === 'boolean' ? (v ? 'Yes' : 'No') : typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 10) / 10 : v);
function explain(e: any, k = 3) {
  const z = zs(e);
  const contrib = z.map((v: number, i: number) => v * M.coef[i]);
  const order = contrib.map((_: any, i: number) => i).sort((a: number, b: number) => contrib[b] - contrib[a]).slice(0, k);
  return order.filter((i: number) => contrib[i] > 0.05).map((i: number) => {
    const f = M.features[i]; const [label, hi, lo] = M.labels[f];
    return { feature: f, label, phrase: z[i] > 0 ? hi : lo, value: fmt(e[f]), impact: Math.round(contrib[i] * 100) / 100 };
  });
}
function payload(e: any) {
  const p = proba(e);
  return { risk: Math.round(p * 1000) / 10, band: band(p), reasons: explain(e, 4),
    features: Object.fromEntries(M.features.map((f: string) => [f, e[f]])) };
}

// ---------------- comment classifier ----------------
function classify(text: string) {
  const t = text.toLowerCase();
  const scores: any = {}; const hits: any = {};
  for (const [th, kws] of Object.entries<string[]>(data.themes)) {
    hits[th] = kws.filter((k) => t.includes(k)); scores[th] = hits[th].length;
  }
  const best = Object.keys(scores).reduce((a, b) => (scores[b] > scores[a] ? b : a));
  const theme = scores[best] > 0 ? best : 'Unclassified';
  const count = (w: string) => t.split(w).length - 1;
  const s = data.pos.reduce((a: number, w: string) => a + count(w), 0) - data.neg.reduce((a: number, w: string) => a + count(w), 0);
  return { theme, matched: hits[theme] || [], sentiment: s > 0 ? 'Positive' : s < 0 ? 'Negative' : 'Neutral' };
}

// ---------------- workforce planner (port of planner.py) ----------------
const YEARS = [2027, 2028, 2029, 2030, 2031];
const SURPLUS = ['Finance & Admin', 'Human Resources', 'Materials & Supply Chain', 'Production Planning'];
const RET: Record<number, [number, number]> = { 0: [1, 0], 1: [0.85, 4], 2: [0.7, 9], 3: [0.58, 16] };
const RAMP: any = { 0: 0.4, 1: 0.7 }; const RAMP_KT: any = { 0: 0.55, 1: 0.85 };
const bincount = (idx: number[], w: number[], n: number) => { const o = new Array(n).fill(0); idx.forEach((k, i) => { o[k] += w[i]; }); return o; };

function demandPath(engine: boolean) {
  const base: any = Object.fromEntries(SKILLS.map((s) => [s, 0]));
  EMP.forEach((e) => { base[e.skill] += 1; });
  const out: any = {};
  YEARS.forEach((fy, i) => {
    const d: any = {};
    for (const s of SKILLS) {
      const hc = base[s]; const crit = SK[s][1];
      const growth = crit ? 0.04 : SURPLUS.includes(s) ? 0 : 0.015;
      let v = hc * 1.06 * Math.pow(1 + growth, i + 1);
      if (SURPLUS.includes(s)) v = hc * Math.pow(0.97, i + 1);
      if (engine && fy >= 2028 && ['Engines & Propulsion', 'Avionics & Electrical', 'Design Engineering'].includes(s)) v *= 1.2;
      d[s] = v;
    }
    out[fy] = d;
  });
  return out;
}

function planner(lv: any) {
  const S = SKILLS.length; const sidx: any = Object.fromEntries(SKILLS.map((s, i) => [s, i]));
  const sk = EMP.map((e) => sidx[e.skill]);
  const retire = EMP.map((e) => e.retire_fy);
  const expert = EMP.map((e) => e.tenure >= 20 && e.critical_skill);
  const hdOff = EMP.map((e) => e.high_demand && e.is_exec);
  const tenure0 = EMP.map((e) => e.tenure);
  const risk = EMP.map((e) => e.risk);
  const [rmult, rcost] = RET[lv.retention_level];
  let p = risk.map((r) => r * rmult);
  if (lv.shock_poaching) p = p.map((v, i) => (hdOff[i] ? Math.min(v * 1.8, 0.9) : v));
  let w = new Array(EMP.length).fill(1);
  let yrate = SKILLS.map((_, i) => {
    const ys = EMP.filter((e, j) => sk[j] === i && e.age < 30).map((e) => e.risk);
    return (ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : 0.03) * rmult;
  });
  if (lv.shock_poaching) yrate = yrate.map((v, i) => (SK[SKILLS[i]][2] ? Math.min(v * 1.8, 0.9) : v));
  const demand = demandPath(lv.shock_engine);
  const cohorts: any[] = []; const consultants: any[] = [];
  const yearsOut: any[] = []; const skillOut: any = Object.fromEntries(SKILLS.map((s) => [s, []]));
  const kt = lv.kt_coverage / 100; let total = 0; let klTotal = 0;
  const crit = SKILLS.map((s) => !!SK[s][1]);
  const hireable = SKILLS.map((s) => (SURPLUS.includes(s) ? 0 : 1));

  YEARS.forEach((fy, yi) => {
    const retiring = retire.map((r) => r === fy);
    const retN = bincount(sk, w.map((v, i) => (retiring[i] ? v : 0)), S);
    const expRet = w.reduce((a, v, i) => a + (retiring[i] && expert[i] ? v : 0), 0);
    w = w.map((v, i) => (retiring[i] ? 0 : v));
    const res = w.map((v, i) => v * p[i]);
    const resN = bincount(sk, res, S);
    w = w.map((v, i) => v - res[i]);
    const prod = tenure0.map((t) => { const ten = t + yi + 1; return ten >= 3 ? 1 : ten === 2 ? 0.85 : 0.7; });
    const cap = bincount(sk, w.map((v, i) => v * prod[i]), S);
    for (const c of cohorts) c.n *= 1 - yrate[c.skill] * (c.kind === 'lateral' ? 0.8 : 1);
    const supply = cap.slice(); cohorts.forEach((c) => { supply[c.skill] += c.n; });
    const dvec = SKILLS.map((s) => demand[fy][s]);
    const gap = dvec.map((d, i) => Math.max(0, d - supply[i]));
    const freeze = lv.shock_freeze && fy === 2028;
    const F = freeze ? 0 : lv.fresh_hires; const L = freeze ? 0 : lv.lateral_hires;
    let share: number[];
    const gh = gap.map((g, i) => g * hireable[i]); const ghs = gh.reduce((a, b) => a + b, 0);
    if (lv.strategy === 'gap' && gap.reduce((a, b) => a + b, 0) > 0) {
      const hs = hireable.reduce((a, b) => a + b, 0);
      share = ghs > 0 ? gh.map((v) => v / ghs) : hireable.map((v) => v / hs);
    } else {
      const base = bincount(sk, sk.map(() => 1), S).map((v, i) => v * hireable[i]); const bs = base.reduce((a, b) => a + b, 0);
      share = base.map((v) => v / bs);
    }
    for (let i = 0; i < S; i++) {
      if (F * share[i] > 0) cohorts.push({ skill: i, n: F * share[i], year: fy, kind: 'fresh', kt });
      if (L * share[i] > 0) cohorts.push({ skill: i, n: L * share[i], year: fy, kind: 'lateral', kt });
    }
    let R = lv.reskill_seats;
    if (R > 0) {
      const si = SURPLUS.map((s) => sidx[s]);
      const sur = si.map((i) => Math.max(0, cap[i] - demand[fy][SKILLS[i]]));
      const ss = sur.reduce((a, b) => a + b, 0);
      R = Math.min(R, ss);
      if (R > 0) {
        si.forEach((i, j) => {
          const take = (sur[j] / ss) * R;
          const tot = w.reduce((a, v, k) => a + (sk[k] === i ? v : 0), 0);
          if (tot > 0) w = w.map((v, k) => (sk[k] === i ? v * (1 - take / tot) : v));
        });
        const tgt = ghs > 0 ? gh.map((v) => v / ghs) : share;
        for (let i = 0; i < S; i++) if (tgt[i] > 0) cohorts.push({ skill: i, n: R * tgt[i], year: fy, kind: 'reskill', kt: 0 });
      }
    }
    if (lv.reemploy > 0) {
      const gc = gap.map((g, i) => g * (crit[i] ? 1 : 0)); const gcs = gc.reduce((a, b) => a + b, 0);
      const nc = crit.filter(Boolean).length;
      const tgt = gcs > 0 ? gc.map((v) => v / gcs) : crit.map((c) => (c ? 1 / nc : 0));
      for (let i = 0; i < S; i++) if (tgt[i] > 0) consultants.push([i, lv.reemploy * tgt[i], fy + 1]);
    }
    for (const c of cohorts) {
      const ay = fy - c.year; let f: number;
      if (c.kind === 'fresh') f = c.kt * (RAMP_KT[ay] ?? 1) + (1 - c.kt) * (RAMP[ay] ?? 1);
      else if (c.kind === 'lateral') f = ay === 0 ? 0.85 : 1;
      else f = ay === 0 ? 0 : 0.8;
      cap[c.skill] += c.n * f;
    }
    for (const [i, n, until] of consultants) if (fy <= until) cap[i] += n * 0.6;
    const readiness = cap.map((v, i) => Math.min(v / Math.max(dvec[i], 1), 1));
    const mn = cap.map((v, i) => Math.min(v, dvec[i]));
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    const overall = sum(mn) / sum(dvec);
    const critReady = sum(mn.filter((_, i) => crit[i])) / sum(dvec.filter((_, i) => crit[i]));
    const kl = expRet * (1 - kt); klTotal += kl;
    const nF = sum(cohorts.filter((c) => c.kind === 'fresh').map((c) => c.n));
    const nL = sum(cohorts.filter((c) => c.kind === 'lateral').map((c) => c.n));
    const nC = sum(consultants.filter((c) => fy <= c[2]).map((c) => c[1]));
    const cost = nF * 0.12 + nL * 0.24 + R * 0.05 + nC * 0.1 + rcost + expRet * kt * 0.03;
    total += cost;
    const hc = sum(w) + sum(cohorts.map((c) => c.n));
    const r1 = (v: number) => Math.round(v * 10) / 10;
    yearsOut.push({ fy: `FY${fy % 100}`, readiness: r1(overall * 100), critical_readiness: r1(critReady * 100), headcount: Math.round(hc),
      retirements: Math.round(sum(retN)), resignations: Math.round(sum(resN)), hires: freeze ? 0 : lv.fresh_hires + lv.lateral_hires,
      cost: r1(cost), knowledge_lost: Math.round(kl), demand: Math.round(sum(dvec)), capability: Math.round(sum(cap)) });
    SKILLS.forEach((s, i) => skillOut[s].push(r1(readiness[i] * 100)));
  });
  const expertTotal = expert.filter(Boolean).length || 1;
  const over = Math.max(0, total - lv.budget) / Math.max(lv.budget, 1);
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const score = 0.6 * mean(yearsOut.map((y) => y.critical_readiness)) + 0.4 * mean(yearsOut.map((y) => y.readiness)) - 40 * over - (10 * klTotal) / expertTotal;
  const fin = yearsOut[yearsOut.length - 1];
  return { levers: lv, years: yearsOut, skills: SKILLS.map((s) => ({ skill: s, critical: !!SK[s][1], readiness: skillOut[s] })),
    summary: { score: Math.round(score * 10) / 10, final_readiness: fin.readiness, final_critical_readiness: fin.critical_readiness,
      total_cost: Math.round(total), avg_cost: Math.round((total / 5) * 10) / 10, budget: lv.budget, over_budget: total > lv.budget,
      knowledge_lost: Math.round(klTotal), red_flags: SKILLS.filter((s) => SK[s][1] && Math.min(...skillOut[s]) < 85) } };
}

// ---------------- leaderboard (this browser only) ----------------
const LB_KEY = 'hal-hr-lab-leaderboard';
const lbLoad = () => { try { return JSON.parse(localStorage.getItem(LB_KEY) || '{}'); } catch { return {}; } };
const lbSave = (o: any) => { try { localStorage.setItem(LB_KEY, JSON.stringify(o)); } catch { /* storage unavailable */ } };
let LB: any = lbLoad();
const lbList = () => Object.values(LB).sort((a: any, b: any) => b.summary.score - a.summary.score);

// ---------------- router ----------------
export function staticGet(url: string): any {
  const u = new URL(url, 'http://x');
  const q = (k: string, d = 'All') => u.searchParams.get(k) || d;
  const path = u.pathname;
  if (path === '/api/meta') return { ...data.meta, static: true };
  if (path === '/api/overview') return data.overview;
  if (path === '/api/workforce') return data.workforce[`${q('division')}|${q('cadre')}`];
  if (path === '/api/risk/model') return data.risk_model;
  if (path === '/api/risk/employees') {
    let a = EMP.filter((e) => (q('division') === 'All' || e.division === q('division')) && (q('skill') === 'All' || e.skill === q('skill'))
      && (q('cadre') === 'All' || e.cadre === q('cadre'))).sort((x, y) => y.risk - x.risk);
    if (q('band') !== 'All') a = a.filter((e) => band(e.risk) === q('band'));
    const lim = Number(q('limit', '50'));
    return { total: a.length, rows: a.slice(0, lim).map((e) => ({ emp_id: e.emp_id, name: e.name, age: e.age, gender: e.gender, skill: e.skill,
      division: e.division, cadre: e.cadre, risk: Math.round(e.risk * 1000) / 10, band: band(e.risk), reasons: explain(e).map((r: any) => r.phrase) })) };
  }
  if (path.startsWith('/api/employee/')) {
    const e = BY_ID[path.split('/').pop() as string];
    const keys = ['emp_id', 'name', 'gender', 'age', 'tenure', 'skill', 'division', 'location', 'cadre', 'grade_num', 'education', 'performance',
      'engagement', 'overtime_hrs', 'commute_km', 'has_mentor', 'training_hrs', 'years_since_promo', 'retire_fy', 'critical_skill'];
    return { profile: Object.fromEntries(keys.map((k) => [k, e[k]])), ...payload(e), comments: data.comments[e.emp_id] || [] };
  }
  if (path === '/api/fairness') {
    const sh = Math.round(Number(q('select_share', '0.25')) * 100);
    return data.fairness[fairnessBias][String(sh)];
  }
  if (path === '/api/voice') return data.voice[q('division')];
  if (path === '/api/leaderboard') return lbList();
  throw new Error('not available in demo: ' + path);
}

export function staticPost(url: string, body: any): any {
  if (url === '/api/whatif') return payload({ ...BY_ID[body.emp_id], ...body.changes });
  if (url === '/api/voice/classify') return classify(body.text);
  if (url === '/api/planner') return planner(body);
  if (url === '/api/leaderboard') { LB[body.team.slice(0, 40)] = { team: body.team.slice(0, 40), levers: body.levers, summary: body.summary }; lbSave(LB); return lbList(); }
  throw new Error('not available in demo: ' + url);
}
export function staticClearBoard() { LB = {}; lbSave(LB); }
export const staticCsv: Record<string, string> = data.csv;
// test hooks
export const _test = { planner, proba, explain, BY_ID };
