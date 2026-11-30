import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './canvas/konvaSetup';
import { App } from './app/App';
import { setupPwa } from './app/pwa';

setupPwa();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
