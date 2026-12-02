import React, { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { MessageSquare, Wand2, AlertTriangle, Table } from 'lucide-react';
import { Card, Loading, useApi, Select, Teach, Badge, api, COLORS, heat } from '../ui';
import type { Ctx } from '../ui';

const EXAMPLES = [
  'My manager never gives feedback and overtime is too much',
  'Kaam ka bojh bahut zyada hai, staff kam hai.',
  'The new manager has really improved things in our section.',
  'When the senior technicians retire, nobody will know how to repair the old gearboxes.',
];

export default function Voice({ version, meta }: Ctx) {
  const [division, setDivision] = useState('All');
  const { data } = useApi(`/api/voice?division=${encodeURIComponent(division)}`, [version]);
  const [text, setText] = useState('');
  const [res, setRes] = useState<any>(null);
  const run = (t: string) => { setText(t); api.post('/api/voice/classify', { text: t }).then(setRes); };

  if (!data) return <Loading />;
  const misses = data.misses || [];
  const themesCols = ['Workload & Overtime', 'Career & Promotion', 'Pay & Benefits', 'Manager & Recognition', 'Positive'];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-4 items-center bg-white p-3 rounded-xl border border-gray-100 shadow-sm">
        <Select label="Division" value={division} onChange={setDivision} options={['All', ...meta.divisions]} />
        <span className="text-sm text-gray-500">{data.total} free-text survey comments</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card title="What are employees talking about?" icon={MessageSquare} className="lg:col-span-2">
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={data.themes} layout="vertical" margin={{ left: 40 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" unit="%" />
              <YAxis type="category" dataKey="theme" width={160} fontSize={12} />
              <Tooltip formatter={(v: any, n: any, p: any) => [`${v}% (${p.payload.count} comments, ${p.payload.negative_pct}% negative)`, 'share']} />
              <Bar dataKey="share" radius={[0, 4, 4, 0]}>
                {data.themes.map((t: any, i: number) => <Cell key={i} fill={t.theme === 'Unclassified' ? '#9CA3AF' : t.theme === 'Positive' ? '#10B981' : COLORS[i % COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card title="How accurate is the classifier?" icon={AlertTriangle}>
          <p className="text-5xl font-bold text-gray-900">{data.accuracy}%</p>
          <p className="text-sm text-gray-600 mt-1">of comments got the right theme (we know the truth because the data is synthetic).</p>
          <p className="text-sm text-gray-600 mt-3">This is a simple <b>keyword</b> model. It misses Hinglish, sarcasm and comments with no obvious keywords. Those are exactly the cases where a GenAI model (LLM) does better, but it needs a secure deployment.</p>
          <div className="mt-3 text-xs text-gray-500">Sentiment: {Object.entries(data.sentiment || {}).map(([k, v]: any) => `${k} ${v}`).join(' · ')}</div>
        </Card>
      </div>

      <Card title="Try it live: type any comment" icon={Wand2}>
        <div className="flex gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && run(text)}
            placeholder="Type a comment an employee might write…" className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          <button onClick={() => run(text)} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700">Classify</button>
        </div>
        <div className="flex flex-wrap gap-2 mt-2">
          {EXAMPLES.map((e) => <button key={e} onClick={() => run(e)} className="text-xs bg-gray-100 hover:bg-gray-200 rounded-full px-3 py-1 text-gray-700">{e}</button>)}
        </div>
        {res && (
          <div className="mt-4 p-4 rounded-lg bg-blue-50 border border-blue-200 text-sm flex flex-wrap gap-4 items-center">
            <span>Theme: <b>{res.theme}</b></span>
            <span>Sentiment: <Badge tone={res.sentiment === 'Negative' ? 'red' : res.sentiment === 'Positive' ? 'green' : 'gray'}>{res.sentiment}</Badge></span>
            <span className="text-gray-600">Because it found: {res.matched.length ? res.matched.map((m: string) => <code key={m} className="bg-white px-1 mx-0.5 rounded">{m}</code>) : <i>no keywords</i>}</span>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Theme heat-map by division (% of comments)" icon={Table}>
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead><tr className="text-gray-500"><th className="text-left py-1">Division</th>{themesCols.map((t) => <th key={t} className="px-1">{t.split(' ')[0]}</th>)}</tr></thead>
              <tbody>{data.by_division.map((d: any) => (
                <tr key={d.division} className="border-t border-gray-100">
                  <td className="py-1.5 pr-2 whitespace-nowrap">{d.division}</td>
                  {themesCols.map((t) => <td key={t} className="text-center px-1"><div className="rounded py-1" style={{ background: heat(d[t], 30, t === 'Positive' ? 'green' : 'red') }}>{d[t]}</div></td>)}
                </tr>))}</tbody>
            </table>
          </div>
        </Card>
        <Card title="Where the AI got it wrong (sample)" icon={AlertTriangle}>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {misses.length === 0 && <p className="text-sm text-gray-500">No misses in this sample. Try another division.</p>}
            {misses.map((s: any, i: number) => (
              <div key={i} className="text-sm border-l-4 border-red-300 pl-3 py-1">
                <p className="italic text-gray-700">"{s.text}"</p>
                <p className="text-xs text-gray-500">AI said <b>{s.theme}</b> · actually <b>{s.true_theme}</b></p>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <Teach>Paste 20 of these comments (from the CSV in Data Studio, never real ones) into an LLM and compare its themes with this keyword model.
        Then ask: could we ever send real grievances to a public AI tool? What would a safe, in-house setup need?</Teach>
    </div>
  );
}
