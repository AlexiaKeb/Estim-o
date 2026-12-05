import { Lead } from '../types';

/** Étiquettes proposées d'office ; Céline peut en créer d'autres à l'archivage (elles se retrouvent ensuite dans tous les filtres). */
export const DEFAULT_ARCHIVE_TAGS = ['Mauvais tel', 'Pas intéressé', 'Injoignable', 'Déjà vendu', 'Faux lead', 'À recontacter plus tard'];

const key = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
const nice = (t: string) => {
  const c = t.trim().replace(/\s+/g, ' ');
  return c ? c.charAt(0).toUpperCase() + c.slice(1).toLowerCase() : '';
};

/** Écriture canonique d'un tag : celle d'une étiquette par défaut si elle existe, sinon « Première lettre en majuscule ». */
export const canonTag = (t: string): string => {
  const k = key(t);
  return DEFAULT_ARCHIVE_TAGS.find((d) => key(d) === k) || nice(t);
};

/**
 * Tags d'un dossier archivé. Les dossiers archivés avant cette mise à jour n'ont qu'un motif libre
 * (« MAUVAIS TEL », « Pas interessé »…) : il est repris comme tag, sans rien modifier dans la base.
 */
export const tagsOf = (l: Pick<Lead, 'archive'>): string[] => {
  const a = l.archive;
  if (!a) return [];
  if (Array.isArray(a.tags)) return Array.from(new Set(a.tags.map(canonTag).filter(Boolean)));
  return a.reason && a.reason.trim().length <= 40 ? [canonTag(a.reason)] : [];
};

/** Tous les tags connus : ceux par défaut + ceux déjà utilisés sur un dossier archivé (triés). */
export const allArchiveTags = (leads: Array<Pick<Lead, 'archive'>>): string[] => {
  const set = new Map<string, string>();
  DEFAULT_ARCHIVE_TAGS.forEach((t) => set.set(key(t), t));
  leads.forEach((l) => tagsOf(l).forEach((t) => { if (!set.has(key(t))) set.set(key(t), t); }));
  return Array.from(set.values());
};

export const sameTag = (a: string, b: string) => key(a) === key(b);
