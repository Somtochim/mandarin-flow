import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { applyThemeToDocument, loadThemePreference } from './utils/theme';
import './index.css';
import './animations.css';

applyThemeToDocument(loadThemePreference());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
