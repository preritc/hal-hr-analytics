import React, { useEffect, useState } from 'react';
import { Database, Download, RefreshCw, Eye, EyeOff, Code } from 'lucide-react';
import { Card, Slider, Teach, api, STATIC } from '../ui';
import type { Ctx } from '../ui';

const FILES = [
  ['employees', 'All employees (current + exited) with model risk score'],
  ['exits', 'Exit records: resignations and superannuation'],
  ['promotions_history', 'Every eligible employee-year and whether they were promoted'],
  ['employee_comments', '1,500 free-text survey comments'],
  ['recruitment_funnel', 'Officer recruitment funnel by year'],
];

const RULES = [
  ['Resignation', 'Higher for: age under 30, officers in high-demand skills (scaled by "poaching"), low engagement, 5+ years without promotion, high overtime, long commute. Lower for: having a mentor, more training, workman cadre (job security). Gender has NO effect.'],
  ['Retirement', 'Everyone retires at 60. Critical shop-floor skills (Flight Test, Composites, Structures) have older workforces.'],
  ['Promotion (history)', 'Driven by performance and years waiting, plus a deliberate historical bias: women penalised directly, and indirectly via career breaks and lower overtime. Controlled by the "promotion bias" slider.'],
  ['Hiring', 'Each year the company replaces only a share of exits ("hiring level"), mostly fresh graduates.'],
  ['Comments', 'Themes depend on the person (e.g. high overtime → workload comments). 18% are written in Hinglish or without obvious keywords, to trip up simple AI.'],
];

