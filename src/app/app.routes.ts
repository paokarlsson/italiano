import { Routes } from '@angular/router';
import {
  activeRoundGuard,
  deckExistsGuard,
  placementGuard,
  songExistsGuard,
  textExistsGuard,
} from './core/route-guards';

export const routes: Routes = [
  {
    path: '',
    title: 'Italiano · Companion',
    canActivate: [placementGuard],
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },
  {
    path: 'ciao',
    title: 'Ciao · Italiano',
    loadComponent: () => import('./pages/ciao/ciao').then((m) => m.Ciao),
  },
  {
    path: 'ova',
    title: 'Öva · Italiano',
    loadComponent: () => import('./pages/ova/ova').then((m) => m.Ova),
  },
  {
    path: 'jag',
    title: 'Jag · Italiano',
    loadComponent: () => import('./pages/jag/jag').then((m) => m.Jag),
  },
  {
    path: 'ord',
    title: 'Dina ord · Italiano',
    loadComponent: () => import('./pages/ord/ord').then((m) => m.Ord),
  },
  // Statistiken ligger nu under Jag — gamla länkar och bokmärken hamnar rätt.
  { path: 'stats', redirectTo: 'jag' },
  {
    path: 'leggi/:textId',
    title: 'Läs · Italiano',
    canActivate: [textExistsGuard],
    loadComponent: () => import('./pages/leggi/leggi').then((m) => m.Leggi),
  },
  {
    path: 'canzone/:songId',
    title: 'Canzone · Italiano',
    canActivate: [songExistsGuard],
    loadComponent: () => import('./pages/canzone/canzone').then((m) => m.Canzone),
  },
  {
    path: 'fine/:storyId',
    title: 'Fine · Italiano',
    loadComponent: () => import('./pages/fine/fine').then((m) => m.Fine),
  },
  {
    path: 'ripasso',
    title: 'Repetition · Italiano',
    loadComponent: () => import('./pages/ripasso/ripasso').then((m) => m.Ripasso),
  },
  {
    path: 'trappan',
    title: 'Trappan · Italiano',
    loadComponent: () => import('./pages/trappan/trappan').then((m) => m.Trappan),
  },
  {
    path: 'dina-texter',
    title: 'Dina texter · Italiano',
    loadComponent: () => import('./pages/dina-texter/dina-texter').then((m) => m.DinaTexter),
  },
  {
    path: 'testi',
    title: 'Fler texter · Italiano',
    loadComponent: () => import('./pages/testi/testi').then((m) => m.Testi),
  },
  {
    path: 'installningar',
    title: 'Inställningar · Italiano',
    loadComponent: () => import('./pages/settings/settings').then((m) => m.Settings),
  },
  {
    path: 'bibliotek',
    title: 'Bibliotek · Italiano',
    loadComponent: () => import('./pages/suono/suono').then((m) => m.Suono),
  },
  // Sidan hette Ljud och låg under /suono — gamla länkar och bokmärken hamnar rätt.
  { path: 'suono', redirectTo: 'bibliotek' },
  {
    path: 'deck/:deckId',
    canActivate: [deckExistsGuard],
    loadComponent: () => import('./pages/intro/intro').then((m) => m.Intro),
  },
  {
    path: 'deck/:deckId/quiz',
    canActivate: [deckExistsGuard, activeRoundGuard],
    loadComponent: () => import('./pages/quiz/quiz').then((m) => m.Quiz),
  },
  {
    path: 'deck/:deckId/result',
    canActivate: [deckExistsGuard, activeRoundGuard],
    loadComponent: () => import('./pages/result/result').then((m) => m.Result),
  },
  { path: '**', redirectTo: '' },
];
