// src/pages/community-impact/ComputerRepairTechnicianPage.tsx
//
// Computer Repair Technician — Community Impact Track
// Thin wrapper: builds a DomainConfig from this domain's data
// (src/data/community-impact/computerRepair.tsx) and renders the shared
// AdvisorCasebookPage, the same engine already shared by Agriculture,
// Fishing, and Animal Husbandry.
//
// DB tables: computer_repair_clients / computer_repair_client_summary
//            computer_repair_consultations
//
// Route: /community-impact/computer-repair
// Activity: computer_repair_advisor

import React from 'react';
import classNames from 'classnames';
import { AdvisorCasebookPage } from '../../components/community-impact/AdvisorCasebookPage';
import { DomainConfig, IntakeField } from '../../data/community-impact/domainConfig';
import {
  ConsultationType, INTAKE_FIELDS, CONSULT_TYPES, URGENCY_CONFIG, DEVICE_OPTIONS, VILLAGES,
  buildProbePrompt, buildAdvicePrompt, buildFollowupPrompt,
} from '../../data/community-impact/computerRepair';

const detectUrgency = (text: string): string => {
  const upper = text.toUpperCase();
  if (upper.includes('URGENT')) return 'urgent';
  if (upper.includes('**HIGH**') || upper.includes('URGENCY: HIGH') || upper.includes('URGENCY LEVEL: HIGH')) return 'high';
  if (upper.includes('**MEDIUM**') || upper.includes('URGENCY: MEDIUM')) return 'medium';
  if (upper.includes('**LOW**') || upper.includes('URGENCY: LOW')) return 'low';
  return 'medium';
};