function DemoStudio({ onRegenerated }: any) {
  const [bias, setBias] = useState('1');
  useEffect(() => { import('../static').then((m) => setBias(m.fairnessBias)); }, []);
  const [show, setShow] = useState(false);
  const pick = async (b: string) => { (await import('../static')).setFairnessBias(b); setBias(b); onRegenerated(); };
  const [copied, setCopied] = useState('');
  const dl = async (k: string) => {
    const csv = (await import('../static')).staticCsv[k];
    try { await navigator.clipboard.writeText(csv); setCopied(k); } catch { setCopied('fail'); }
  };
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Rewrite history: promotion bias" icon={RefreshCw}>
          <p className="text-sm text-gray-700 mb-3">Switch the historical promotion bias off, then go back to the <b>Fairness Lab</b> tab. The models retrain on a fair history.</p>
          <div className="grid grid-cols-2 gap-2">
            {[['1', 'Biased history (as recorded)'], ['0', 'No historical bias']].map(([k, l]) => (
              <button key={k} onClick={() => pick(k)} className={`text-sm rounded-lg py-2.5 border ${bias === k ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300'}`}>{l}</button>
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-3">This is the browser demo. The full Python version also lets you regenerate the whole company (size, poaching, hiring level) and retrains every model live.</p>
        </Card>
        <Card title="Copy sample data (CSV)" icon={Download}>
          <div className="space-y-2">
            {[['employee_comments', '1,500 free-text survey comments'], ['recruitment_funnel', 'Officer recruitment funnel by year']].map(([k, d]) => (
              <button key={k} onClick={() => dl(k)} className="w-full text-left flex items-center justify-between p-3 rounded-lg border hover:bg-blue-50 hover:border-blue-300">
                <div><p className="text-sm font-medium text-gray-900">vayu_{k}.csv</p><p className="text-xs text-gray-500">{d}</p></div>
                <span className="text-xs font-medium text-blue-600">{copied === k ? 'Copied ✓' : 'Copy'}</span>
              </button>
            ))}
            {copied === 'fail' && <p className="text-xs text-red-600">Your browser blocked the clipboard. Use the full Python version to download files.</p>}
          </div>
          <p className="text-xs text-gray-500 mt-2">Copies the CSV text: paste it into Excel or an AI assistant.</p>
          <div className="mt-4"><Teach>Paste some comments into an AI assistant and compare its themes with the Employee Voice tab. Safe, because nothing here is real.</Teach></div>
        </Card>
      </div>
      <Card title="The hidden rules (reveal at the end)" icon={Database}
        right={<button onClick={() => setShow(!show)} className="text-sm text-blue-600 flex items-center gap-1">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}{show ? 'Hide' : 'Reveal'}</button>}>
        {show ? <div className="space-y-3">{RULES.map(([k, v]) => <div key={k} className="text-sm"><b className="text-gray-900">{k}:</b> <span className="text-gray-700">{v}</span></div>)}</div>
          : <p className="text-sm text-gray-500">Because the data is synthetic, we know the true cause-and-effect rules. Reveal them after participants have formed their own conclusions.</p>}
      </Card>
    </div>
  );
}

export default function DataStudio({ meta, onRegenerated }: Ctx) {
  if (STATIC) return <DemoStudio onRegenerated={onRegenerated} />;
  return <FullStudio meta={meta} onRegenerated={onRegenerated} />;
}

function FullStudio({ meta, onRegenerated }: any) {
  const [sc, setSc] = useState<any>(meta.scenario);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const set = (k: string) => (v: any) => setSc({ ...sc, [k]: v });
  const regen = async () => { setBusy(true); try { await api.post('/api/generate', sc); onRegenerated(); } finally { setBusy(false); } };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Generate a new company" icon={RefreshCw}>
          <div className="space-y-4">
            <Slider label="Starting headcount" value={sc.n_employees} min={1000} max={25000} step={500} onChange={set('n_employees')} fmt={(v: number) => v.toLocaleString()} />
            <Slider label="Random seed (same seed = same company)" value={sc.seed} min={1} max={999} onChange={set('seed')} />
            <Slider label="Private-sector poaching intensity" value={sc.poaching} min={0} max={3} step={0.25} onChange={set('poaching')} fmt={(v: number) => `${v}×`} />
            <Slider label="Historical promotion bias against women" value={sc.promotion_bias} min={0} max={2} step={0.25} onChange={set('promotion_bias')} fmt={(v: number) => v === 0 ? 'none' : `${v}×`} />
            <Slider label="Hiring level (share of exits replaced)" value={sc.hiring_level} min={0.2} max={1.4} step={0.1} onChange={set('hiring_level')} fmt={(v: number) => `${Math.round(v * 100)}%`} />
            <button onClick={regen} disabled={busy} className="w-full bg-blue-600 text-white rounded-lg py-2.5 font-medium hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2">
              <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />{busy ? 'Generating data and retraining models…' : 'Generate data & retrain all models'}
            </button>
            <p className="text-xs text-gray-500">Currently: {meta.rows.employees.toLocaleString()} employee records, {meta.rows.panel.toLocaleString()} employee-years of history.</p>
          </div>
        </Card>

        <Card title="Download the data (CSV, opens in Excel)" icon={Download}>
          <div className="space-y-2">
            {FILES.map(([k, d]) => (
              <a key={k} href={`/api/download/${k}`} className="flex items-center justify-between p-3 rounded-lg border hover:bg-blue-50 hover:border-blue-300">
                <div><p className="text-sm font-medium text-gray-900">vayu_{k}.csv</p><p className="text-xs text-gray-500">{d}</p></div>
                <Download className="h-4 w-4 text-blue-600" />
              </a>
            ))}
          </div>
          <div className="mt-4"><Teach>Give these files to participants for a pivot-table exercise in Excel, or to paste into an AI assistant.
            It's safe because nothing is real, which is the habit to build before touching real HR data.</Teach></div>
        </Card>
      </div>

      <Card title="The hidden rules (reveal at the end)" icon={Database}
        right={<button onClick={() => setShow(!show)} className="text-sm text-blue-600 flex items-center gap-1">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}{show ? 'Hide' : 'Reveal'}</button>}>
        {show ? (
          <div className="space-y-3">
            {RULES.map(([k, v]) => <div key={k} className="text-sm"><b className="text-gray-900">{k}:</b> <span className="text-gray-700">{v}</span></div>)}
            <Teach>Compare these true rules with what the Attrition Risk model "learned". What did it get right? What can a model never know
              (a sick parent, a marriage, a job offer)? In real life, nobody gives you the rules.</Teach>
          </div>
        ) : <p className="text-sm text-gray-500">Because the data is synthetic, we know the true cause-and-effect rules. Reveal them after participants have
          formed their own conclusions.</p>}
      </Card>

      <Card title="For the technically curious" icon={Code}>
        <p className="text-sm text-gray-700">Everything on screen comes from a Python backend (FastAPI + pandas + scikit-learn). Open <a href="/docs" target="_blank" className="text-blue-600 underline">/docs</a> to see
          and call the API directly: the same way an HRMS or SAP system would plug into an AI service.</p>
      </Card>
    </div>
  );
}
