import { leadChannel } from "../src/utils/channel";
// Maps Supabase rows (leads + conversations + rendez_vous) to the Lead shape used by the CRM screens.

// Keys the advisor's screen may write (PATCH). Everything else in `crm` (valuation, qualification,
// score reasons, brief) belongs to the server and is never overwritten by a stale browser copy.
export const CRM_KEYS = [
  "notes",
  "tasks",
  "activities",
  "mandate",
  "nurtureStep",
  "customSequence",
  "lastAction",
  "status",
  "meetingType",
  "visit1",
  "archive",
  "visit2",
  "autoRelances",
  "callLog",
  "callbackDate",
  "callbackTime",
] as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

export function pickCrm(body: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of CRM_KEYS) if (body[k] !== undefined) out[k] = body[k];
  return out;
}

export function mapTimeframe(raw?: string | null): string {
  const t = (raw || "").toLowerCase();
  if (!t) return "Curiosité";
  if (/(imm[ée]diat|urgent|<\s*1|moins d.un mois)/.test(t)) return "< 1 mois";
  if (/curios|simple|estimation/.test(t)) return "Curiosité";
  const m = t.match(/(\d+)\s*(mois|ans?)/);
  if (m) {
    const months = m[2].startsWith("an") ? Number(m[1]) * 12 : Number(m[1]);
    if (months <= 1) return "< 1 mois";
    if (months <= 3) return "1-3 mois";
    if (months <= 6) return "3-6 mois";
    return "> 6 mois";
  }
  if (/1[-– ]?3/.test(t)) return "1-3 mois";
  if (/3[-– ]?6/.test(t)) return "3-6 mois";
  return "> 6 mois";
}

export function mapMotive(raw?: string | null): string {
  const t = (raw || "").toLowerCase();
  if (/success|h[ée]ritage/.test(t)) return "Succession";
  if (/mutation/.test(t)) return "Mutation pro";
  if (/agrandi|famil|naissance/.test(t)) return "Agrandissement";
  if (/divorce|s[ée]paration/.test(t)) return "Divorce / Séparation";
  if (/invest/.test(t)) return "Vente investissement";
  return "Autre";
}

