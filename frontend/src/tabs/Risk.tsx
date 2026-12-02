import React, { useEffect, useRef, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, ReferenceLine } from 'recharts';
import { ShieldAlert, Target, X, UserCheck, SlidersHorizontal, AlertCircle, MessageSquare } from 'lucide-react';
import { Card, Loading, useApi, Select, Teach, Badge, bandTone, api, Slider, AiTag } from '../ui';
import type { Ctx } from '../ui';

function Gauge({ value }: { value: number }) {
  const color = value >= 15 ? '#DC2626' : value >= 6 ? '#D97706' : '#059669';
  const w = Math.min(100, value * 2);
  return (
    <div>
      <div className="flex items-end gap-2"><span className="text-4xl font-bold" style={{ color }}>{value}%</span>
        <span className="text-sm text-gray-500 mb-1">chance of resigning in the next 12 months</span></div>
      <div className="w-full bg-gray-200 rounded-full h-3 mt-2"><div className="h-3 rounded-full transition-all duration-500" style={{ width: `${w}%`, background: color }} /></div>
      <div className="flex justify-between text-[10px] text-gray-400 mt-0.5"><span>0%</span><span>Medium ≥6%</span><span>High ≥15%</span><span>50%</span></div>
    </div>
  );
}

function EmployeePanel({ empId, onClose }: any) {
  const { data } = useApi(`/api/employee/${empId}`, [empId]);
  const [f, setF] = useState<any>(null);
  const [res, setRes] = useState<any>(null);
  const t = useRef<any>(null);
  useEffect(() => { if (data) { setF({ ...data.features }); setRes(null); } }, [data]);
  useEffect(() => {
    if (!f || !data) return;
    clearTimeout(t.current);
    t.current = setTimeout(() => api.post('/api/whatif', { emp_id: empId, changes: f }).then(setRes), 150);
  }, [f]);
  if (!data || !f) return <div className="fixed inset-y-0 right-0 w-full max-w-lg bg-white shadow-2xl z-50"><Loading /></div>;
  const p = data.profile;
  const cur = res || data;
  const changed = res && res.risk !== data.risk;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
      <div className="w-full max-w-lg bg-white h-full overflow-y-auto shadow-2xl p-6 space-y-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-start">
          <div>
            <h2 className="text-xl font-bold text-gray-900">{p.name}</h2>
            <p className="text-sm text-gray-500">{p.emp_id} · {p.cadre} grade {p.grade_num} · {p.skill}</p>
            <p className="text-sm text-gray-500">{p.division}, {p.location} · age {p.age} · {p.tenure} yrs service · {p.education}</p>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded"><X className="h-5 w-5" /></button>
        </div>

        <Gauge value={cur.risk} />
        {changed && <p className="text-sm text-blue-700 bg-blue-50 rounded p-2">What-if: risk moved from <b>{data.risk}%</b> to <b>{res.risk}%</b>.</p>}

        <div>
          <p className="text-sm font-semibold text-gray-800 mb-2 flex items-center gap-2">Why the model thinks so <AiTag>explainable AI</AiTag></p>
          <div className="space-y-1.5">
            {cur.reasons.length === 0 && <p className="text-sm text-gray-500">No strong risk factors.</p>}
            {cur.reasons.map((r: any) => (
              <div key={r.feature} className="flex items-center gap-2 text-sm">
                <div className="h-2 rounded bg-red-400" style={{ width: `${Math.min(120, r.impact * 60)}px` }} />
                <span className="text-gray-800">{r.phrase}</span><span className="text-gray-400">({r.label}: {String(r.value)})</span>
              </div>
            ))}
          </div>
        </div>

        <div className="border rounded-lg p-4 space-y-3 bg-gray-50">
          <p className="text-sm font-semibold text-gray-800 flex items-center gap-2"><SlidersHorizontal className="h-4 w-4" />What-if: which HR action would help?</p>
          <Slider label="Engagement score" value={f.engagement} min={1} max={5} step={0.1} onChange={(v: number) => setF({ ...f, engagement: v })} />
          <Slider label="Monthly overtime (hrs)" value={f.overtime_hrs} min={0} max={70} onChange={(v: number) => setF({ ...f, overtime_hrs: v })} />
          <Slider label="Years since last promotion" value={f.years_since_promo} min={0} max={12} onChange={(v: number) => setF({ ...f, years_since_promo: v })} />
          <Slider label="Training hours / year" value={f.training_hrs} min={0} max={120} onChange={(v: number) => setF({ ...f, training_hrs: v })} />
          <Slider label="Commute (km)" value={f.commute_km} min={1} max={75} onChange={(v: number) => setF({ ...f, commute_km: v })} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.has_mentor} onChange={(e) => setF({ ...f, has_mentor: e.target.checked })} />Assign a mentor</label>
          <button onClick={() => setF({ ...data.features })} className="text-xs text-blue-600 hover:underline">Reset to actual values</button>
        </div>

        {data.comments.length > 0 && (
          <div><p className="text-sm font-semibold text-gray-800 mb-1 flex items-center gap-2"><MessageSquare className="h-4 w-4" />Their survey comment</p>
            {data.comments.map((c: string, i: number) => <p key={i} className="text-sm italic text-gray-600 bg-gray-50 p-2 rounded">"{c}"</p>)}</div>
        )}

        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-800 flex gap-2">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>A risk score is a <b>prompt for a supportive conversation</b>, never a basis for denying promotion, training or transfers. The employee should not be labelled.</span>
        </div>
      </div>
    </div>
  );
}

