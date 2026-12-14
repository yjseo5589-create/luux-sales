import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import { Theme } from '@astryxdesign/core/theme';
import { themes, defaultThemeSlug } from './astryx-themes';
import { createRoot } from 'react-dom/client';
import {lazy, Suspense, useLayoutEffect, useState} from 'react';
import {Entry} from './entry';
import { startUpdateCheck } from './app-update';
import { startSync } from './sync-state';
import './globals.css';
import './luux.css';
import './directory.css';
import './schedule.css';
import './surfaces.css';
import './quick-links.css';
import './winter.css';
import './motion.css';
import './search-field.css';

import './appearance.css';
import './entry.css';
import './desktop.css';
import './mobile.css';
import './glass.css';
import {glassLighting} from './glass';

const CRM = lazy(() => import('./crm'));
const preference = 'luux.appearance.mode';

function App() {
  useLayoutEffect(glassLighting,[]);
  const [open, setOpen] = useState(false);
  const [light, setLight] = useState(() => {
    try { return localStorage.getItem(preference) !== 'dark'; } catch { return true; }
  });
  const mode = light ? 'light' : 'dark';
  useLayoutEffect(() => {
    document.documentElement.dataset.appearance = open ? mode : 'locked';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', open ? (light ? '#f2f4f7' : '#101013') : '#17171a');
  }, [open, mode, light]);
  function switchMode() {
    try { localStorage.setItem(preference, light ? 'dark' : 'light'); } catch { /* memory only */ }
    setLight(!light);
  }
  function unlock() {
    setOpen(true);
    startUpdateCheck();
    startSync().catch(() => {});
  }
  if (!open) return <Entry onUnlock={unlock} />;
  return <Theme theme={themes[defaultThemeSlug]} mode={mode}>
    <Suspense fallback={<p className="starting" role="status">불러오는 중</p>}>
      <CRM light={light} switchMode={switchMode}/>
    </Suspense>
  </Theme>;
}

createRoot(document.getElementById('root')!).render(<App/>);
