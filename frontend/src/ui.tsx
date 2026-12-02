// Shared UI pieces + API helpers
import React, { useEffect, useState } from 'react';
import { Brain, Info, Loader2 } from 'lucide-react';

export const STATIC = !!import.meta.env.VITE_STATIC;
const demo = () => import('./static');

export const api = {
  get: async (url: string) => {
    if (STATIC) return (await demo()).staticGet(url);
    const r = await fetch(url);
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  post: async (url: string, body: any) => {
    if (STATIC) return (await demo()).staticPost(url, body);
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
};

export function useApi<T = any>(url: string | null, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!url) return;
    let live = true;
    setLoading(true);
    api.get(url)
      .then((d) => live && (setData(d), setError(null)))
      .catch((e) => live && setError(String(e)))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, ...deps]);
  return { data, error, loading };
}

export const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#06B6D4', '#EC4899', '#84CC16'];

export const Card = ({ title, icon: Icon, children, right, className = '' }: any) => (
  <div className={`bg-white p-5 rounded-xl shadow-sm border border-gray-100 ${className}`}>
    {(title || right) && (
      <div className="flex items-center justify-between mb-4 gap-3">
        <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
          {Icon && <Icon className="h-5 w-5 text-blue-600" />}
          {title}
        </h3>
        {right}
      </div>
    )}
    {children}
  </div>
);

export const Kpi = ({ label, value, sub, icon: Icon, tone = 'blue' }: any) => {
  const tones: any = { blue: 'text-blue-600 bg-blue-50', green: 'text-green-600 bg-green-50', orange: 'text-orange-600 bg-orange-50',
    red: 'text-red-600 bg-red-50', purple: 'text-purple-600 bg-purple-50', gray: 'text-gray-600 bg-gray-100' };
  return (
    <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4">
      {Icon && <div className={`p-3 rounded-lg ${tones[tone]}`}><Icon className="h-6 w-6" /></div>}
      <div>
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</p>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        {sub && <p className="text-xs text-gray-500 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
};

export const Teach = ({ children, title = 'Trainer note' }: any) => (
  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-900 flex gap-2">
    <Info className="h-4 w-4 mt-0.5 shrink-0" />
    <div><span className="font-semibold">{title}: </span>{children}</div>
  </div>
);

export const AiTag = ({ children = 'AI' }: any) => (
  <span className="inline-flex items-center gap-1 text-xs font-medium text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">
    <Brain className="h-3 w-3" />{children}
  </span>
);

export const Loading = () => (
  <div className="flex items-center justify-center py-20 text-gray-400"><Loader2 className="h-6 w-6 animate-spin mr-2" />Crunching numbers…</div>
);

export const Select = ({ label, value, onChange, options }: any) => (
  <label className="text-sm text-gray-600 flex items-center gap-2">
    {label}
    <select value={value} onChange={(e) => onChange(e.target.value)}
      className="border border-gray-300 rounded-md px-2 py-1.5 text-sm bg-white text-gray-900">
      {options.map((o: string) => <option key={o} value={o}>{o}</option>)}
    </select>
  </label>
);

export const Slider = ({ label, value, min, max, step = 1, onChange, fmt = (v: any) => v, hint }: any) => (
  <div>
    <div className="flex justify-between text-sm">
      <span className="text-gray-700 font-medium">{label}</span>
      <span className="text-blue-700 font-semibold">{fmt(value)}</span>
    </div>
    <input type="range" min={min} max={max} step={step} value={value}
      onChange={(e) => onChange(Number(e.target.value))} className="w-full" />
    {hint && <p className="text-xs text-gray-500 -mt-1">{hint}</p>}
  </div>
);

export const Toggle = ({ label, checked, onChange, hint }: any) => (
  <label className="flex items-start gap-3 cursor-pointer select-none">
    <button type="button" onClick={() => onChange(!checked)}
      className={`mt-0.5 relative inline-flex h-5 w-9 shrink-0 rounded-full transition ${checked ? 'bg-red-500' : 'bg-gray-300'}`}>
      <span className={`inline-block h-4 w-4 bg-white rounded-full shadow transform transition mt-0.5 ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
    </button>
    <span><span className="text-sm font-medium text-gray-800">{label}</span>{hint && <span className="block text-xs text-gray-500">{hint}</span>}</span>
  </label>
);

export const pct = (v: number) => `${v}%`;

export const heat = (v: number, max: number, hue = 'red') => {
  const a = Math.min(1, v / (max || 1));
  if (hue === 'green') return `rgba(16,185,129,${0.1 + a * 0.8})`;
  return `rgba(239,68,68,${0.06 + a * 0.85})`;
};

export const readyColor = (v: number) =>
  v >= 95 ? 'bg-green-500 text-white' : v >= 85 ? 'bg-green-200 text-green-900' : v >= 75 ? 'bg-amber-200 text-amber-900' : v >= 60 ? 'bg-orange-400 text-white' : 'bg-red-600 text-white';

export const Badge = ({ tone = 'gray', children }: any) => {
  const t: any = { red: 'bg-red-100 text-red-800', amber: 'bg-amber-100 text-amber-800', green: 'bg-green-100 text-green-800',
    blue: 'bg-blue-100 text-blue-800', gray: 'bg-gray-100 text-gray-700', purple: 'bg-purple-100 text-purple-800' };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${t[tone]}`}>{children}</span>;
};

export const bandTone = (b: string) => (b === 'High' ? 'red' : b === 'Medium' ? 'amber' : 'green');

export const Section = ({ n, title, children }: any) => (
  <div className="space-y-3">
    <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
      <span className="bg-blue-600 text-white rounded-full h-7 w-7 flex items-center justify-center text-sm">{n}</span>{title}
    </h2>
    {children}
  </div>
);

export type Ctx = { version: number; meta: any; onRegenerated: () => void };
export const Empty = ({ children }: any) => <p className="text-sm text-gray-500 italic">{children}</p>;
export const Frag = React.Fragment;
