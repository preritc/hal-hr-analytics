import React, { useEffect, useState } from 'react';
import { Users, TrendingUp, ShieldAlert, Scale, MessageSquare, Target, Database, Brain, Plane } from 'lucide-react';
import { api, STATIC } from './ui';
import Overview from './tabs/Overview';
import Workforce from './tabs/Workforce';
import Risk from './tabs/Risk';
import Fairness from './tabs/Fairness';
import Voice from './tabs/Voice';
import Planner from './tabs/Planner';
import DataStudio from './tabs/DataStudio';

const TABS = [
  { id: 'overview', name: 'Overview', icon: TrendingUp, C: Overview },
  { id: 'workforce', name: 'Workforce', icon: Users, C: Workforce },
  { id: 'risk', name: 'Attrition Risk', icon: ShieldAlert, C: Risk },
  { id: 'fairness', name: 'Fairness Lab', icon: Scale, C: Fairness },
  { id: 'voice', name: 'Employee Voice', icon: MessageSquare, C: Voice },
  { id: 'planner', name: 'Workforce Planner', icon: Target, C: Planner },
  { id: 'data', name: 'Data Studio', icon: Database, C: DataStudio },
];

export default function App() {
  const [tab, setTab] = useState(() => (location.hash.slice(1) || 'overview'));
  const [meta, setMeta] = useState<any>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => { api.get('/api/meta').then(setMeta); }, [version]);
  useEffect(() => { location.hash = tab; }, [tab]);

  const Active = TABS.find((t) => t.id === tab)?.C || Overview;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-between items-center py-4 gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 p-2 rounded-lg"><Plane className="h-6 w-6 text-white" /></div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">HR AI Lab</h1>
              <p className="text-sm text-gray-500">
                {meta ? `${meta.company} · workforce snapshot ${meta.snapshot}` : 'Loading…'}
              </p>
            </div>
          </div>
          <div className="hidden md:flex items-center gap-2 bg-gradient-to-r from-purple-100 to-blue-100 px-4 py-2 rounded-lg">
            <Brain className="h-5 w-5 text-purple-600" />
            <span className="text-sm font-medium text-purple-800">{STATIC ? 'Demo · runs in your browser · synthetic data' : 'Synthetic data · Python + AI models'}</span>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-4">
        <div className="border-b border-gray-200 overflow-x-auto">
          <nav className="-mb-px flex gap-6 min-w-max">
            {TABS.map(({ id, name, icon: Icon }) => (
              <button key={id} onClick={() => setTab(id)}
                className={`flex items-center gap-2 py-2 px-1 border-b-2 font-medium text-sm ${tab === id
                  ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}>
                <Icon className="h-4 w-4" /><span>{name}</span>
              </button>
            ))}
          </nav>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {meta && <Active version={version} meta={meta} onRegenerated={() => setVersion((v) => v + 1)} />}
      </main>

      <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8 text-xs text-gray-400">
        All people, divisions and numbers are computer-generated for training. No real employee or company data is used.
      </footer>
    </div>
  );
}
