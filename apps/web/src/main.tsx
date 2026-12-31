import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App';
import './styles.css';
import './mobile.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (window.matchMedia('(display-mode: standalone)').matches) {
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (mode: 'portrait-primary') => Promise<void>;
  };
  void orientation?.lock?.('portrait-primary').catch(() => {
    /* The OS may keep rotation under user control. */
  });
}
