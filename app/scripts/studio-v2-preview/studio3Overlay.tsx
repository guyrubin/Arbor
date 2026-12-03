/** CI-only: the real Kid Mode overlay (KidModeOverlay) on the synthetic preview adapters, so a
 *  browser check drives the same home routing, rooms, Chaos Garage, back targets, reload restore
 *  and hold-to-exit gate a family gets. Kids Studio 3.0 is the default home; `?studio3=0` opts
 *  the device out to the legacy home, exactly as in the app. `&months=38` sets the synthetic
 *  child's age (default 74). No telemetry, no real profile, no cloud writes. */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { PreviewProvider, configurePreviewChild } from './adapters';
import KidModeOverlay from '../../src/components/kidmode/KidModeOverlay';
import { KidModeProvider, useKidMode } from '../../src/components/kidmode/KidModeContext';
import { ToastProvider } from '../../src/context/ToastContext';
import './styles.css';
import './preview.css';

const childId = 'studio-v2-synthetic-review';

/** The parent side once the gate lets the grown-up out: a plain marker the check can read. */
function ParentSide() {
  const { isKidModeOpen } = useKidMode();
  return isKidModeOpen ? null : <output id="parent" data-preview-parent="">Parent</output>;
}

export function mountStudio3Overlay(root: HTMLElement) {
  const months = Number(new URLSearchParams(location.search).get('months') ?? 74);
  const asOf = new Date().toISOString().slice(0, 10);
  configurePreviewChild({ id: childId, name: 'Noa', age: Math.floor(months / 12), ageMonths: months, ageMonthsAsOf: asOf, kidTheme: 'film3d' });
  createRoot(root).render(<PreviewProvider><ToastProvider><KidModeProvider><ParentSide /><KidModeOverlay /></KidModeProvider></ToastProvider></PreviewProvider>);
}
