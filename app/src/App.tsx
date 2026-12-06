import { useEffect, useState, type ReactNode } from 'react';
import type { HazardCategory } from '@iskra/core';
import { mesh, trustedNodes, watchGps } from './api/index.ts';
import { seedEvents } from './api/seed.ts';
import { myReports, phoneIncidents, phoneSituation } from './situation.ts';
import { resumeSos } from './vigil.ts';
import { AssignAlert } from './components/AssignAlert.tsx';
import { LocationFollowUp } from './components/LocationFollowUp.tsx';
import { VigilGuard } from './components/Vigil.tsx';
import { prefs } from './prefs.ts';
import { Consent } from './screens/Consent.tsx';
import { Diagnostics } from './screens/Diagnostics.tsx';
import { Home } from './screens/Home.tsx';
import { Mine } from './screens/Mine.tsx';
import { Nearby } from './screens/Nearby.tsx';
import { Operator } from './screens/Operator.tsx';
import { currentRole, Settings } from './screens/Settings.tsx';
import { Report, Reported } from './screens/Report.tsx';
import { Sos } from './screens/Sos.tsx';

export type Screen =
  | { name: 'consent' }
  | { name: 'home'; notice?: string }
  | { name: 'sos'; id: string }
  | { name: 'report' }
  | { name: 'reported'; id: string; category: HazardCategory }
  | { name: 'nearby' }
  | { name: 'mine' }
  | { name: 'operator' }
  | { name: 'settings' }
  | { name: 'diagnostics' };
export type Nav = (s: Screen) => void;

export function App() {
  const [screen, setScreen] = useState<Screen>(() =>
    !prefs.get('onboarded') ? { name: 'consent' } : currentRole() === 'operator' ? { name: 'operator' } : { name: 'home' },
  );
  const onboarding = screen.name === 'consent';

  useEffect(() => {
    if (onboarding) return;
    void mesh.start();
    watchGps(); // po kreatorze zgoda na lokalizację już jest (W3)
  }, [onboarding]);

  // Restart w trakcie SOS (audyt UI, W1): wracamy na ekran SOS, nie na Główną.
  useEffect(() => {
    if (screen.name !== 'home') return;
    let alive = true;
    void Promise.all([mesh.bag(), mesh.snapshots()]).then(([bag, snaps]) => {
      const situation = phoneSituation(bag, trustedNodes, seedEvents, snaps);
      const list = phoneIncidents(bag, trustedNodes, seedEvents, snaps);
      const id = resumeSos(myReports(bag, trustedNodes, Date.now(), seedEvents, list, situation));
      if (alive && id) setScreen((s) => (s.name === 'home' && !s.notice ? { name: 'sos', id } : s));
    });
    return () => {
      alive = false;
    };
  }, []); // tylko przy starcie aplikacji

  // Nowy ekran zaczyna się od góry. Bez tego zostawało przewinięcie z poprzedniego ekranu i na Mapie
  // filtry chowały się pod przyklejonym paskiem sieci.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  let content: ReactNode;
  switch (screen.name) {
    case 'consent':
      content = (
        <Consent
          onDone={() => {
            prefs.set('onboarded', '1');
            setScreen({ name: 'home' });
          }}
        />
      );
      break;
    case 'home':
      content = <Home nav={setScreen} notice={screen.notice} />;
      break;
    case 'sos':
      content = <Sos id={screen.id} nav={setScreen} />;
      break;
    case 'report':
      content = <Report nav={setScreen} />;
      break;
    case 'reported':
      content = <Reported id={screen.id} category={screen.category} nav={setScreen} />;
      break;
    case 'nearby':
      content = <Nearby nav={setScreen} />;
      break;
    case 'mine':
      content = <Mine nav={setScreen} />;
      break;
    case 'operator':
      content = <Operator nav={setScreen} />;
      break;
    case 'settings':
      content = <Settings nav={setScreen} />;
      break;
    case 'diagnostics':
      content = <Diagnostics nav={setScreen} />;
      break;
  }

  // Pasek sieci (W-25.1) i górny pasek rysuje każdy ekran w `Page` (components/Page.tsx).
  return (
    <>
      {content}
      {!onboarding && <AssignAlert nav={setScreen} />}
      {!onboarding && <VigilGuard />}
      {!onboarding && <LocationFollowUp />}
    </>
  );
}
