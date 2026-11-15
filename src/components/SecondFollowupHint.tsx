import React, { useEffect, useState } from 'react';
import { MailPlus, CheckCircle2 } from 'lucide-react';
import type { Lead } from '../types';
import { SECOND_FOLLOWUP_STEP, SECOND_FOLLOWUP_DAYS } from '../data/autoFollowup';
import { lastCall, outcomeLabel } from '../utils/callbacks';
import { frDate, frDateTimeShort } from '../utils/stage';

const DAY = 86400000;
const hasEmail = (l: Lead) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(l.email || '');

/** Dossier : rappelle à la conseillère que la relance n°2 (envoi manuel) est possible ou conseillée, selon l'ancienneté du lead et ses appels. */
export const SecondFollowupHint: React.FC<{ lead: Lead; onPrepare: () => void }> = ({ lead, onPrepare }) => {
  const [sentAt, setSentAt] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    setSentAt(undefined);
    fetch(`/api/relances/lead/${encodeURIComponent(lead.id)}`, { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        const row = ((d.relances || []) as Array<{ step?: string | null; status: string; sent_at?: string | null }>).find((r) => r.step === SECOND_FOLLOWUP_STEP && r.status === 'envoye');
        setSentAt(row ? row.sent_at || '' : null);
      })
      .catch(() => alive && setSentAt(null));
    return () => { alive = false; };
  }, [lead.id, lead.activities?.length]);

  if (sentAt === undefined) return null;
  if (sentAt !== null) {
    return (
      <div id="second-followup" className="flex items-center gap-2 rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
        <CheckCircle2 className="w-4 h-4 shrink-0" /> Relance n°2 déjà envoyée{sentAt ? ` le ${frDateTimeShort(sentAt)}` : ''}.
      </div>
    );
  }
  // Pas de relance pour un dossier archivé, un client qui a pris rendez-vous ou un contact sans e-mail valide
  if (lead.archive || lead.meetingBooked || !hasEmail(lead) || !lead.createdAtIso) return null;

  const days = Math.floor((Date.now() - new Date(lead.createdAtIso).getTime()) / DAY);
  const due = days >= SECOND_FOLLOWUP_DAYS;
  const dueDate = new Date(new Date(lead.createdAtIso).getTime() + SECOND_FOLLOWUP_DAYS * DAY).toISOString().slice(0, 10);
  const call = lastCall(lead);
  const declined = call?.outcome === 'refus';
  const reached = call?.outcome === 'joint' || call?.outcome === 'rappel_demande';
  const hot = due && !declined;

  return (
    <div id="second-followup" className={`rounded-2xl border-2 p-3 sm:p-4 space-y-2 ${hot ? 'border-[#DC2626] bg-red-50/60' : 'border-stone-200 bg-white'}`}>
      <div className="flex flex-wrap items-center gap-2">
        <MailPlus className={`w-4 h-4 ${hot ? 'text-[#B91C1C]' : 'text-stone-500'}`} />
        <h4 className="text-sm font-bold text-stone-900">Relance n°2 (envoi manuel)</h4>
        {hot && <span className="rounded-full bg-[#DC2626] px-2 py-0.5 text-[10px] font-black uppercase text-white">conseillée</span>}
      </div>
      <p className="text-xs text-stone-700">
        {due
          ? `Lead reçu il y a ${days} jours, sans rendez-vous.`
          : `Lead reçu il y a ${days} jour${days > 1 ? 's' : ''}. La relance n°2 est conseillée à partir du ${frDate(dueDate)} (J+${SECOND_FOLLOWUP_DAYS}).`}
      </p>
      {call && (
        <p className={`text-xs font-semibold ${declined ? 'text-rose-700' : reached ? 'text-amber-800' : 'text-stone-600'}`}>
          {declined
            ? `⚠ Ce contact a dit ne pas être intéressé (${frDateTimeShort(call.at)}) : mieux vaut ne pas le relancer.`
            : reached
              ? `⚠ Dernier appel : ${outcomeLabel(call.outcome)}, le ${frDateTimeShort(call.at)}${call.note ? ` (« ${call.note} »)` : ''}. Vérifie avant d'envoyer.`
              : `Dernier appel : ${outcomeLabel(call.outcome)}, le ${frDateTimeShort(call.at)}.`}
        </p>
      )}
      <button type="button" id="btn-prepare-second-followup" onClick={onPrepare} className={`inline-flex items-center gap-2 rounded-xl border-[3px] border-[#0B0F1F] px-4 py-2 text-sm font-black text-[#0B0F1F] shadow-[3px_3px_0_#0B0F1F] ${hot ? 'bg-[#FFD60A]' : 'bg-white'}`}>
        <MailPlus className="w-4 h-4" /> {due ? 'Préparer la relance n°2' : 'Préparer quand même'}
      </button>
      <p className="text-[11px] text-stone-500">Rien n'est envoyé tant que tu n'as pas relu le message et cliqué sur « Envoyer ».</p>
    </div>
  );
};
