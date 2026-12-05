import { CHANNELS, leadChannel } from '../utils/channel';
import { tagsOf } from '../utils/archiveTags';
import { AUTO_FOLLOWUP_STEP, SECOND_FOLLOWUP_STEP } from '../data/autoFollowup';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Loader2, Euro, TrendingUp, Users, CalendarCheck, FileSignature, BadgeCheck } from 'lucide-react';
import { Lead } from '../types';

type Period = 'month' | '3m' | 'year' | 'lastyear';
const PERIODS: Array<[Period, string]> = [
  ['month', 'Ce mois'],
  ['3m', '3 derniers mois'],
  ['year', `Année ${new Date().getFullYear()}`],
  ['lastyear', `Année ${new Date().getFullYear() - 1}`],
];

const eur = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} €`;
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 1000) / 10} %` : '—');
const ratio = (a: number, b: number) => (b > 0 ? eur(a / b) : '—');
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

function periodStart(p: Period): Date | null {
  const now = new Date();
  if (p === 'month') return new Date(now.getFullYear(), now.getMonth(), 1);
  if (p === '3m') return new Date(now.getFullYear(), now.getMonth() - 2, 1);
  if (p === 'year') return new Date(now.getFullYear(), 0, 1);
  if (p === 'lastyear') return new Date(now.getFullYear() - 1, 0, 1);
  return null;
}

/** Fin (exclue) de la période ; null = jusqu'à aujourd'hui */
function periodEnd(p: Period): Date | null {
  return p === 'lastyear' ? new Date(new Date().getFullYear(), 0, 1) : null;
}

const isSold = (l: Lead) => Boolean(l.mandate?.soldDate);
const hasMandate = (l: Lead) => l.mandate?.status === 'signed' || isSold(l);
const hasVisit = (l: Lead) => l.meetingBooked || Boolean(l.visit2?.date) || hasMandate(l);
const saleFee = (l: Lead) => l.mandate?.saleFee || 0;
const isAds = (l: Lead) => leadChannel(l.attribution).key === 'ads';

const Step: React.FC<{ icon: React.ReactNode; label: string; value: number; sub: string; tone: string }> = ({ icon, label, value, sub, tone }) => (
  <div className={`flex-1 min-w-[130px] rounded-2xl border p-4 ${tone}`}>
    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">{icon}{label}</div>
    <div className="mt-1 text-3xl font-extrabold">{value}</div>
    <div className="text-xs opacity-80">{sub}</div>
  </div>
);

const Rate: React.FC<{ value: string; label: string }> = ({ value, label }) => (
  <div className="flex flex-col items-center justify-center px-1 text-center shrink-0">
    <ArrowRight className="w-4 h-4 text-stone-400 hidden md:block" />
    <span className="text-sm font-extrabold text-[#0B0F1F]">{value}</span>
    <span className="text-[10px] text-stone-500 leading-tight">{label}</span>
  </div>
);

