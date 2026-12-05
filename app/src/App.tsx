import { useEffect, useState } from 'react';
import type { HazardCategory } from '@iskra/core';
import { mesh } from './api/index.ts';
import { prefs } from './prefs.ts';
import { Consent } from './screens/Consent.tsx';
import { Home } from './screens/Home.tsx';
import { Nearby } from './screens/Nearby.tsx';
import { Report, Reported } from './screens/Report.tsx';
import { Sos } from './screens/Sos.tsx';

export type Screen =
  | { name: 'consent' }
  | { name: 'home'; notice?: string }
  | { name: 'sos'; id: string }
  | { name: 'report' }
  | { name: 'nearby' }
  | { name: 'reported'; id: string; category: HazardCategory }
  | { name: 'todo'; title: string };
export type Nav = (s: Screen) => void;

export function App() {
  const [screen, setScreen] = useState<Screen>(() => (prefs.get('onboarded') ? { name: 'home' } : { name: 'consent' }));

  useEffect(() => {
    if (screen.name !== 'consent') void mesh.start();
  }, [screen.name === 'consent']);

  switch (screen.name) {
    case 'consent':
      return (
        <Consent
          onDone={() => {
            prefs.set('onboarded', '1');
            setScreen({ name: 'home' });
          }}
        />
      );
    case 'home':
      return <Home nav={setScreen} notice={screen.notice} />;
    case 'sos':
      return <Sos id={screen.id} nav={setScreen} />;
    case 'nearby':
      return <Nearby nav={setScreen} />;
    case 'report':
      return <Report nav={setScreen} />;
    case 'reported':
      return <Reported id={screen.id} category={screen.category} nav={setScreen} />;
    case 'todo':
      return (
        <main className="screen">
          <h1>{screen.title}</h1>
          <p>Ten ekran jeszcze powstaje.</p>
          <button className="btn" onClick={() => setScreen({ name: 'home' })}>
            ← Wróć
          </button>
        </main>
      );
  }
}