function parisParts(iso: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const g = (t: string) => parts.find((p) => p.type === t)?.value || "00";
  return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` };
}

function relative(iso: string): string {
  const diffMin = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  const rtf = new Intl.RelativeTimeFormat("fr", { numeric: "auto" });
  if (diffMin < 60) return diffMin < 2 ? "À l'instant" : `Il y a ${diffMin} min`;
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  if (diffMin < 1440) return cap(rtf.format(-Math.round(diffMin / 60), "hour"));
  if (diffMin < 43200) return cap(rtf.format(-Math.round(diffMin / 1440), "day"));
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" });
}

export function toLead(row: any, conv?: any, rdvs: any[] = []) {
  const crm = row.crm && typeof row.crm === "object" ? row.crm : {};
  const score = Number(row.score_qualification) || 0;
  // Same thresholds as server/scoring.ts
  const derivedStatus = row.statut === "perdu" ? "COLD" : score >= 65 ? "HOT" : score >= 35 ? "WARM" : "COLD";

  const confirmed = rdvs.filter((r) => r.statut === "confirme").sort((a, b) => a.creneau.localeCompare(b.creneau));
  const upcoming = confirmed.find((r) => new Date(r.creneau).getTime() >= Date.now()) || confirmed[confirmed.length - 1];
  const meeting = upcoming ? parisParts(upcoming.creneau) : null;

  const messages: any[] = Array.isArray(conv?.messages) ? conv.messages : [];
  const history = messages.map((m, i) => ({
    id: `m-${row.id}-${i}`,
    role: m.role === "user" ? "user" : "assistant",
    content: String(m.content || ""),
    timestamp: m.timestamp && !isNaN(new Date(m.timestamp).getTime())
      ? new Date(m.timestamp).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })
      : "",
  }));

  return {
    id: row.id,
    name: row.nom,
    phone: row.telephone,
    email: row.email || "",
    address: row.adresse || undefined,
    propertyType: row.type_bien || "Bien",
    surface: Number(row.surface) || 0,
    city: row.ville_bien || "",
    postalCode: row.code_postal || undefined,
    estimatedValue: Number(row.valeur_estimee) || 0,
    motive: mapMotive(row.motif),
    timeframe: mapTimeframe(row.delai_projet),
    status: crm.status || derivedStatus,
    score,
    // R1 : réservé en ligne par le client, ou ajouté à la main par la conseillère (crm.visit1)
    meetingBooked: Boolean(meeting) || Boolean(crm.visit1?.date),
    meetingDate: meeting?.date || crm.visit1?.date,
    meetingTime: meeting?.time || crm.visit1?.time,
    meetingType: crm.meetingType || (meeting || crm.visit1?.date ? "Visite estimation à domicile" : undefined),
    visit1: crm.visit1,
    archive: crm.archive,
    createdAt: relative(row.created_at),
    createdAtIso: row.created_at,
    conversationHistory: history,
    notes: crm.notes,
    nurtureStep: crm.nurtureStep,
    customSequence: crm.customSequence,
    lastAction: crm.lastAction,
    tasks: crm.tasks,
    activities: crm.activities,
    mandate: crm.mandate,
    visit2: crm.visit2,
    valuation: crm.valuation,
    autoRelances: crm.autoRelances,
    callLog: Array.isArray(crm.callLog) ? crm.callLog : undefined,
    callbackDate: typeof crm.callbackDate === "string" ? crm.callbackDate : undefined,
    callbackTime: typeof crm.callbackTime === "string" ? crm.callbackTime : undefined,
    bookedViaMail: crm.bookedViaMail && typeof crm.bookedViaMail === "object" ? { at: String(crm.bookedViaMail.at || ""), step: String(crm.bookedViaMail.step || "") } : undefined,
    qualification: crm.qualification,
    scoreReasons: crm.scoreReasons,
    blockers: crm.blockers,
    brief: crm.brief,
    attribution: crm.attribution,
    calBookingId: upcoming?.cal_booking_id,
  };
}

// ---------- Export CSV (sauvegarde des dossiers) ----------
const CSV_HEADERS = [
  "Date de la demande", "Nom", "Téléphone", "E-mail", "Adresse", "Ville", "Type de bien", "Surface (m²)",
  "Valeur estimée (€)", "Fourchette basse (€)", "Fourchette haute (€)", "Motif", "Délai du projet", "Statut", "Score",
  "Rendez-vous (date)", "Rendez-vous (heure)", "Propriétaire", "Mandat en cours", "Occupation", "Prix espéré (€)",
  "Points de blocage", "Source (campagne)", "Notes",
];

/** Protège contre l'injection de formules dans Excel : une cellule ne doit jamais commencer par = + - @. */
function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v).replace(/\r?\n/g, " ");
  if (/^[=+\-@\t]/.test(s)) s = `'${s}`;
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function leadsToCsv(leads: ReturnType<typeof toLead>[]): string {
  const rows = leads.map((l) => {
    const a = l.attribution || {};
    const ch = leadChannel(a);
    const source = [ch.label, ch.detail].filter(Boolean).join(" / ");
    return [
      l.createdAtIso ? String(l.createdAtIso).slice(0, 16).replace("T", " ") : "",
      l.name, l.phone, l.email, l.address || "", l.city, l.propertyType, l.surface || "",
      l.estimatedValue || "", l.valuation?.lowPrice ?? "", l.valuation?.highPrice ?? "", l.motive, l.timeframe, l.status, l.score,
      l.meetingDate || "", l.meetingTime || "",
      l.qualification?.ownership || "", l.qualification?.mandate || l.mandate || "", l.qualification?.occupancy || "", l.qualification?.expectedPrice ?? "",
      (l.blockers || []).join(" | "), source, l.notes || "",
    ].map(csvCell).join(";");
  });
  // BOM UTF-8 + séparateur « ; » : s'ouvre directement dans Excel en français
  return "\ufeff" + [CSV_HEADERS.join(";"), ...rows].join("\r\n") + "\r\n";
}