export const StatsView: React.FC<{ leads: Lead[] }> = ({ leads }) => {
  const [period, setPeriod] = useState<Period>('3m');
  const [spend, setSpend] = useState<Record<string, number> | null>(null);
  const [month, setMonth] = useState(monthKey(new Date()));
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/stats/spend', { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((d) => setSpend(d.spend || {}))
      .catch(() => setSpend({}));
  }, []);

  useEffect(() => {
    setAmount(spend && spend[month] ? String(spend[month]) : '');
  }, [month, spend]);

  const [edits, setEdits] = useState<Record<string, string>>({});
  const saveSpendFor = async (m: string, value: number) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/stats/spend', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: m, amount: value }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setError(d.error || "L'enregistrement a échoué.");
      else {
        setSpend(d.spend || {});
        setEdits((e) => { const n = { ...e }; delete n[m]; return n; });
      }
    } catch {
      setError('Serveur injoignable.');
    } finally {
      setSaving(false);
    }
  };

  const saveSpend = () => saveSpendFor(month, Number(amount.replace(',', '.')) || 0);
  const monthLabel = (k: string) => new Date(`${k}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  const s = useMemo(() => {
    const from = periodStart(period);
    const to = periodEnd(period);
    const received = leads.filter((l) => {
      if (!from) return true;
      if (!l.createdAtIso) return !to;
      const d = new Date(l.createdAtIso);
      return d >= from && (!to || d < to);
    });
    // Tous les leads reçus comptent, archivés compris : ils ont tous été payés. Le bloc « archivés » détaille seulement ce qui a été mis de côté.
    const inPeriod = received;
    const visits = inPeriod.filter(hasVisit);
    const mandates = inPeriod.filter(hasMandate);
    const sales = inPeriod.filter(isSold);
    const revenue = sales.reduce((a, l) => a + saleFee(l), 0);
    const fromKey = from ? monthKey(from) : '';
    const budget = Object.entries(spend || {}).filter(([k]) => (!fromKey || k >= fromKey) && (!to || k < monthKey(to))).reduce((a, [, v]) => a + (Number(v) || 0), 0);
    const ads = inPeriod.filter(isAds);
    const archived = received.filter((l) => l.archive);
    const lostMandates = archived.filter((l) => l.archive?.kind === 'mandat_perdu');
    const byStage: Record<string, number> = {};
    archived.forEach((l) => { const k = l.archive!.stage; byStage[k] = (byStage[k] || 0) + 1; });
    return { received, inPeriod, visits, mandates, sales, revenue, budget, ads, archived, lostMandates, byStage };
  }, [leads, period, spend]);

  const L = s.inPeriod.length;
  const V = s.visits.length;
  const M = s.mandates.length;
  const S = s.sales.length;

  const periodLabel = PERIODS.find(([k]) => k === period)?.[1].toLowerCase() || '';
  const result = s.revenue - s.budget;
  const maxBar = Math.max(L, 1);
  const funnel: Array<{ label: string; hint: string; value: number; rate: string | null; rateLabel: string; bar: string; icon: React.ReactNode }> = [
    { label: 'Leads', hint: 'demandes reçues', value: L, rate: null, rateLabel: '', bar: 'bg-sky-500', icon: <Users className="w-4 h-4" /> },
    { label: 'Estimations', hint: 'visites d\'estimation (R1)', value: V, rate: pct(V, L), rateLabel: 'des leads', bar: 'bg-amber-500', icon: <CalendarCheck className="w-4 h-4" /> },
    { label: 'Mandats', hint: 'mandats signés', value: M, rate: pct(M, V), rateLabel: 'des estimations', bar: 'bg-violet-500', icon: <FileSignature className="w-4 h-4" /> },
    { label: 'Ventes', hint: 'ventes conclues', value: S, rate: pct(S, M), rateLabel: 'des mandats', bar: 'bg-emerald-500', icon: <BadgeCheck className="w-4 h-4" /> },
  ];
  const card = 'rounded-2xl bg-white border border-stone-200 shadow-sm';

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Statistiques</h1>
          <p className="text-sm text-stone-600">De la demande d'estimation à la vente : ce qui rapporte, et ce que ça coûte.</p>
        </div>
        <div role="tablist" aria-label="Période" className="inline-flex rounded-xl bg-stone-100 p-1">
          {PERIODS.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={period === k} onClick={() => setPeriod(k)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${period === k ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* En un coup d'œil */}
      <section aria-label="Résumé" className="rounded-2xl bg-[#0B0F1F] text-white p-5 sm:p-6 shadow-md">
        <p className="text-xs uppercase tracking-wider text-amber-300 font-bold">En un coup d'œil • {periodLabel}</p>
        <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-4">
          <div><p className="text-3xl font-extrabold">{L}</p><p className="text-xs text-slate-300">leads reçus</p></div>
          <div><p className="text-3xl font-extrabold">{S}</p><p className="text-xs text-slate-300">vente{S > 1 ? 's' : ''} conclue{S > 1 ? 's' : ''}</p></div>
          <div><p className="text-3xl font-extrabold text-amber-300">{eur(s.revenue)}</p><p className="text-xs text-slate-300">de chiffre d'affaires</p></div>
          <div><p className={`text-3xl font-extrabold ${result < 0 ? 'text-rose-300' : 'text-emerald-300'}`}>{eur(result)}</p><p className="text-xs text-slate-300">de résultat (CA − pub)</p></div>
        </div>
      </section>

      {/* Entonnoir */}
      <section aria-labelledby="funnel-title" className={`${card} p-5 sm:p-6`}>
        <h2 id="funnel-title" className="text-base font-bold text-stone-900">Du lead à la vente</h2>
        <p className="text-xs text-stone-500 mb-4">Combien de contacts passent chaque étape.</p>
        <div className="space-y-3">
          {funnel.map((f) => (
            <div key={f.label} className="grid grid-cols-[7rem_1fr_auto] sm:grid-cols-[9rem_1fr_9rem] items-center gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-bold text-stone-900">{f.icon}{f.label}</p>
                <p className="text-[11px] text-stone-500 hidden sm:block">{f.hint}</p>
              </div>
              <div className="h-8 rounded-lg bg-stone-100 overflow-hidden">
                <div className={`h-full ${f.bar} rounded-lg flex items-center justify-end pr-2 text-white text-sm font-extrabold transition-all`} style={{ width: `${Math.max((f.value / maxBar) * 100, f.value > 0 ? 8 : 0)}%` }}>
                  {f.value > 0 ? f.value : ''}
                </div>
              </div>
              <div className="text-right">
                {f.rate ? <><span className="text-sm font-extrabold text-stone-900">{f.rate}</span><span className="block text-[10px] text-stone-500 leading-tight">{f.rateLabel}</span></> : <span className="text-[11px] text-stone-400">départ</span>}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm text-stone-700 rounded-xl bg-stone-50 border border-stone-200 p-3">
          <strong>Taux global lead ⇒ vente : {pct(S, L)}.</strong> La vente se déclare dans la fiche du dossier, après la signature du mandat.
        </p>
      </section>

      {/* Argent */}
      <section aria-labelledby="cost-title" className={`${card} p-5 sm:p-6 space-y-5`}>
        <div>
          <h2 id="cost-title" className="text-base font-bold text-stone-900">Ce que ça coûte, ce que ça rapporte</h2>
          <p className="text-xs text-stone-500">Les coûts se calculent à partir du budget publicité saisi ci-dessous.</p>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-stone-50 border border-stone-200 p-4"><p className="text-[11px] font-bold uppercase text-stone-500 flex items-center gap-1"><Euro className="w-3.5 h-3.5" />Budget pub</p><p className="mt-1 text-2xl font-extrabold text-stone-900">{eur(s.budget)}</p></div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4"><p className="text-[11px] font-bold uppercase text-emerald-800">Chiffre d'affaires</p><p className="mt-1 text-2xl font-extrabold text-emerald-900">{eur(s.revenue)}</p><p className="text-[11px] text-emerald-800">commissions des ventes</p></div>
          <div className={`rounded-xl border p-4 ${result < 0 ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'}`}><p className={`text-[11px] font-bold uppercase ${result < 0 ? 'text-rose-800' : 'text-emerald-800'}`}>Résultat</p><p className={`mt-1 text-2xl font-extrabold ${result < 0 ? 'text-rose-900' : 'text-emerald-900'}`}>{eur(result)}</p><p className={`text-[11px] ${result < 0 ? 'text-rose-800' : 'text-emerald-800'}`}>CA − budget pub</p></div>
          <div className="rounded-xl bg-stone-50 border border-stone-200 p-4"><p className="text-[11px] font-bold uppercase text-stone-500 flex items-center gap-1"><TrendingUp className="w-3.5 h-3.5" />Retour pub</p><p className="mt-1 text-2xl font-extrabold text-stone-900">{s.budget > 0 ? `× ${Math.round((s.revenue / s.budget) * 10) / 10}` : '—'}</p><p className="text-[11px] text-stone-500">1 € de pub = {s.budget > 0 ? eur(s.revenue / s.budget) : '—'}</p></div>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">Coût pour obtenir…</p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {([['un lead', s.received.length], ['une estimation', s.received.filter(hasVisit).length], ['un mandat', s.received.filter(hasMandate).length], ['une vente', s.received.filter(isSold).length]] as Array<[string, number]>).map(([label, n]) => (
              <div key={label} className="rounded-xl border border-stone-200 p-3 text-center"><p className="text-xl font-extrabold text-stone-900">{ratio(s.budget, n)}</p><p className="text-[11px] text-stone-500">{label}</p></div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 p-4 sm:p-5" id="spend-editor">
          <p className="text-sm font-bold text-stone-900">Budget publicité, mois par mois</p>
          <p className="text-xs text-stone-500 mb-3">Reportez le montant dépensé dans Google Ads. Vous pouvez le corriger à tout moment : les coûts et le retour sur publicité se recalculent.</p>
          {spend === null ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <>
              <ul className="divide-y divide-stone-100">
                {Object.entries(spend).sort(([a], [b]) => b.localeCompare(a)).map(([k, v]) => {
                  const val = edits[k] ?? String(v);
                  const changed = edits[k] !== undefined && Number(edits[k].replace(',', '.')) !== Number(v);
                  return (
                    <li key={k} className="flex flex-wrap items-center gap-2 py-2">
                      <span className="w-40 text-sm font-semibold capitalize text-stone-800">{monthLabel(k)}</span>
                      <div className="relative">
                        <input
                          aria-label={`Budget de ${monthLabel(k)}`}
                          inputMode="decimal"
                          value={val}
                          onChange={(e) => setEdits((ed) => ({ ...ed, [k]: e.target.value }))}
                          onKeyDown={(e) => { if (e.key === 'Enter' && changed) void saveSpendFor(k, Number(val.replace(',', '.')) || 0); }}
                          className="w-36 rounded-lg border border-stone-300 py-1.5 pl-2.5 pr-7 text-sm"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-stone-400">€</span>
                      </div>
                      {changed && <button type="button" onClick={() => saveSpendFor(k, Number(val.replace(',', '.')) || 0)} disabled={saving} className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-stone-800 disabled:opacity-60">Enregistrer</button>}
                      {changed && <button type="button" onClick={() => setEdits((ed) => { const n = { ...ed }; delete n[k]; return n; })} className="text-xs text-stone-500 underline">Annuler</button>}
                      <button type="button" onClick={() => { if (window.confirm(`Supprimer le budget de ${monthLabel(k)} ?`)) void saveSpendFor(k, 0); }} className="ml-auto text-xs font-semibold text-rose-700 underline">Supprimer</button>
                    </li>
                  );
                })}
                {Object.keys(spend).length === 0 && <li className="py-2 text-sm text-stone-400">Aucun budget saisi pour le moment.</li>}
              </ul>
              <div className="mt-3 flex flex-wrap items-end gap-3 rounded-xl bg-stone-50 p-3">
                <div>
                  <label htmlFor="spend-month" className="block text-[10px] font-bold uppercase text-stone-500 mb-1">Ajouter un mois</label>
                  <input id="spend-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm" />
                </div>
                <div>
                  <label htmlFor="spend-amount" className="block text-[10px] font-bold uppercase text-stone-500 mb-1">Montant dépensé (€)</label>
                  <input id="spend-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className="w-36 rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm" />
                </div>
                <button type="button" id="btn-save-spend" onClick={saveSpend} disabled={saving || !amount.trim()} className="rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold px-4 py-2 disabled:opacity-60">{saving ? 'Enregistrement…' : spend[month] !== undefined ? 'Mettre à jour ce mois' : 'Ajouter'}</button>
              </div>
              {error && <p role="alert" className="mt-2 text-xs text-rose-700">{error}</p>}
            </>
          )}
        </div>
      </section>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Origine */}
        <section aria-labelledby="src-title" className={`${card} p-5 sm:p-6`}>
          <h2 id="src-title" className="text-base font-bold text-stone-900">D'où viennent les leads ?</h2>
          <div className="mt-4 space-y-4">
            {CHANNELS.map(({ key, label, bar }) => ({ key, label, bar, arr: s.inPeriod.filter((l) => leadChannel(l.attribution).key === key) })).filter((c) => c.arr.length > 0 || c.key === 'ads' || c.key === 'direct').map(({ key, label, bar, arr }) => (
              <div key={key}>
                <div className="flex justify-between text-sm"><span className="font-semibold text-stone-900">{label}</span><span className="font-extrabold">{arr.length} <span className="text-xs font-semibold text-stone-500">({pct(arr.length, L)})</span></span></div>
                <div className="h-2 rounded-full bg-stone-100 mt-1.5 overflow-hidden"><div className={`h-full ${bar}`} style={{ width: `${(arr.length / maxBar) * 100}%` }} /></div>
                <p className="text-[11px] text-stone-500 mt-1"><span className="font-bold text-sky-700">{arr.filter(hasVisit).length} rendez-vous pris{arr.length ? ` (${pct(arr.filter(hasVisit).length, arr.length)} des leads)` : ''}</span> • {arr.filter(hasMandate).length} mandat(s) • {arr.filter(isSold).length} vente(s)</p>
              </div>
            ))}
          </div>
          {(() => {
            const best = CHANNELS.map(({ key, label }) => { const a = s.inPeriod.filter((l) => leadChannel(l.attribution).key === key); return { label, n: a.length, v: a.filter(hasVisit).length }; }).filter((c) => c.n >= 3 && c.v > 0).sort((a, b) => b.v / b.n - a.v / a.n)[0];
            const viaMail = s.inPeriod.filter((l) => l.bookedViaMail);
            const mailKind = (st: string) => (st === AUTO_FOLLOWUP_STEP ? 'Mail 1 (automatique)' : st === SECOND_FOLLOWUP_STEP ? 'Mail 2 (relance)' : 'Mail de Céline');
            const kinds = Array.from(new Set(viaMail.map((l) => mailKind(l.bookedViaMail!.step))));
            const totalRdv = s.inPeriod.filter(hasVisit).length;
            return (
              <div className="mt-5 space-y-3 border-t border-stone-100 pt-4">
                {best && <p className="text-sm text-stone-700">🏆 <strong>{best.label}</strong> convertit le mieux en rendez-vous : {best.v} sur {best.n} leads ({pct(best.v, best.n)}).</p>}
                <div className="rounded-2xl bg-sky-50 border border-sky-100 p-3">
                  <p className="text-sm font-bold text-sky-900">✉️ Rendez-vous obtenus grâce aux e-mails</p>
                  <p className="mt-0.5 text-sm text-sky-900"><span className="text-2xl font-extrabold">{viaMail.length}</span> sur {totalRdv} rendez-vous{totalRdv ? ` (${pct(viaMail.length, totalRdv)})` : ''}</p>
                  {kinds.length > 0 && <p className="mt-1 text-[11px] text-sky-800">{kinds.map((k) => `${k} : ${viaMail.filter((l) => mailKind(l.bookedViaMail!.step) === k).length}`).join(' • ')}</p>}
                  <p className="mt-1 text-[11px] text-sky-800/80">Compté quand le contact réserve en cliquant le bouton d'un e-mail (relevé à partir de maintenant).</p>
                </div>
              </div>
            );
          })()}
          <p className="mt-4 text-[11px] text-stone-500">L'origine est relevée automatiquement (clic publicitaire, lien balisé ou site d'où vient le visiteur). Les leads reçus avant cette mise à jour apparaissent en « non renseigné ».</p>
        </section>

        {/* Archivés */}
        <section aria-labelledby="archive-title" className={`${card} p-5 sm:p-6`}>
          <h2 id="archive-title" className="text-base font-bold text-stone-900">Dossiers archivés &amp; mandats perdus</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-stone-50 border border-stone-200 p-3"><p className="text-2xl font-extrabold text-stone-900">{s.archived.length}</p><p className="text-[11px] text-stone-500">archivés ({pct(s.archived.length, s.received.length)} des leads reçus)</p></div>
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3"><p className="text-2xl font-extrabold text-rose-900">{s.lostMandates.length}</p><p className="text-[11px] text-rose-700">mandats perdus ({pct(s.lostMandates.length, M + s.lostMandates.filter((l) => !hasMandate(l)).length)})</p></div>
          </div>
          <p className="mt-3 text-xs text-stone-600">
            {s.archived.length === 0 ? 'Aucun dossier archivé sur la période.' : `Perdus à l'étape : ${(['lead', 'r1', 'r2', 'mandat', 'vente'] as const).map((k) => `${{ lead: 'Lead', r1: 'R1', r2: 'R2', mandat: 'Mandat', vente: 'Vente' }[k]} ${s.byStage[k] || 0}`).join(' • ')}`}
          </p>
          {s.archived.length > 0 && (() => {
            const c = new Map<string, number>();
            s.archived.forEach((l) => tagsOf(l).forEach((t) => c.set(t, (c.get(t) || 0) + 1)));
            const rows = Array.from(c.entries()).sort((a, b) => b[1] - a[1]);
            return rows.length ? (
              <p className="mt-3 flex flex-wrap gap-1.5 text-xs">{rows.map(([t, n]) => <span key={t} className="rounded-full border border-stone-300 bg-white px-2.5 py-1 font-bold text-stone-800">{t} <span className="text-stone-500">{n}</span></span>)}</p>
            ) : null;
          })()}
          {s.archived.length > 0 && (
            <ul className="mt-2 text-xs text-stone-700 space-y-1">
              {s.archived.slice(0, 6).map((l) => (
                <li key={l.id}>• <strong className="uppercase">{l.name}</strong> ({l.city}) : {l.archive!.kind === 'mandat_perdu' ? 'mandat perdu' : 'archivé'}{tagsOf(l).length ? `, ${tagsOf(l).join(' · ')}` : ''}</li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