export default function Risk({ version, meta }: Ctx) {
  const { data: model } = useApi('/api/risk/model', [version]);
  const [division, setDivision] = useState('All');
  const [skill, setSkill] = useState('All');
  const [band, setBand] = useState('All');
  const [sel, setSel] = useState<string | null>(null);
  const { data: list } = useApi(`/api/risk/employees?division=${encodeURIComponent(division)}&skill=${encodeURIComponent(skill)}&band=${band}&limit=60`, [version]);
  if (!model) return <Loading />;
  const m = model.metrics;
  const drivers = model.drivers.map((d: any) => ({ ...d, label: d.label }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card title="Model report card" icon={Target}>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-gray-600">Trained on</span><b>{m.train_years} ({m.train_rows.toLocaleString()} rows)</b></div>
            <div className="flex justify-between"><span className="text-gray-600">Tested on (unseen)</span><b>{m.test_year}</b></div>
            <div className="flex justify-between"><span className="text-gray-600">Accuracy score (AUC)</span><b>{m.auc}</b></div>
            <div className="bg-purple-50 rounded-lg p-3 text-purple-900">
              Of the <b>{m.top_n}</b> employees flagged as highest risk, <b>{m.top_n_hits}</b> actually resigned
              (<b>{m.lift}×</b> better than picking at random). The top 10% flagged contained <b>{m.top10_capture}%</b> of all leavers.
            </div>
            <p className="text-xs text-gray-500">So {m.top_n - m.top_n_hits} of the 100 "high risk" people <b>stayed</b>. A model can be useful and still be wrong about most individuals.</p>
          </div>
        </Card>

        <Card title="What drives resignation (learned by the model)" icon={ShieldAlert} className="lg:col-span-2">
          <ResponsiveContainer width="100%" height={340}>
            <BarChart data={drivers} layout="vertical" margin={{ left: 60 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" fontSize={11} />
              <YAxis type="category" dataKey="label" width={170} fontSize={12} interval={0} />
              <Tooltip formatter={(v: any) => [v, 'weight']} />
              <ReferenceLine x={0} stroke="#6B7280" />
              <Bar dataKey="weight">
                {drivers.map((d: any, i: number) => <Cell key={i} fill={d.weight > 0 ? '#EF4444' : '#10B981'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <p className="text-xs text-gray-500">Red pushes risk up, green pulls it down. Logistic regression: simple enough to explain to a union representative or an auditor.</p>
        </Card>
      </div>

      <Card title={`Employees by predicted risk · about ${model.expected_leavers} resignations expected next year`} icon={UserCheck}
        right={<div className="flex gap-2">{['High', 'Medium', 'Low'].map((b) => <Badge key={b} tone={bandTone(b)}>{b}: {model.bands[b] || 0}</Badge>)}</div>}>
        <div className="flex flex-wrap gap-4 mb-4">
          <Select label="Division" value={division} onChange={setDivision} options={['All', ...meta.divisions]} />
          <Select label="Skill" value={skill} onChange={setSkill} options={['All', ...meta.skills]} />
          <Select label="Risk band" value={band} onChange={setBand} options={['All', 'High', 'Medium', 'Low']} />
        </div>
        {!list ? <Loading /> : (
          <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 sticky top-0">
                <tr className="text-xs font-medium text-gray-500 uppercase text-left">
                  <th className="px-3 py-2">Employee</th><th className="px-3 py-2">Skill / Division</th><th className="px-3 py-2">Age</th>
                  <th className="px-3 py-2">Risk</th><th className="px-3 py-2">Top reasons</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {list.rows.map((r: any) => (
                  <tr key={r.emp_id} className="hover:bg-blue-50 cursor-pointer" onClick={() => setSel(r.emp_id)}>
                    <td className="px-3 py-2"><div className="font-medium text-gray-900">{r.name}</div><div className="text-xs text-gray-500">{r.emp_id} · {r.cadre}</div></td>
                    <td className="px-3 py-2"><div>{r.skill}</div><div className="text-xs text-gray-500">{r.division}</div></td>
                    <td className="px-3 py-2">{r.age}</td>
                    <td className="px-3 py-2"><Badge tone={bandTone(r.band)}>{r.risk}%</Badge></td>
                    <td className="px-3 py-2"><div className="flex flex-wrap gap-1">{r.reasons.map((x: string) => <Badge key={x} tone="gray">{x}</Badge>)}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-gray-500 mt-2">Showing {list.rows.length} of {list.total}. Click a row to open the profile and try "what-if" HR actions.</p>
          </div>
        )}
      </Card>
      <Teach>Exercise: open the top employee and find the <b>cheapest</b> intervention that brings them below 6%. Then debate: who should
        see this list? Should the employee be told? What happens if it leaks?</Teach>
      {sel && <EmployeePanel empId={sel} onClose={() => setSel(null)} />}
    </div>
  );
}
