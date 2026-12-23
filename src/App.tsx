import { Suspense, lazy, useEffect } from 'react';
import { useRoute } from './app/router';
import { Guide } from './features/guide/Guide';
import { Home } from './features/home/Home';

// Players open the guide on mobile data in someone's living room, so it must not wait for the rest of the app.
const Storyteller = lazy(() => import('./features/storyteller/Storyteller').then((m) => ({ default: m.Storyteller })));
const Join = lazy(() => import('./features/join/Join').then((m) => ({ default: m.Join })));
const PublicScreen = lazy(() => import('./features/screen/PublicScreen').then((m) => ({ default: m.PublicScreen })));

export function App() {
  const route = useRoute();
  useEffect(() => {
    scrollTo(0, 0);
  }, [route.page]);
  return <Suspense fallback={null}>{page(route)}</Suspense>;
}

function page(route: ReturnType<typeof useRoute>) {
  switch (route.page) {
    case 'storyteller':
      return <Storyteller />;
    case 'screen':
      return <PublicScreen />;
    case 'guide':
      return <Guide key={route.code} code={route.code} />;
    case 'join':
      return <Join key={route.code} code={route.code} />;
    case 'home':
      return <Home />;
  }
}
