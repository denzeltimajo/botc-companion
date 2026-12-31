import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/base.css';
import './styles/components.css';
import './styles/home.css';
import './styles/storyteller.css';
import './styles/screen.css';
import './styles/guide.css';
import './styles/notepad.css';
import './styles/lesson.css';
import './styles/join.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => {
    // Failing to register only means the app needs a connection.
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
