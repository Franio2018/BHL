import { useEffect, useState } from 'react';
import { mesh } from './api/index.ts';
import { prefs } from './prefs.ts';
import { Consent } from './screens/Consent.tsx';
import { Home } from './screens/Home.tsx';

export type Screen = { name: 'consent' } | { name: 'home' } | { name: 'todo'; title: string };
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
      return <Home nav={setScreen} />;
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
