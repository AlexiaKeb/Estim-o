import type { Lead } from '../types';
import { outcomeLabel, lastCall } from './callbacks';

const DEFAULT_TIME = '09:00';
const DURATION_MIN = 15;

/** « 2026-12-08 » + « 10:00 » (heure de Paris) → instant UTC */
const parisToUtc = (date: string, time: string): Date => {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asParis = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'));
  return new Date(guess - (asParis - guess));
};

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** Toutes les infos utiles pour rappeler le contact, à lire directement dans l'événement d'agenda. */
export const callbackDetails = (lead: Lead, dossierUrl: string): string => {
  const call = lastCall(lead);
  const bien = [lead.propertyType, lead.surface ? `${lead.surface} m²` : '', lead.city].filter(Boolean).join(' • ');
  const lines = [
    `📞 ${lead.phone || 'téléphone non renseigné'}`,
    lead.email ? `✉️ ${lead.email}` : '',
    lead.address ? `📍 ${lead.address}${lead.postalCode ? ` ${lead.postalCode}` : ''}${lead.city ? ` ${lead.city}` : ''}` : lead.city ? `📍 ${lead.city}` : '',
    bien ? `🏠 ${bien}` : '',
    lead.estimatedValue ? `💶 Estimation en ligne : ${lead.estimatedValue.toLocaleString('fr-FR')} €` : '',
    lead.motive || lead.timeframe ? `🎯 Projet : ${[lead.motive, lead.timeframe].filter(Boolean).join(' • ')}` : '',
    call ? `🗒️ Dernier appel (${new Date(call.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' })}) : ${outcomeLabel(call.outcome)}${call.note ? ` — ${call.note}` : ''}` : '',
    lead.notes ? `📝 Notes : ${String(lead.notes).slice(0, 300)}` : '',
    '',
    `Dossier : ${dossierUrl}`,
  ];
  return lines.filter((l, i, a) => l !== '' || (i > 0 && a[i - 1] !== '')).join('\n');
};

const eventOf = (lead: Lead, dossierUrl: string) => {
  const date = lead.callbackDate!;
  const start = parisToUtc(date, lead.callbackTime || DEFAULT_TIME);
  const end = new Date(start.getTime() + DURATION_MIN * 60000);
  return { title: `📞 Rappeler ${lead.name}${lead.city ? ` · ${lead.city}` : ''}`, details: callbackDetails(lead, dossierUrl), start, end };
};

/** Lien Google Agenda : l'événement s'ouvre déjà rempli, il reste à enregistrer. */
export const googleCalendarUrl = (lead: Lead, dossierUrl: string): string => {
  const e = eventOf(lead, dossierUrl);
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: `${stamp(e.start)}/${stamp(e.end)}`, details: e.details });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
};

const esc = (t: string) => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** « 2026-12-08 » + « 09:00 » (+ minutes) → heure locale de Paris au format iCal, sans conversion (AAAAMMJJTHHMMSS) */
const parisLocalStamp = (date: string, time: string, addMin = 0): string => {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d, hh, mm + addMin));
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}${p2(t.getUTCMonth() + 1)}${p2(t.getUTCDate())}T${p2(t.getUTCHours())}${p2(t.getUTCMinutes())}00`;
};

/** Fuseau Europe/Paris (heure d'été / d'hiver) pour que l'agenda affiche et modifie bien l'heure de Paris, pas « GMT ». */
const VTIMEZONE_PARIS = [
  'BEGIN:VTIMEZONE', 'TZID:Europe/Paris',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'END:VTIMEZONE',
];

/** Fichier .ics (Apple Agenda, Outlook…) avec une alarme 10 minutes avant. */
export const icsFile = (lead: Lead, dossierUrl: string): string => {
  const e = eventOf(lead, dossierUrl);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Agent Estimation//Rappel//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    ...VTIMEZONE_PARIS,
    'BEGIN:VEVENT',
    `UID:rappel-${lead.id}-${lead.callbackDate}@agent-estimation.fr`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART;TZID=Europe/Paris:${parisLocalStamp(lead.callbackDate!, lead.callbackTime || DEFAULT_TIME)}`,
    `DTEND;TZID=Europe/Paris:${parisLocalStamp(lead.callbackDate!, lead.callbackTime || DEFAULT_TIME, DURATION_MIN)}`,
    `SUMMARY:${esc(e.title)}`,
    `DESCRIPTION:${esc(e.details)}`,
    'TRANSP:OPAQUE',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, 'TRIGGER:-PT10M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
};

export const downloadIcs = (lead: Lead, dossierUrl: string) => {
  const blob = new Blob([icsFile(lead, dossierUrl)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rappel-${(lead.name || 'contact').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * iPhone / iPad : on envoie l'événement au serveur qui le renvoie en « text/calendar », ce qui ouvre directement
 * la fenêtre « Ajouter à l'agenda » de l'application Calendrier. Sur ordinateur, le fichier se télécharge.
 */
export const openInDeviceCalendar = (lead: Lead, dossierUrl: string) => {
  const bytes = new TextEncoder().encode(icsFile(lead, dossierUrl));
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  const d = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIos) {
    window.location.assign(`/api/agenda.ics?d=${d}`);
    return;
  }
  // Ordinateur (Mac, Windows) : téléchargement du .ics, qui s'ouvre dans Calendrier / Outlook
  const a = document.createElement('a');
  a.href = `/api/agenda.ics?d=${d}&dl=1`;
  a.download = 'rappel.ics';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => a.remove(), 1000);
};
