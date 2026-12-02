import React, { useEffect, useRef, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine, BarChart, Bar } from 'recharts';
import { Target, Trophy, Zap, IndianRupee, BookOpen, Flag, Trash2, Send } from 'lucide-react';
import { Card, Loading, Slider, Toggle, Teach, api, readyColor, Badge, STATIC } from '../ui';
import type { Ctx } from '../ui';

const DEFAULT = { fresh_hires: 200, lateral_hires: 20, strategy: 'proportional', retention_level: 0, kt_coverage: 0,
  reskill_seats: 0, reemploy: 0, budget: 600, shock_poaching: false, shock_engine: false, shock_freeze: false };
const RET = ['None', 'Basic (₹4 cr/yr)', 'Strong (₹9 cr/yr)', 'Premium (₹16 cr/yr)'];

export default function Planner({ version }: Ctx) {
  const [lv, setLv] = useState<any>(DEFAULT);
  const [res, setRes] = useState<any>(null);
  const [team, setTeam] = useState('');
  const [board, setBoard] = useState<any[]>([]);
  const t = useRef<any>(null);
  const set = (k: string) => (v: any) => setLv({ ...lv, [k]: v });

  useEffect(() => {
    clearTimeout(t.current);
    t.current = setTimeout(() => api.post('/api/planner', lv).then(setRes), 120);
  }, [lv, version]);
  const loadBoard = () => api.get('/api/leaderboard').then(setBoard);
  useEffect(() => { loadBoard(); const i = setInterval(loadBoard, 5000); return () => clearInterval(i); }, []);

  const submit = async () => {
    if (!team.trim() || !res) return;
    await api.post('/api/leaderboard', { team: team.trim(), levers: lv, summary: res.summary });
    loadBoard();
  };
  const clear = async () => {
    if (STATIC) (await import('../static')).staticClearBoard();
    else await fetch('/api/leaderboard', { method: 'DELETE' });
    loadBoard();
  };

  const s = res?.summary;
  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl p-5">
        <h2 className="text-xl font-bold flex items-center gap-2"><Target className="h-6 w-6" />Mission Ramp-Up: keep the production programme staffed, FY27–FY31</h2>
        <p className="text-sm text-blue-100 mt-1">Demand for critical skills grows 4% a year. Retirements and resignations are forecast from the data and the attrition model.
          Pull the levers, survive the shocks, stay within the 5-year budget. Target: every critical skill at 85% or more of what the programme needs.</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="space-y-6">
          <Card title="Your levers" icon={Zap}>
            <div className="space-y-4">
              <Slider label="Fresh hires / year (trainees, apprentices)" value={lv.fresh_hires} min={0} max={800} step={10} onChange={set('fresh_hires')} hint="₹12 lakh/yr each · 40% productive in year 1" />
              <Slider label="Lateral hires / year (experienced)" value={lv.lateral_hires} min={0} max={300} step={5} onChange={set('lateral_hires')} hint="₹24 lakh/yr each · productive quickly" />
              <div>
                <p className="text-sm font-medium text-gray-700 mb-1">How to allocate hires across skills</p>
                <div className="grid grid-cols-2 gap-2">
                  {[['proportional', 'Same as today'], ['gap', 'AI: fill forecast gaps']].map(([k, l]) => (
                    <button key={k} onClick={() => set('strategy')(k)}
                      className={`text-sm rounded-lg py-2 border ${lv.strategy === k ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300'}`}>{l}</button>
                  ))}
                </div>
              </div>
              <Slider label="Retention package" value={lv.retention_level} min={0} max={3} onChange={set('retention_level')} fmt={(v: number) => RET[v]} hint="Cuts resignation risk by 15 / 30 / 42%" />
              <Slider label="Knowledge transfer: experts paired with successors" value={lv.kt_coverage} min={0} max={100} step={10} onChange={set('kt_coverage')} fmt={(v: number) => `${v}%`} hint="Juniors ramp up faster; expertise is not lost" />
              <Slider label="Reskilling seats / year (admin → technical)" value={lv.reskill_seats} min={0} max={300} step={10} onChange={set('reskill_seats')} hint="₹5 lakh each · productive from year 2" />
              <Slider label="Re-employ retirees as consultants / year" value={lv.reemploy} min={0} max={200} step={10} onChange={set('reemploy')} hint="2-year contracts in critical skills" />
              <Slider label="5-year budget" value={lv.budget} min={200} max={1500} step={50} onChange={set('budget')} fmt={(v: number) => `₹${v} cr`} />
            </div>
          </Card>
          <Card title="Shocks (trainer controls)" icon={Flag}>
            <div className="space-y-3">
              <Toggle label="Private aerospace poaching" checked={lv.shock_poaching} onChange={set('shock_poaching')} hint="Young engineers in high-demand skills resign 1.8× more" />
              <Toggle label="New engine programme from FY28" checked={lv.shock_engine} onChange={set('shock_engine')} hint="+20% demand in engines, avionics, design" />
              <Toggle label="Hiring freeze in FY28" checked={lv.shock_freeze} onChange={set('shock_freeze')} hint="No approvals for one year" />
            </div>
          </Card>
          <button onClick={() => setLv(DEFAULT)} className="text-sm text-blue-600 hover:underline">Reset to "business as usual"</button>
        </div>

        <div className="xl:col-span-2 space-y-6">
          {!res ? <Loading /> : (<>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl p-4 border shadow-sm"><p className="text-xs text-gray-500 uppercase">Mission score</p><p className="text-3xl font-bold text-purple-700">{s.score}</p></div>
              <div className="bg-white rounded-xl p-4 border shadow-sm"><p className="text-xs text-gray-500 uppercase">Critical readiness FY31</p><p className={`text-3xl font-bold ${s.final_critical_readiness >= 85 ? 'text-green-600' : 'text-red-600'}`}>{s.final_critical_readiness}%</p></div>
              <div className="bg-white rounded-xl p-4 border shadow-sm"><p className="text-xs text-gray-500 uppercase flex items-center gap-1"><IndianRupee className="h-3 w-3" />5-yr cost</p><p className={`text-3xl font-bold ${s.over_budget ? 'text-red-600' : 'text-gray-900'}`}>₹{s.total_cost} cr</p><p className="text-xs text-gray-500">budget ₹{s.budget} cr</p></div>
              <div className="bg-white rounded-xl p-4 border shadow-sm"><p className="text-xs text-gray-500 uppercase flex items-center gap-1"><BookOpen className="h-3 w-3" />Expertise lost</p><p className="text-3xl font-bold text-orange-600">{s.knowledge_lost}</p><p className="text-xs text-gray-500">experts retiring, no successor</p></div>
            </div>

            <Card title="Readiness: capability vs what the programme needs" icon={Target}>
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={res.years}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="fy" />
                  <YAxis domain={[40, 100]} unit="%" />
                  <Tooltip />
                  <Legend />
                  <ReferenceLine y={85} stroke="#10B981" strokeDasharray="6 4" label={{ value: 'target 85%', fill: '#059669', fontSize: 11 }} />
                  <Line type="monotone" dataKey="critical_readiness" stroke="#EF4444" strokeWidth={3} name="Critical skills" />
                  <Line type="monotone" dataKey="readiness" stroke="#3B82F6" strokeWidth={3} name="All skills" />
                </LineChart>
              </ResponsiveContainer>
            </Card>

            <Card title="Readiness by skill, year by year" icon={Flag}>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead><tr className="text-xs text-gray-500"><th className="text-left py-1">Skill</th>{res.years.map((y: any) => <th key={y.fy} className="px-1">{y.fy}</th>)}</tr></thead>
                  <tbody>{res.skills.map((r: any) => (
                    <tr key={r.skill}>
                      <td className="py-1 pr-2 whitespace-nowrap">{r.skill} {r.critical && <Badge tone="red">critical</Badge>}</td>
                      {r.readiness.map((v: number, i: number) => <td key={i} className="px-1 py-0.5"><div className={`rounded text-center text-xs py-1 font-medium ${readyColor(v)}`}>{Math.round(v)}%</div></td>)}
                    </tr>))}</tbody>
                </table>
              </div>
            </Card>

            <Card title="Yearly flow and cost" icon={IndianRupee}>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={res.years}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="fy" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="retirements" fill="#F59E0B" name="Retirements" />
                  <Bar dataKey="resignations" fill="#EF4444" name="Resignations" />
                  <Bar dataKey="hires" fill="#10B981" name="Hires" />
                  <Bar dataKey="cost" fill="#8B5CF6" name="Cost (₹ cr)" />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </>)}

          <Card title={STATIC ? 'Team leaderboard (saved in this browser)' : 'Team leaderboard'} icon={Trophy} right={<button onClick={clear} className="text-xs text-gray-400 hover:text-red-600 flex items-center gap-1"><Trash2 className="h-3 w-3" />clear</button>}>
            <div className="flex gap-2 mb-3">
              <input value={team} onChange={(e) => setTeam(e.target.value)} placeholder="Team name" className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm" />
              <button onClick={submit} className="bg-purple-600 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1 hover:bg-purple-700"><Send className="h-4 w-4" />Submit plan</button>
            </div>
            {board.length === 0 ? <p className="text-sm text-gray-500">No plans submitted yet.</p> : (
              <table className="min-w-full text-sm">
                <thead><tr className="text-xs text-gray-500 text-left"><th>#</th><th>Team</th><th>Score</th><th>Critical FY31</th><th>Cost</th><th>Expertise lost</th><th>Plan</th></tr></thead>
                <tbody>{board.map((b: any, i: number) => (
                  <tr key={b.team} className="border-t border-gray-100">
                    <td className="py-1.5 font-bold">{i === 0 ? '🏆' : i + 1}</td><td className="font-medium">{b.team}</td>
                    <td className="font-bold text-purple-700">{b.summary.score}</td><td>{b.summary.final_critical_readiness}%</td>
                    <td className={b.summary.over_budget ? 'text-red-600' : ''}>₹{b.summary.total_cost} cr</td><td>{b.summary.knowledge_lost}</td>
                    <td className="text-xs text-gray-500">F{b.levers.fresh_hires} L{b.levers.lateral_hires} R{b.levers.retention_level} KT{b.levers.kt_coverage}% RS{b.levers.reskill_seats} C{b.levers.reemploy} {b.levers.strategy === 'gap' ? 'AI' : ''}</td>
                  </tr>))}</tbody>
              </table>
            )}
          </Card>
          <Teach>Round 1: teams plan with no shocks. Round 2: switch on poaching. Round 3: add the engine programme and hiring freeze.
            The winning plans are rarely "hire more": retention, knowledge transfer and reskilling are cheaper per point of readiness.
            Then ask: which of these levers needs ministry/board approval, union consultation, or both?</Teach>
        </div>
      </div>
    </div>
  );
}
