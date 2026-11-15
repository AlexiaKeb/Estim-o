import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, MailPlus, Save, RotateCcw } from 'lucide-react';
import type { Lead } from '../types';
import { AbandonBadge } from './AbandonBadge';
import { EmailComposer } from './EmailComposer';
import { DEFAULT_SECOND_FOLLOWUP, SECOND_FOLLOWUP_DAYS, type SecondFollowupConfig } from '../data/autoFollowup';
import { lastCall, outcomeLabel } from '../utils/callbacks';
import { cityLabel, frDateTimeShort } from '../utils/stage';

const DAY = 86400000;
const hasEmail = (l: Lead) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(l.email || '');
const VARS = ['{Prénom}', '{Ville}', '{TypeBien}', '{Motif}'];

/** Page E-mail : la relance n°2 (abandon), à envoyer à la main vers J+10. Message modifiable + liste des contacts concernés. */
export const SecondFollowupCard: React.FC<{ leads: Lead[]; onSent?: (leadId: string) => void }> = ({ leads, onSent }) => {
  const [cfg, setCfg] = useState<SecondFollowupConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [sentIds, setSentIds] = useState<Set<string> | null>(null);
  const [early, setEarly] = useState(false);
  const [target, setTarget] = useState<Lead | null>(null);

  const loadSent = () =>
    fetch('/api/relances/history', { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((d) => setSentIds(new Set<string>((d.logs || []).filter((l: any) => l.abandon2 && l.status === 'envoye').map((l: any) => l.leadId))))
      .catch(() => setSentIds(new Set()));

  useEffect(() => {
    fetch('/api/second-followup', { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((d) => setCfg(d.config || DEFAULT_SECOND_FOLLOWUP))
      .catch(() => setCfg(DEFAULT_SECOND_FOLLOWUP));
    void loadSent();
  }, []);

  const save = async () => {
    if (!cfg) return;
    setSaving(true);
    setMsg(null);
    try {
      const r = await fetch('/api/second-followup', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cfg) });
      const d = await r.json().catch(() => ({}));
      if (r.ok) { setCfg(d.config); setMsg({ ok: true, text: 'Enregistré.' }); } else setMsg({ ok: false, text: d.error || 'Enregistrement impossible.' });
    } catch {
      setMsg({ ok: false, text: 'Serveur injoignable.' });
    }
    setSaving(false);
  };

  // Contacts concernés : lead sans rendez-vous, non archivé, avec e-mail, jamais relancé par la relance n°2
  const rows = useMemo(() => {
    const now = Date.now();
    return leads
      .filter((l) => !l.archive && !l.meetingBooked && hasEmail(l) && l.createdAtIso && !(sentIds && sentIds.has(l.id)) && lastCall(l)?.outcome !== 'refus')
      .map((l) => ({ lead: l, days: Math.floor((now - new Date(l.createdAtIso!).getTime()) / DAY) }))
      .sort((a, b) => b.days - a.days);
  }, [leads, sentIds]);
  const due = rows.filter((r) => r.days >= SECOND_FOLLOWUP_DAYS);
  const soon = rows.filter((r) => r.days < SECOND_FOLLOWUP_DAYS);
  const shown = early ? rows : due;

  if (!cfg) return <div className="mb-4"><Loader2 className="w-4 h-4 animate-spin" /></div>;
  return (
    <section id="second-followup" className="mb-4 rounded-2xl border-[3px] border-[#DC2626] bg-white p-4 shadow-[4px_4px_0_#DC2626]">
      <div className="flex flex-wrap items-center gap-3">
        <MailPlus className="w-5 h-5 text-[#B91C1C]" />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-stone-900"><AbandonBadge second className="mr-2 align-middle" />Relance n°2 (envoi manuel)</h2>
          <p className="text-xs text-stone-600">À envoyer à la main, vers J+{SECOND_FOLLOWUP_DAYS}, aux leads qui n'ont pas pris rendez-vous. Rien ne part tout seul : tu relis le message avant chaque envoi.</p>
        </div>
      </div>

      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-2 text-xs font-bold text-sky-700 underline">{open ? 'Masquer le message' : 'Voir / modifier le message'}</button>
      {open && (
        <div className="mt-3 space-y-3">
          <div>
            <label htmlFor="second-subject" className="text-sm font-semibold text-stone-800">Objet</label>
            <input id="second-subject" value={cfg.subject} onChange={(e) => setCfg({ ...cfg, subject: e.target.value })} maxLength={200} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="second-body" className="text-sm font-semibold text-stone-800">Message</label>
            <textarea id="second-body" value={cfg.body} onChange={(e) => setCfg({ ...cfg, body: e.target.value })} maxLength={5000} rows={11} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm leading-relaxed" />
            <p className="text-[11px] text-stone-500">Variables : {VARS.join(' ')}, remplacées à l'envoi. Ta signature, ton téléphone, le bouton « Choisir mon créneau » et le lien de désinscription sont ajoutés automatiquement.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" id="btn-save-second-followup" disabled={saving} onClick={() => void save()} className="inline-flex items-center gap-2 rounded-xl border-[3px] border-[#0B0F1F] bg-[#FFD60A] px-4 py-2 text-sm font-black text-[#0B0F1F] shadow-[3px_3px_0_#0B0F1F] disabled:opacity-60">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Enregistrer
            </button>
            <button type="button" onClick={() => setCfg(DEFAULT_SECOND_FOLLOWUP)} className="inline-flex items-center gap-1.5 text-xs font-bold underline text-stone-600"><RotateCcw className="w-3.5 h-3.5" /> Rétablir le texte d'origine</button>
            {msg && <span role="status" className={`text-xs font-semibold ${msg.ok ? 'text-emerald-800' : 'text-rose-700'}`}>{msg.text}</span>}
          </div>
        </div>
      )}

      <div className="mt-4 border-t border-stone-200 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-extrabold text-stone-900">Contacts à relancer</h3>
          <span className="rounded-full bg-[#DC2626] px-2 text-[11px] font-black text-white">{due.length}</span>
          {soon.length > 0 && (
            <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-stone-700">
              <input type="checkbox" className="h-4 w-4 accent-[#2B4BFF]" checked={early} onChange={(e) => setEarly(e.target.checked)} />
              Inclure les moins de {SECOND_FOLLOWUP_DAYS} jours ({soon.length})
            </label>
          )}
        </div>
        {sentIds === null ? (
          <Loader2 className="mt-2 w-4 h-4 animate-spin" />
        ) : shown.length === 0 ? (
          <p className="mt-2 text-sm text-stone-400">Personne à relancer pour l'instant.</p>
        ) : (
          <ul className="mt-2 divide-y divide-stone-100 max-h-[26rem] overflow-y-auto">
            {shown.map(({ lead: l, days }) => {
              const c = lastCall(l);
              return (
                <li key={l.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-stone-900"><span className="uppercase">{l.name}</span> <span className="font-normal text-stone-500">· {cityLabel(l)} · {l.propertyType}</span></p>
                    <p className="text-xs text-stone-500">
                      Reçu il y a {days} jour{days > 1 ? 's' : ''}
                      {c ? ` • dernier appel : ${outcomeLabel(c.outcome)} (${frDateTimeShort(c.at)})` : ''}
                      {days < SECOND_FOLLOWUP_DAYS ? ' • avant J+' + SECOND_FOLLOWUP_DAYS : ''}
                    </p>
                  </div>
                  <button type="button" onClick={() => setTarget(l)} className="inline-flex items-center gap-1.5 rounded-xl border-[3px] border-[#0B0F1F] bg-[#FFD60A] px-3 py-1.5 text-xs font-black text-[#0B0F1F] shadow-[3px_3px_0_#0B0F1F]">
                    <MailPlus className="w-3.5 h-3.5" /> Préparer
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {target && (
        <EmailComposer
          lead={target}
          initialTemplateId="relance2"
          initialSubject={cfg.subject}
          initialBody={cfg.body}
          onClose={() => setTarget(null)}
          onSent={() => { onSent?.(target.id); void loadSent(); }}
        />
      )}
    </section>
  );
};
