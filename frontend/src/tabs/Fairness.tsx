import React, { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Scale, CheckCircle, XCircle, History, Brain } from 'lucide-react';
import { Card, Loading, useApi, Teach, Section, Slider } from '../ui';
import type { Ctx } from '../ui';

const FEAT: any = { performance: 'Performance', years_since_promo: 'Years waiting', training_hrs: 'Training hrs',
  career_break: 'Career break', overtime_hrs: 'Overtime hrs', is_female: 'Is female' };

export default function Fairness({ version }: Ctx) {
  const [share, setShare] = useState(25);
  const { data } = useApi(`/api/fairness?select_share=${share / 100}`, [version]);
  if (!data) return <Loading />;
  const h = data.history;
  const hist = [
    { group: 'All eligible', Women: h.women_rate, Men: h.men_rate },
    { group: 'High performers (rating 4-5)', Women: h.women_hp_rate, Men: h.men_hp_rate },
  ];
  return (
    <div className="space-y-8">
      <div className="bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-200 rounded-xl p-5">
        <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2"><Scale className="h-6 w-6 text-purple-600" />Can AI make promotions fairer, or does it copy the past?</h2>
        <p className="text-sm text-gray-700 mt-1">Management asks for an AI "promotion recommender" trained on five years of past promotion decisions (DPC outcomes).
          Let's look at that history first, then train three versions of the model.</p>
      </div>

      <Section n={1} title="The history the AI will learn from">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card title="Promotion rate of eligible staff, FY22-FY25" icon={History} className="lg:col-span-2">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={hist}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="group" />
                <YAxis unit="%" />
                <Tooltip formatter={(v: any) => `${v}%`} />
                <Legend />
                <Bar dataKey="Women" fill="#EC4899" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Men" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
          <Card title="Same merit, different outcome">
            <div className="space-y-3 text-sm">
              <div className="flex justify-between"><span>Avg performance rating, women</span><b>{h.women_perf}</b></div>
              <div className="flex justify-between"><span>Avg performance rating, men</span><b>{h.men_perf}</b></div>
              <hr />
              <p className="text-gray-600">Hidden "proxies" that travel with gender:</p>
              <div className="flex justify-between"><span>Had a career break</span><b>W {h.women_career_break}% · M {h.men_career_break}%</b></div>
              <div className="flex justify-between"><span>Avg overtime hrs/month</span><b>W {h.women_overtime} · M {h.men_overtime}</b></div>
            </div>
          </Card>
        </div>
      </Section>

      <Section n={2} title="Train the AI three ways and see who it recommends for FY26">
        <div className="max-w-md"><Slider label="Promotion slots (share of eligible staff)" value={share} min={10} max={50} step={5} fmt={(v: number) => `${v}%`} onChange={setShare} /></div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {data.models.map((m: any) => (
            <Card key={m.id} title={m.name} icon={Brain}>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={[{ g: 'Recommended', Women: m.women_rate, Men: m.men_rate }]}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="g" hide />
                  <YAxis unit="%" />
                  <Tooltip formatter={(v: any) => `${v}%`} />
                  <Legend />
                  <Bar dataKey="Women" fill="#EC4899" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Men" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
              <div className={`mt-2 rounded-lg p-3 flex items-center gap-2 ${m.passes_four_fifths ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
                {m.passes_four_fifths ? <CheckCircle className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
                <span className="text-sm">Impact ratio <b>{m.impact_ratio}</b>: {m.passes_four_fifths ? 'passes' : 'fails'} the four-fifths (0.8) test</span>
              </div>
              <p className="text-xs text-gray-500 mt-3 mb-1">What the model learned to reward (+) or penalise (−):</p>
              <div className="flex flex-wrap gap-1">
                {Object.entries(m.weights).map(([k, v]: any) => (
                  <span key={k} className={`text-xs px-2 py-0.5 rounded-full ${v >= 0 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                    {FEAT[k] || k} {v > 0 ? '+' : ''}{v}
                  </span>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </Section>

      <Section n={3} title="Discuss">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div className="bg-white border rounded-xl p-4"><b>Model A</b> learns the old bias directly: being female carries a negative weight.</div>
          <div className="bg-white border rounded-xl p-4"><b>Model B</b> has no gender column, yet still under-selects women, because career breaks and overtime act as stand-ins for gender. <em>"We removed gender" is not a defence.</em></div>
          <div className="bg-white border rounded-xl p-4"><b>Model C</b> uses only merit factors and passes. But someone had to <b>decide</b> what merit is, test the result, and keep testing it.</div>
        </div>
        <Teach>Go to Data Studio, switch the historical promotion bias off, then come back: all three models become fair. The algorithm did not change, only the history did.
          Ask: how would you audit a vendor's AI tool before your organisation buys it?</Teach>
      </Section>
    </div>
  );
}
