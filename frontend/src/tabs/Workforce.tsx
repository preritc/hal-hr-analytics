import React, { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';
import { Users, Clock, TrendingDown, Building2 } from 'lucide-react';
import { Card, Loading, useApi, Select, Teach, heat, Badge } from '../ui';
import type { Ctx } from '../ui';

const YEARS = ['FY27', 'FY28', 'FY29', 'FY30', 'FY31', 'FY32'];

function RateChart({ data, color, title }: any) {
  return (
    <div>
      <p className="text-sm font-medium text-gray-700 mb-1">{title}</p>
      <ResponsiveContainer width="100%" height={190}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="group" fontSize={11} />
          <YAxis fontSize={11} unit="%" />
          <Tooltip formatter={(v: any) => `${v}% / yr`} />
          <Bar dataKey="rate" fill={color} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function Workforce({ version, meta }: Ctx) {
  const [division, setDivision] = useState('All');
  const [cadre, setCadre] = useState('All');
  const q = `/api/workforce?division=${encodeURIComponent(division)}&cadre=${cadre}`;
  const { data } = useApi(q, [version]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-4 items-center bg-white p-3 rounded-xl border border-gray-100 shadow-sm">
        <Select label="Division" value={division} onChange={setDivision} options={['All', ...meta.divisions]} />
        <Select label="Cadre" value={cadre} onChange={setCadre} options={['All', 'Officer', 'Workman']} />
        {data && <span className="text-sm text-gray-500">{data.headcount.toLocaleString()} employees in view</span>}
      </div>
      {!data ? <Loading /> : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <Card title="Age pyramid" icon={Users} className="lg:col-span-2">
              <ResponsiveContainer width="100%" height={320}>
                <BarChart data={data.pyramid} layout="vertical" stackOffset="sign" margin={{ left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tickFormatter={(v) => Math.abs(v).toString()} />
                  <YAxis type="category" dataKey="band" width={50} />
                  <Tooltip formatter={(v: any) => Math.abs(v)} />
                  <Legend />
                  <ReferenceLine x={0} stroke="#9CA3AF" />
                  <Bar dataKey="men" fill="#3B82F6" stackId="a" name="Men" />
                  <Bar dataKey="women" fill="#EC4899" stackId="a" name="Women" />
                </BarChart>
              </ResponsiveContainer>
              <p className="text-xs text-gray-500">The 55–59 bulge retires within five years, and the bench behind it (ages 40–54) is far thinner: the legacy of past hiring freezes.</p>
            </Card>

            <Card title="Retirement cliff by skill (people retiring each year)" icon={Clock} className="lg:col-span-3">
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="text-xs text-gray-500 uppercase">
                      <th className="text-left py-2 pr-2">Skill</th><th className="px-2">Now</th>
                      {YEARS.map((y) => <th key={y} className="px-2">{y}</th>)}
                      <th className="px-2">Gone by FY32</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.cliff.map((r: any) => (
                      <tr key={r.skill} className="border-t border-gray-100">
                        <td className="py-1.5 pr-2 whitespace-nowrap">{r.skill} {r.critical && <Badge tone="red">critical</Badge>}</td>
                        <td className="text-center text-gray-500">{r.headcount}</td>
                        {YEARS.map((y) => (
                          <td key={y} className="text-center px-1">
                            <div className="rounded py-1" style={{ background: heat(r[y] / Math.max(r.headcount, 1), 0.12) }}>{r[y]}</div>
                          </td>
                        ))}
                        <td className="text-center font-semibold">{r.cum_pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-gray-500 mt-2">Darker = a larger share of that skill retires that year. Retirement age 60. This is a <b>certain</b> forecast: the only uncertainty is whether you act in time.</p>
            </Card>
          </div>

          <Card title="Who resigns? (5-year history, % per year)" icon={TrendingDown}>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <RateChart data={data.attrition.by_age} color="#EF4444" title="By age band" />
              <RateChart data={data.attrition.by_promo_wait} color="#F59E0B" title="By years since last promotion" />
              <RateChart data={data.attrition.by_engagement} color="#8B5CF6" title="By engagement score" />
            </div>
            <div className="mt-4"><Teach>This is <b>diagnostic</b> analytics: <em>why</em> people leave. Change the filter to Officers, then
              Workmen, and see how different the story is. The next tab turns these patterns into a <b>predictive</b> model.</Teach></div>
          </Card>

          <Card title="Division comparison" icon={Building2}>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead><tr className="text-xs text-gray-500 uppercase text-left">
                  <th className="py-2">Division</th><th>Headcount</th><th>Avg age</th><th>Engagement</th><th>Overtime hrs/mo</th><th>Women</th>
                </tr></thead>
                <tbody>
                  {data.by_division.sort((a: any, b: any) => a.engagement - b.engagement).map((d: any) => (
                    <tr key={d.division} className="border-t border-gray-100">
                      <td className="py-2 font-medium">{d.division}</td><td>{d.headcount}</td><td>{d.avg_age}</td>
                      <td><span className={d.engagement < 3.1 ? 'text-red-600 font-semibold' : ''}>{d.engagement}</span></td>
                      <td><span className={d.overtime > 24 ? 'text-orange-600 font-semibold' : ''}>{d.overtime}</span></td>
                      <td>{Math.round(d.women * 1000) / 10}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
