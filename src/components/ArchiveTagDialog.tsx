import React, { useState } from 'react';
import { canonTag, sameTag } from '../utils/archiveTags';

interface Props {
  title: string;
  /** Tags connus (par défaut + déjà utilisés) */
  known: string[];
  initialTags?: string[];
  initialNote?: string;
  confirmLabel: string;
  onConfirm: (tags: string[], note: string) => void;
  onCancel: () => void;
}

/** Fenêtre d'archivage : on coche un ou plusieurs tags, on peut en créer un nouveau, et ajouter une note libre. */
export const ArchiveTagDialog: React.FC<Props> = ({ title, known, initialTags = [], initialNote = '', confirmLabel, onConfirm, onCancel }) => {
  const [tags, setTags] = useState<string[]>(initialTags);
  const [created, setCreated] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState(initialNote);

  const options = [...known, ...created.filter((c) => !known.some((k) => sameTag(k, c)))];
  const has = (t: string) => tags.some((x) => sameTag(x, t));
  const toggle = (t: string) => setTags((cur) => (has(t) ? cur.filter((x) => !sameTag(x, t)) : [...cur, t]));
  const addDraft = () => {
    const t = canonTag(draft);
    if (!t) return;
    const existing = options.find((o) => sameTag(o, t));
    if (!existing) setCreated((c) => [...c, t]);
    if (!has(existing || t)) setTags((cur) => [...cur, existing || t]);
    setDraft('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={title} onClick={onCancel}>
      <div className="w-full max-w-md rounded-3xl border-[3px] border-[#0B0F1F] bg-white p-5 shadow-[6px_6px_0_#0B0F1F]" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-extrabold text-[#0B0F1F]">{title}</h3>
        <p className="mt-1 text-xs text-stone-500">Choisissez un ou plusieurs tags : ils serviront de filtre dans « Archivés ».</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {options.map((t) => (
            <button key={t} type="button" aria-pressed={has(t)} onClick={() => toggle(t)} className={`rounded-full border-2 px-3 py-1.5 text-sm font-bold ${has(t) ? 'border-[#0B0F1F] bg-[#0B0F1F] text-white' : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'}`}>
              {has(t) ? '✓ ' : ''}{t}
            </button>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addDraft(); } }} maxLength={40} placeholder="Créer mon propre tag…" aria-label="Créer un tag" className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm" />
          <button type="button" onClick={addDraft} disabled={!draft.trim()} className="rounded-xl bg-stone-900 px-3 py-2 text-sm font-bold text-white disabled:opacity-40">+ Ajouter</button>
        </div>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Note (facultatif)" aria-label="Note" className="mt-3 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" />
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-full border border-stone-300 px-4 py-2 text-sm font-bold text-stone-700 hover:bg-stone-50">Annuler</button>
          <button type="button" onClick={() => onConfirm(draft.trim() ? Array.from(new Set([...tags, canonTag(draft)])) : tags, note.trim())} className="rounded-full bg-[#2B4BFF] px-4 py-2 text-sm font-bold text-white hover:bg-[#1E3AD1]">{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
};
