import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import './styles/global.css';
import './styles/workspace.css';

async function bootstrap() {
  // In Electron the preload script exposes `window.manovikas`.
  // In a normal browser we install a web backend (sql.js + IndexedDB).
  if (!(window as any).manovikas) {
    const { installWebBackend } = await import('./web/backend');
    await installWebBackend();
  }

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <HashRouter>
        <App />
      </HashRouter>
    </React.StrictMode>
  );
}

void bootstrap();
