import React, { useEffect, useState } from 'react';
import { Loader2, Mail, CalendarCheck, Repeat2, Send } from 'lucide-react';
import { isAbandonStep, isSecondAbandonStep } from './AbandonBadge';
import type { Lead } from '../types';

interface MailRow {
  id: string;
  step?: string | null;
  subject?: string | null;
  status: string;
  sent_at?: string | null;
  send_at?: string | null;
  created_at?: string | null;
}

interface MailDetail {
  subject: string;
  html: string;
  recipient: string;
  error: string | null;
}

const when = (r: MailRow) => r.sent_at || r.send_at || r.created_at || '';

/** Dossier client : les e-mails déjà envoyés à ce contact, avec aperçu du message tel qu'il est parti. Les envois annulés ne sont pas listés. */
export const LeadMailHistory: React.FC<{ leadId: string; lead?: Pick<Lead, 'email' | 'meetingBooked' | 'meetingDate' | 'meetingTime' | 'address' | 'city' | 'visit1' | 'bookedViaMail'> }> = ({ leadId, lead }) => {
  const [rows, setRows] = useState<MailRow[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, MailDetail | 'loading' | 'error'>>({});

  useEffect(() => {
    let alive = true;
    setRows(null);
    setOpen(null);
    fetch(`/api/relances/lead/${encodeURIComponent(leadId)}`, { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        const list: MailRow[] = (d.relances || []).filter((r: MailRow) => r.status === 'envoye' || r.status === 'erreur');
        list.sort((a, b) => when(b).localeCompare(when(a)));
        setRows(list);
      })
      .catch(() => alive && setRows([]));
    return () => { alive = false; };
  }, [leadId]);

  const toggle = (id: string) => {
    setOpen((cur) => (cur === id ? null : id));
    if (detail[id]) return;
    setDetail((d) => ({ ...d, [id]: 'loading' }));
    fetch(`/api/relances/${encodeURIComponent(id)}/content`, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setDetail((m) => ({ ...m, [id]: { subject: d.subject, html: d.html, recipient: d.recipient, error: d.error } })))
      .catch(() => setDetail((m) => ({ ...m, [id]: 'error' })));
  };

  // Le client qui a réservé en ligne reçoit automatiquement la confirmation de Cal.com : le site n'en garde pas le texte, on en signale l'envoi
  const calConfirm = lead?.meetingBooked && !lead.visit1 && lead.meetingDate ? lead : null;
  const calWhen = calConfirm
    ? new Date(`${calConfirm.meetingDate}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' }) + (calConfirm.meetingTime ? ` à ${calConfirm.meetingTime}` : '')
    : '';
  const calOpen = open === 'cal-confirmation';
  const total = (rows?.length || 0) + (calConfirm ? 1 : 0);

  const abandonRows = (rows || []).filter((r) => isAbandonStep(r.step));
  const mineRows = (rows || []).filter((r) => !isAbandonStep(r.step));

  // Repère de chaque e-mail : d'où il vient (relance automatique, relance n°2, message de Céline, séquence de suivi)
  const kind = (r: MailRow) =>
    isSecondAbandonStep(r.step)
      ? { label: 'Mail 2 · relance', cls: 'bg-orange-500 text-white border-orange-700' }
      : isAbandonStep(r.step)
        ? { label: 'Mail 1 · automatique', cls: 'bg-[#DC2626] text-white border-[#B91C1C]' }
        : !r.step || r.step === 'E-mail personnalisé'
          ? { label: 'Mail de Céline', cls: 'bg-sky-600 text-white border-sky-800' }
          : { label: 'Mail de Céline · séquence', cls: 'bg-violet-600 text-white border-violet-800' };

  const Group: React.FC<{ title: string; hint: string; icon: React.ReactNode; tone: string; count: number; children: React.ReactNode }> = ({ title, hint, icon, tone, count, children }) => (
    <section className={`rounded-xl border-l-[6px] ${tone} bg-white border border-stone-200 overflow-hidden`}>
      <header className="flex items-center gap-2 bg-stone-50 px-3 py-2 border-b border-stone-200">
        {icon}
        <h5 className="text-xs font-extrabold uppercase tracking-wide text-stone-900">{title}</h5>
        <span className="rounded-full bg-stone-200 px-2 text-[11px] font-bold text-stone-700">{count}</span>
        <span className="ml-auto hidden sm:block text-[11px] text-stone-500">{hint}</span>
      </header>
      <ul className="divide-y divide-stone-100 px-3">{children}</ul>
    </section>
  );

  const renderRow = (r: MailRow) => {
    const det = detail[r.id];
    const isOpen = open === r.id;
    const d = when(r);
    const k = kind(r);
    return (
      <li key={r.id} className="py-2 text-sm">
        <button type="button" onClick={() => toggle(r.id)} aria-expanded={isOpen} className="w-full text-left rounded-lg hover:bg-stone-50 -mx-1 px-1">
          <p className="mb-0.5 flex flex-wrap items-center gap-1.5">
            <span className={`rounded-md border-2 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide ${k.cls}`}>{k.label}</span>
            {r.status === 'erreur' && <span className="text-[10px] font-bold text-rose-700 bg-rose-50 rounded px-1.5 py-0.5">échec</span>}
          </p>
          <p className="font-semibold text-stone-900 truncate">{r.subject || 'Sans objet'}</p>
          <p className="text-xs text-stone-500">
            {d ? new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }) : ''} • <span className="font-bold text-sky-700">{isOpen ? 'Masquer' : 'Voir le message'}</span>
          </p>
        </button>
        {isOpen && (
          <div className="mt-2 rounded-xl border-[3px] border-[#0B0F1F] bg-[#FFF7E6] p-3 text-sm">
            {det === 'loading' || !det ? <Loader2 className="w-4 h-4 animate-spin" /> : det === 'error' ? <p className="text-rose-700">Impossible d'afficher ce message.</p> : (
              <>
                <p className="text-[11px] text-stone-600">À : <strong>{det.recipient || 'adresse inconnue'}</strong></p>
                <p className="mt-1 font-bold text-stone-900 border-b border-stone-300 pb-2 mb-2">{det.subject}</p>
                <div className="rich-email text-stone-800" dangerouslySetInnerHTML={{ __html: det.html }} />
                {r.status === 'erreur' && det.error && <p className="mt-2 text-xs text-rose-700">Erreur d'envoi : {det.error}</p>}
              </>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 shadow-xs" id="lead-mail-history">
      <div className="flex items-center gap-2 border-b border-stone-100 pb-3 mb-3">
        <Mail className="w-4 h-4 text-stone-500" />
        <h4 className="text-sm font-bold text-stone-900">E-mails envoyés</h4>
        {total > 0 && <span className="text-xs text-stone-500">({total})</span>}
      </div>
      {rows === null ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : total === 0 ? (
        <p className="text-sm text-stone-500">Aucun e-mail envoyé à ce contact pour l'instant.</p>
      ) : (
        <div className="space-y-3">
          {calConfirm && (
            <Group title="Rendez-vous" hint="envoyé par l'agenda Cal.com" tone="border-l-sky-500" count={1} icon={<CalendarCheck className="w-4 h-4 text-sky-600" />}>
              <li className="py-2 text-sm">
                <button type="button" onClick={() => setOpen((cur) => (cur === 'cal-confirmation' ? null : 'cal-confirmation'))} aria-expanded={calOpen} className="w-full text-left rounded-lg hover:bg-stone-50 -mx-1 px-1">
                  <p className="mb-0.5"><span className="rounded-md border-2 border-sky-700 bg-sky-600 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-white">Confirmation Cal.com</span></p>
                  <p className="font-semibold text-stone-900 truncate">Confirmation de rendez-vous</p>
                  <p className="text-xs text-stone-500">À la prise de rendez-vous • <span className="font-bold text-sky-700">{calOpen ? 'Masquer' : 'Voir le détail'}</span></p>
                </button>
                {calOpen && (
                  <div className="mt-2 rounded-xl border-[3px] border-[#0B0F1F] bg-[#FFF7E6] p-3 text-sm space-y-1.5">
                    <p className="text-[11px] text-stone-600">À : <strong>{calConfirm.email || 'adresse du client'}</strong></p>
                    <p className="font-bold text-stone-900 border-b border-stone-300 pb-2">Confirmation de votre rendez-vous</p>
                    <p>E-mail envoyé automatiquement par l'agenda (Cal.com) dès que le client a réservé en ligne.</p>
                    {lead?.bookedViaMail && <p className="font-semibold text-sky-800">✉️ Rendez-vous pris via le lien d'un e-mail de relance.</p>}
                    <p><strong>Rendez-vous :</strong> {calWhen} (heure de Paris)</p>
                    {(calConfirm.address || calConfirm.city) && <p><strong>Lieu :</strong> {calConfirm.address || calConfirm.city}</p>}
                    <p className="text-xs text-stone-500">Le texte exact de ce message est celui de Cal.com : il n'est pas conservé par le site.</p>
                  </div>
                )}
              </li>
            </Group>
          )}
          {abandonRows.length > 0 && (
            <Group title="Relances d'abandon" hint="estimation sans rendez-vous" tone="border-l-[#DC2626]" count={abandonRows.length} icon={<Repeat2 className="w-4 h-4 text-[#B91C1C]" />}>
              {abandonRows.map(renderRow)}
            </Group>
          )}
          {mineRows.length > 0 && (
            <Group title="Mes e-mails" hint="envoyés par Céline ou programmés" tone="border-l-[#2B4BFF]" count={mineRows.length} icon={<Send className="w-4 h-4 text-[#2B4BFF]" />}>
              {mineRows.map(renderRow)}
            </Group>
          )}
        </div>
      )}
    </div>
  );
};
