/**
 * Navigation mirroring the web app's stack: the four tabs are stack roots, and switching tab resets the stack
 * (tab() in public/app.js). Everything else pushes.
 */
import { router, type Href } from 'expo-router';
import type { Plan } from '@/api/types';
import { planRoute } from '@/lib/format';
import { store } from '@/store';

const href = (path: string) => path as Href;
export type PlanView = 'working' | 'approve' | 'changed' | 'invite' | 'change' | 'rate' | 'details';

export function tab(name: 'chat' | 'feed' | 'adventures' | 'you') {
  store.ui.rootTab = name;
  store.ui.catOpen = false;
  if (router.canDismiss()) router.dismissAll();
  router.replace(href(`/${name}`));
}
export const go = (path: string) => router.push(href(path));
export const replace = (path: string) => router.replace(href(path));
export function back() {
  if (router.canGoBack()) router.back();
  else router.replace(href('/chat'));
}
export const planPath = (id: string, view: PlanView) => `/plan/${encodeURIComponent(id)}/${view}`;
export const goPlan = (id: string, view: PlanView) => go(planPath(id, view));
export function openPlan(plans: Plan[], id: string) {
  const p = plans.find(x => x.id === id);
  if (p) goPlan(id, planRoute(p));
}
export const goPlace = (id: string) => go(`/place/${encodeURIComponent(id)}`);
export const goThread = (id: string) => go(`/thread/${encodeURIComponent(id)}`);
