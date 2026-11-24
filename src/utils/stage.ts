import { Lead } from '../types';

export type Stage = 'lead' | 'r1' | 'r2' | 'mandat' | 'vente';

/** Étape du dossier dans le pipeline : lead → R1 (visite d'estimation) → R2 (seconde visite) → mandat → vente. */
export const stageOf = (l: Lead): Stage => {
  if (l.mandate?.soldDate) return 'vente';
  if (l.mandate?.status === 'signed') return 'mandat';
  if (l.visit2?.date) return 'r2';
  if (l.meetingBooked) return 'r1';
  return 'lead';
};

/** « 2026-10-16 » → « 16 octobre 2026 » */
export const frDate = (d?: string) =>
  d && /^\d{4}-\d{2}-\d{2}/.test(d)
    ? new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' })
    : d || '';

/** Instant ISO → « 3 novembre 2026 à 14:32 » (heure de Paris) */
export const frDateTime = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const date = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
  return `${date} à ${time}`;
};

/** Version courte pour les cartes : « 03/11 à 14:32 » */
export const frDateTimeShort = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const date = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Paris' });
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
  return `${date} à ${time}`;
};

/** « Lyon » + 69008 → « Lyon 8e » (le code postal peut aussi être lu dans l'adresse) ; les autres villes restent telles quelles */
export const cityLabel = (l: Pick<Lead, 'city' | 'postalCode' | 'address'>): string => {
  const city = l.city || '';
  if (!/^lyon(\s+\d+e?r?)?$/i.test(city.trim())) return city;
  const m = (l.postalCode || '').match(/^690(0[1-9])$/) || (l.address || '').match(/\b690(0[1-9])\b/);
  if (!m) return city;
  const n = parseInt(m[1], 10);
  return `Lyon ${n === 1 ? '1er' : `${n}e`}`;
};

/** Rendez-vous « 2026-11-25 » + « 11:00 » → « mer. 25 nov. à 11:00 » (compact, sans l'année) */
export const frApptShort = (date?: string, time?: string) => {
  if (!date || !/^\d{4}-\d{2}-\d{2}/.test(date)) return '';
  const d = new Date(`${date.slice(0, 10)}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });
  return `${d}${time ? ` à ${time}` : ''}`;
};

/** Écart en jours entre aujourd'hui (Paris) et une date AAAA-MM-JJ : 0 = aujourd'hui, 1 = demain, négatif = passé */
export const daysUntil = (date?: string): number | null => {
  if (!date || !/^\d{4}-\d{2}-\d{2}/.test(date)) return null;
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  return Math.round((Date.parse(`${date.slice(0, 10)}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000);
};

export const relativeDay = (date?: string): string => {
  const n = daysUntil(date);
  if (n === null) return '';
  if (n === 0) return "aujourd'hui";
  if (n === 1) return 'demain';
  if (n === -1) return 'hier';
  return n > 0 ? `dans ${n} j` : `il y a ${-n} j`;
};

/** Tri des rendez-vous : à venir d'abord (le plus proche en premier), puis les passés (le plus récent en premier) ; sans date en dernier */
export const sortByAppointment = <T,>(list: T[], get: (x: T) => { date?: string; time?: string }): T[] => {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const key = (x: T) => { const a = get(x); return a.date ? `${a.date.slice(0, 10)}T${a.time || '00:00'}` : ''; };
  const group = (k: string) => (!k ? 2 : k.slice(0, 10) >= today ? 0 : 1);
  return [...list].sort((a, b) => {
    const ka = key(a), kb = key(b), ga = group(ka), gb = group(kb);
    if (ga !== gb) return ga - gb;
    if (ga === 0) return ka.localeCompare(kb);
    if (ga === 1) return kb.localeCompare(ka);
    return 0;
  });
};

/** Ancienneté d'un lead : « Reçu le 24/11 · il y a 3 j » + couleur (vert récent, orangé 4-10 j, rouge plus ancien) */
export const leadAge = (iso?: string): { label: string; cls: string } | null => {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (isNaN(t)) return null;
  const days = Math.max(0, Math.floor((Date.now() - t) / 86400000));
  const date = new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Paris' });
  const ago = days === 0 ? "aujourd'hui" : days === 1 ? 'hier' : `il y a ${days} j`;
  const cls = days <= 3 ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : days <= 10 ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-rose-100 text-rose-800 border-rose-300';
  return { label: `Reçu le ${date} · ${ago}`, cls };
};