const DevicePicker: React.FC<{ value: string[]; onChange: (v: string[]) => void }> = ({ value, onChange }) => {
  const toggleDevice = (d: string) =>
    onChange(value.includes(d) ? value.filter(x => x !== d) : [...value, d]);

  return (
    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-2">Devices they own (select all that apply)</label>
      <div className="grid grid-cols-2 gap-2">
        {DEVICE_OPTIONS.map(opt => (
          <label key={opt.value} className={classNames('flex items-center gap-2 px-3 py-2.5 rounded-xl border cursor-pointer transition-colors',
            value.includes(opt.value) ? 'bg-blue-50 border-blue-400' : 'border-gray-200 hover:border-gray-300')}>
            <input type="checkbox" checked={value.includes(opt.value)} onChange={() => toggleDevice(opt.value)} className="accent-blue-600"/>
            <span className="text-lg">{opt.emoji}</span>
            <span className="text-sm font-medium text-gray-800">{opt.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
};

const config: DomainConfig = {
  domainKey: 'computer_repair',
  communityImpactSlug: 'computer-repair',
  pageName: 'ComputerRepairTechnicianPage',
  activityName: 'computer_repair_advisor',
  communityMemberRole: 'other',

  entityTable: 'computer_repair_clients',
  entitySummaryView: 'computer_repair_client_summary',
  consultationTable: 'computer_repair_consultations',
  entityIdField: 'client_id',

  entityNounSingular: 'Customer',
  dashboardTitle: 'Computer Repair Technician',
  dashboardSubtitle: 'Your repair casebook · Oloibiri & Ibiade',
  entityCardEmoji: '🧑🏿‍🔧',
  registerNamePlaceholder: 'e.g. Mr. Preye Amos',
  // No tutorial guide page built yet for this domain (optional field) — see
  // AdvisorCasebookGuidePage.tsx's CATEGORY_GUIDES for the pattern if one gets added later.

  villages: VILLAGES,
  categoryConfig: CONSULT_TYPES as unknown as DomainConfig['categoryConfig'],
  urgencyConfig: URGENCY_CONFIG as unknown as DomainConfig['urgencyConfig'],
  intakeFields: INTAKE_FIELDS as unknown as Record<string, IntakeField[]>,

  buildProbePrompt: buildProbePrompt as unknown as DomainConfig['buildProbePrompt'],
  buildAdvicePrompt: buildAdvicePrompt as unknown as DomainConfig['buildAdvicePrompt'],
  buildFollowupPrompt: buildFollowupPrompt as unknown as DomainConfig['buildFollowupPrompt'],
  detectUrgency,

  getConsultationOptions: () => Object.keys(CONSULT_TYPES) as ConsultationType[],

  extraFieldsInitial: [] as string[],
  renderExtraFields: (value, onChange) => <DevicePicker value={value} onChange={onChange} />,
  renderCategorySummary: (extra: string[]) => (extra || []).map(d => {
    const opt = DEVICE_OPTIONS.find(o => o.value === d);
    return opt ? (
      <span key={d} className="text-xs bg-gray-100 rounded-full px-2 py-0.5 text-gray-600">
        {opt.emoji} {opt.label}
      </span>
    ) : null;
  }),

  mapEntityFromRow: (row) => ({
    id: row.id,
    youth_user_id: row.youth_user_id,
    name: row.client_name,
    village: row.village,
    phone: row.phone,
    notes: row.notes,
    created_at: row.created_at,
    total_consultations: row.total_consultations,
    open_cases: row.open_cases,
    last_consultation_at: row.last_consultation_at,
    extra: row.device_types || [],
  }),
  mapEntityToInsertPayload: (form, youthUserId) => ({
    youth_user_id: youthUserId,
    client_name: form.name,
    village: form.village,
    phone: form.phone || null,
    device_types: form.extra,
    notes: form.notes || null,
  }),
  mapConsultationFromRow: (row) => ({
    id: row.id,
    entity_id: row.client_id,
    youth_user_id: row.youth_user_id,
    categoryValue: row.consultation_type,
    summary: row.problem_summary,
    aiResponse: row.ai_advice,
    urgency_level: row.urgency_level,
    youth_actions_taken: row.youth_actions_taken,
    conversation_history: row.conversation_history || [],
    follow_up_needed: row.follow_up_needed,
    follow_up_date: row.follow_up_date,
    follow_up_notes: row.follow_up_notes,
    resolved: row.resolved,
    resolved_at: row.resolved_at,
    resolution_outcome: row.resolution_outcome,
    resolution_narrative: row.resolution_narrative,
    resolution_value_amount: row.resolution_value_amount,
    resolution_value_unit: row.resolution_value_unit,
    resolution_value_label: row.resolution_value_label,
    created_at: row.created_at,
  }),
  mapConsultationToInsertPayload: (args) => ({
    youth_user_id: args.youthUserId,
    client_id: args.entity.id,
    consultation_type: args.categoryValue,
    problem_summary: args.summary,
    ai_advice: args.aiResponse,
    urgency_level: args.urgency,
    youth_actions_taken: args.youthActionsTaken,
    conversation_history: [],
    follow_up_needed: args.followUpNeeded,
    follow_up_date: args.followUpDate,
    follow_up_notes: args.followUpNotes,
    resolved: false,
  }),

  backgroundImage: '/background_agriculture_consulting.png',
  bgOverlayGradient: 'from-slate-900/70 via-blue-900/60 to-indigo-900/65',
  headerIconGradient: 'from-blue-600 to-indigo-600',
  headerEmoji: '🔧',
  addButtonGradient: 'from-blue-600 to-indigo-600',
  focusRingClass: 'focus:ring-blue-400',
  accentTextClass: 'text-blue-700',
  accentBgClass: 'bg-blue-50',
  probeAccent: {
    headerBg: 'bg-blue-50', labelText: 'text-blue-500', titleText: 'text-blue-900',
    bannerBg: 'bg-blue-900', bannerText: 'text-blue-100',
    userBubbleBg: 'bg-blue-600', assistantBubbleBg: 'bg-blue-50', assistantBubbleBorder: 'border-blue-100',
    assistantLabelText: 'text-blue-400', userLabelText: 'text-blue-200', dotColor: 'bg-blue-400',
    sendBg: 'bg-blue-600', sendHoverBg: 'hover:bg-blue-700', moveOnBg: 'bg-indigo-600', moveOnHoverBg: 'hover:bg-indigo-700',
  },
  challengeAccent: {
    available: { bg: 'bg-blue-900/80', border: 'border-blue-400/50', iconBg: 'bg-blue-400/20', iconText: 'text-blue-300', labelText: 'text-blue-300', pillBg: 'bg-blue-400/20', pillText: 'text-blue-200', bodyText: 'text-blue-100', buttonBg: 'bg-blue-500', buttonHoverBg: 'hover:bg-blue-400' },
    active: { bg: 'bg-indigo-900/80', border: 'border-indigo-400/50', iconBg: 'bg-indigo-400/20', iconText: 'text-indigo-300', labelText: 'text-indigo-300', pillBg: 'bg-indigo-400/20', pillText: 'text-indigo-200', bodyText: 'text-indigo-100', missionBg: 'bg-indigo-800/60', missionLabelText: 'text-indigo-300', missionText: 'text-indigo-100', buttonBg: 'bg-indigo-500', buttonHoverBg: 'hover:bg-indigo-400' },
    resultAccent: 'cyan',
  },

  // No offline tool has been built for this pathway yet — say so honestly
  // rather than link to something that doesn't exist (see public/offline-computer-repair-advisor.html).
  offlineToolUrl: '/offline-computer-repair-advisor.html',
  offlineToolDescription: "Offline mode hasn't been built yet for Computer Repair — for now, this tool needs an internet connection. Everything you enter while online still saves to your own account.",
  offlineTips: [
    'Always ask about a swollen or warped battery first — this is the one safety question that changes everything else',
    'Complete required fields (marked *) — especially what kind of power sign the device shows, if any',
    'If smoke or a burning smell is mentioned at any point, stop and treat it as urgent immediately',
    'The Consultation Record at the end can be read aloud to the customer as a plain-language explanation',
  ],
  offlineModalTitle: 'Computer Repair Advisor — Offline',

  thirdStatCard: { label: 'This Month', icon: '📅', compute: (entities) => entities.filter(e => e.last_consultation_at && new Date(e.last_consultation_at) > new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)).length },

  disclaimer: 'This AI advice is diagnostic support for a learner, not a substitute for professional repair training. The youth technician must use their own judgement and never attempt a repair that risks real safety.',
};

const ComputerRepairTechnicianPage: React.FC = () => <AdvisorCasebookPage config={config} />;

export default ComputerRepairTechnicianPage;
