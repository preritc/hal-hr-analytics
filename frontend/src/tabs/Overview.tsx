import React, { useState } from 'react';
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, BarChart } from 'recharts';
import { Users, UserMinus, Clock, Heart, AlertTriangle, UserPlus, Brain, Zap, ChevronDown, GraduationCap } from 'lucide-react';
import { Card, Kpi, Loading, useApi, Teach } from '../ui';
import type { Ctx } from '../ui';

const TONE: any = {
  risk: 'from-red-50 to-orange-50 border-red-200 text-red-700',
  watch: 'from-amber-50 to-yellow-50 border-amber-200 text-amber-700',
  lesson: 'from-green-50 to-emerald-50 border-green-200 text-green-700',
  model: 'from-purple-50 to-blue-50 border-purple-200 text-purple-700',
};

function Insight({ ins, i }: any) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`bg-gradient-to-r p-4 rounded-lg border ${TONE[ins.type]}`}>
      <div className="flex items-start gap-3">
        <Brain className="h-5 w-5 mt-0.5 shrink-0" />
        <div className="flex-1">
          <p className="text-sm font-semibold text-gray-900">{ins.title}</p>
          <p className="text-sm text-gray-700 mt-1">{ins.text}</p>
          <button onClick={() => setOpen(!open)} className="flex items-center mt-2 text-xs font-medium hover:underline">
            <Zap className="h-3 w-3 mr-1" />Insight #{i + 1} · How do we know?
            <ChevronDown className={`h-3 w-3 ml-1 transition ${open ? 'rotate-180' : ''}`} />
          </button>
          {open && <p className="text-xs text-gray-600 mt-1 bg-white/70 rounded p-2">{ins.how}</p>}
        </div>
      </div>
    </div>
  );
}

export default function Overview({ version }: Ctx) {
  const { data } = useApi('/api/overview', [version]);
  if (!data) return <Loading />;
  const k = data.kpis;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <Kpi label="Headcount" value={k.headcount.toLocaleString()} sub={`${k.officers} officers · ${k.workmen} workmen`} icon={Users} />
        <Kpi label="Resignation rate" value={`${k.resignation_rate}%`} sub="last financial year" icon={UserMinus} tone="red" />
        <Kpi label="Retiring in 5 yrs" value={k.retiring_5y.toLocaleString()} sub={`${k.retiring_5y_pct}% of workforce`} icon={Clock} tone="orange" />
        <Kpi label="…in critical skills" value={k.critical_retiring_5y.toLocaleString()} sub="flight test, composites, engines…" icon={AlertTriangle} tone="red" />
        <Kpi label="Avg engagement" value={`${k.avg_engagement}/5`} sub={`avg age ${k.avg_age}`} icon={Heart} tone="purple" />
        <Kpi label="Women" value={`${k.women_pct}%`} sub={`${k.hires_last_fy} hires last FY`} icon={UserPlus} tone="green" />
      </div>

      <Card title="AI-generated insights (computed from the data)" icon={Brain}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.insights.map((ins: any, i: number) => <Insight key={i} ins={ins} i={i} />)}
        </div>
        <div className="mt-4">
          <Teach>Unlike typical "AI insight" widgets, every card here is calculated live from the dataset. Click
            "How do we know?" and ask the room: <em>would you act on this? What else would you check first?</em> Card 3 shows how a raw
            number can mislead until you compare similar people.</Teach>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Five years of workforce flow" icon={Users}>
          <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={data.trend}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="fy" />
              <YAxis yAxisId="l" />
              <YAxis yAxisId="r" orientation="right" domain={['auto', 'auto']} />
              <Tooltip />
              <Legend />
              <Bar yAxisId="l" dataKey="retirements" stackId="out" fill="#F59E0B" name="Retirements" />
              <Bar yAxisId="l" dataKey="resignations" stackId="out" fill="#EF4444" name="Resignations" />
              <Bar yAxisId="l" dataKey="hires" fill="#10B981" name="Hires" />
              <Line yAxisId="r" type="monotone" dataKey="headcount" stroke="#3B82F6" strokeWidth={3} name="Headcount (right)" />
            </ComposedChart>
          </ResponsiveContainer>
          <p className="text-xs text-gray-500 mt-2">Exits outnumber hires every year, so the workforce keeps shrinking while workload grows.</p>
        </Card>

        <Card title="Officer recruitment funnel" icon={GraduationCap}>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={data.funnel}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="fy" />
              <YAxis scale="log" domain={[10, 'auto']} allowDataOverflow />
              <Tooltip />
              <Legend />
              <Bar dataKey="Applications" fill="#93C5FD" />
              <Bar dataKey="Written test qualified" fill="#60A5FA" />
              <Bar dataKey="Interviewed" fill="#3B82F6" />
              <Bar dataKey="Offers" fill="#1D4ED8" />
              <Bar dataKey="Joined" fill="#10B981" />
            </BarChart>
          </ResponsiveContainer>
          <p className="text-xs text-gray-500 mt-2">Log scale. Ask: where in this funnel could AI help (scheduling, FAQs, drafting) and where must it never decide?</p>
        </Card>
      </div>
    </div>
  );
}
