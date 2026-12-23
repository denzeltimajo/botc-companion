import { Suspense, useEffect } from 'react';
import { Arrived, Boundary, fetched } from './app/Boundary';
import { useRoute } from './app/router';
import { Guide } from './features/guide/Guide';
import { Home } from './features/home/Home';

// Players open the guide on mobile data in someone's living room, so it must not wait for the rest of the app.
const Storyteller = fetched(() => import('./features/storyteller/Storyteller').then((m) => m.Storyteller));
const Join = fetched(() => import('./features/join/Join').then((m) => m.Join));
const PublicScreen = fetched(() => import('./features/screen/PublicScreen').then((m) => m.PublicScreen));

export function App() {
  const route = useRoute();
  useEffect(() => {
    scrollTo(0, 0);
  }, [route.page]);
  return (
    <Boundary key={route.page}>
      <Suspense fallback={null}>
        {page(route)}
        <Arrived />
      </Suspense>
    </Boundary>
  );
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
