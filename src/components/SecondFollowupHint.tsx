import React, { useEffect, useState } from 'react';
import { MailPlus, CheckCircle2 } from 'lucide-react';
import type { Lead } from '../types';
import { SECOND_FOLLOWUP_STEP, SECOND_FOLLOWUP_DAYS } from '../data/autoFollowup';
import { lastCall } from '../utils/callbacks';
import { frDateTimeShort } from '../utils/stage';

const DAY = 86400000;
const hasEmail = (l: Lead) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(l.email || '');

/** Dossier : une seule action, « Préparer la relance n°2 » (envoi manuel). Pas de détail : le message est relu avant l'envoi. */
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
      <div id="second-followup" className="flex items-center gap-2 rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900">
        <CheckCircle2 className="w-4 h-4 shrink-0" /> Relance n°2 envoyée{sentAt ? ` le ${frDateTimeShort(sentAt)}` : ''}
      </div>
    );
  }
  // Rien à proposer pour un dossier archivé, un rendez-vous déjà pris ou un contact sans e-mail valide
  if (lead.archive || lead.meetingBooked || !hasEmail(lead) || !lead.createdAtIso) return null;

  const days = Math.floor((Date.now() - new Date(lead.createdAtIso).getTime()) / DAY);
  const hot = days >= SECOND_FOLLOWUP_DAYS && lastCall(lead)?.outcome !== 'refus';

  return (
    <div id="second-followup" className={`flex flex-wrap items-center gap-3 rounded-2xl border-2 px-3 py-2.5 ${hot ? 'border-[#DC2626] bg-red-50/60' : 'border-stone-200 bg-white'}`}>
      <MailPlus className={`w-4 h-4 shrink-0 ${hot ? 'text-[#B91C1C]' : 'text-stone-500'}`} />
      <span className="text-sm font-bold text-stone-900">Relance n°2</span>
      {hot && <span className="rounded-full bg-[#DC2626] px-2 py-0.5 text-[10px] font-black uppercase text-white">à envoyer</span>}
      <button type="button" id="btn-prepare-second-followup" onClick={onPrepare} className={`ml-auto inline-flex items-center gap-2 rounded-xl border-[3px] border-[#0B0F1F] px-3.5 py-1.5 text-sm font-black text-[#0B0F1F] shadow-[3px_3px_0_#0B0F1F] ${hot ? 'bg-[#FFD60A]' : 'bg-white'}`}>
        <MailPlus className="w-4 h-4" /> Préparer la relance n°2
      </button>
    </div>
  );
};
