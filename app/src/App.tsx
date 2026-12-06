import { useEffect, useState, type ReactNode } from 'react';
import type { HazardCategory } from '@iskra/core';
import { mesh } from './api/index.ts';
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
    if (!onboarding) void mesh.start();
  }, [onboarding]);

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
