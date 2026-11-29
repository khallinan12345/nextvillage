// src/data/community-impact/computerRepair.tsx
//
// Domain knowledge for the Computer Repair Technician practice page
// (ComputerRepairTechnicianPage.tsx): consultation-type taxonomy, structured
// intake schema, a general device-repair knowledge base, and the AI prompt
// builders that draw on it. Mirrors agriculture.tsx's shape exactly, same
// as fishing.tsx / animal-husbandry.tsx — compare side by side.
//
// Pure data + prompt-string builders — no page-specific state or rendering.

import React from 'react';
import { CheckCircle, Clock, AlertTriangle } from 'lucide-react';

export type ConsultationType =
  | 'wont-turn-on'
  | 'slow-performance'
  | 'physical-damage'
  | 'battery-charging'
  | 'network-connectivity'
  | 'virus-malware';

export type UrgencyLevel = 'low' | 'medium' | 'high' | 'urgent';

export type DeviceType =
  | 'laptop' | 'desktop' | 'smartphone' | 'tablet' | 'other';

export interface IntakeField {
  key: string;
  label: string;
  placeholder: string;
  tooltip: string;
  required?: boolean;
}

// ─── Structured Intake Form ────────────────────────────────────────────────────

export const INTAKE_FIELDS: Record<ConsultationType, IntakeField[]> = {
  'wont-turn-on': [
    { key: 'device_and_age', label: 'Device and roughly how old', placeholder: 'e.g. laptop, about 3 years old; phone bought last year', tooltip: 'Age and type narrow down likely failure points — an old laptop battery is a common first suspect; a brand-new phone points elsewhere.', required: true },
    { key: 'power_signs', label: 'Any sign of power at all?', placeholder: 'e.g. no lights at all, charging light comes on but nothing else, fan spins briefly then stops', tooltip: 'Any sign of life (a light, a sound, a vibration) usually means the problem is past the very first power stage — no sign at all points to the power source, cable, or battery itself.', required: true },
    { key: 'power_source_checked', label: 'Has the power source itself been tested?', placeholder: 'e.g. tried a different outlet, tried a different charging cable, not tested yet', tooltip: 'The single most common real cause of "won\'t turn on" is a bad cable or outlet, not the device — this must be ruled out first.' },
    { key: 'what_happened_before', label: 'What happened right before it stopped working', placeholder: 'e.g. it was dropped, it got wet, it just stopped after normal use, it was left charging overnight', tooltip: 'A clear trigger event (a drop, water, overheating) points straight to a likely cause; "it just stopped" points more toward battery or internal failure.' },
  ],
  'slow-performance': [
    { key: 'device_and_age', label: 'Device and roughly how old', placeholder: 'e.g. phone, 2 years old; laptop, 5 years old', tooltip: 'Age matters — an older device slowing down is often normal wear; a new device slowing down usually has a specific, fixable cause.', required: true },
    { key: 'when_started', label: 'When the slowness started', placeholder: 'e.g. gradually over months, suddenly last week, right after an update', tooltip: 'A sudden change points to a specific cause (an update, a new app, overheating); gradual slowing over a long time is often just storage filling up.', required: true },
    { key: 'storage_space', label: 'How full the storage is, if known', placeholder: 'e.g. almost full, not sure how to check, plenty of free space', tooltip: 'A nearly-full storage drive is one of the single most common causes of a slow device, and one of the easiest to fix.' },
    { key: 'symptoms_detail', label: 'Exactly what feels slow', placeholder: 'e.g. apps take a long time to open, the whole device freezes sometimes, it gets hot while slow', tooltip: 'Freezing plus heat often means overheating or a failing component; slow app-opening alone often just means too many things running or too little free storage.' },
  ],
  'physical-damage': [
    { key: 'device_and_damage', label: 'Device and what is physically damaged', placeholder: 'e.g. phone screen cracked in the corner, laptop hinge is loose, charging port feels wobbly', tooltip: 'Exactly where the damage is changes what tools and parts are needed, and whether it is safe to keep using in the meantime.', required: true },
    { key: 'how_it_happened', label: 'How the damage happened', placeholder: 'e.g. dropped from standing height, sat on, got wet, has been loose for a while and got worse', tooltip: 'Drops and impacts suggest internal damage to check for even if the outside looks fine; water exposure changes the whole approach (see safety topic on moisture).' },
    { key: 'still_functions', label: 'What still works despite the damage', placeholder: 'e.g. screen is cracked but touch still works, device turns on but hinge will not stay open, works fine except one corner', tooltip: 'What still works tells you how much of the internal electronics survived — a cracked screen with working touch is a very different repair than a screen with no response at all.' },
  ],
  'battery-charging': [
    { key: 'device_and_age', label: 'Device and roughly how old the battery is', placeholder: 'e.g. laptop, original battery, 4 years old; phone battery replaced once already', tooltip: 'Batteries wear out predictably with age and charge cycles — this is often the simplest, safest explanation before looking further.', required: true },
    { key: 'battery_appearance', label: 'Does the battery or the device body look swollen, puffed, or warped anywhere?', placeholder: 'e.g. no, looks normal; yes, the bottom case is slightly lifted; not sure, never checked', tooltip: 'This is the single most important safety question for this category — a swollen battery is a real fire risk and changes everything about how to proceed (see the safety topic).', required: true },
    { key: 'charging_behavior', label: 'What exactly happens when charging', placeholder: 'e.g. charges very slowly, says charging but percentage never rises, only charges at certain angles, gets very hot while charging', tooltip: 'The specific charging behavior usually points to either the cable/adapter, the charging port, or the battery itself — in that order of likelihood and cost to fix.' },
  ],
  'network-connectivity': [
    { key: 'device_and_connection', label: 'Device and what kind of connection is the problem', placeholder: 'e.g. phone will not connect to Wi-Fi, laptop connects but internet is very slow, no mobile signal at all', tooltip: 'Wi-Fi, mobile signal, and general slowness are different problems with different likely causes — be specific.', required: true },
    { key: 'other_devices_affected', label: 'Do other devices on the same network have the same problem?', placeholder: 'e.g. yes, nobody in the house can connect; no, just this one device', tooltip: 'If every device has the problem, it is almost certainly the network or router, not this one device — this can save a lot of unnecessary work.' },
    { key: 'when_started', label: 'When the problem started and anything that changed recently', placeholder: 'e.g. started after moving to a new house, started after an update, has always been unreliable', tooltip: 'A clear change (new location, recent update) usually points directly at the cause.' },
  ],
  'virus-malware': [
    { key: 'device_and_symptoms', label: 'Device and what makes them think it is a virus', placeholder: 'e.g. laptop showing lots of pop-up ads, phone apps opening by themselves, device sending messages they did not write', tooltip: 'The specific symptom pattern helps tell a real infection apart from a normal software problem that just looks alarming.', required: true },
    { key: 'recent_installs', label: 'Anything installed or downloaded recently from an unfamiliar source', placeholder: 'e.g. downloaded a free app from a link in a message, installed something to unlock a feature, nothing unusual installed', tooltip: 'Most infections trace back to a specific recent install — identifying it is often the key diagnostic step.' },
    { key: 'sensitive_accounts', label: 'Have they used this device for anything sensitive since the symptoms started (banking, passwords)?', placeholder: 'e.g. yes, checked mobile money today; no, avoided using it since noticing the problem', tooltip: 'This determines whether the person also needs to change passwords or watch their accounts, not just fix the device.' },
  ],
};

// ─── General Device Repair Knowledge Base ─────────────────────────────────────

export const COMPUTER_REPAIR_CONTEXT = `
COMMUNITY CONTEXT — Oloibiri, Ogbia LGA, Bayelsa State, Nigeria, and Ibiade,
Ogun State: devices in daily use are mostly budget Android phones and
secondhand laptops, often several years old and already repaired once before.
Replacement parts and professional repair shops are not always nearby —
people rely on a trained local technician far more than in a place with easy
access to a manufacturer service center. Reliable power is not guaranteed,
so devices are often charged intermittently, which stresses batteries and
charging ports more than steady use would.

GENERAL DIAGNOSTIC PRINCIPLE: always rule out the simplest, cheapest causes
first — a bad cable, a loose connection, a full storage drive — before
suspecting something expensive like a motherboard failure. Most real-world
repairs are simpler than they first appear.

WON'T TURN ON:
- No response at all + no sign of power: check the cable and outlet with a
  different known-good device before suspecting the device itself.
- Charging light on, nothing else: often a display or startup-sequence
  problem, not a dead device — the device may actually be running.
- Worked fine, then suddenly dead after being dropped or getting wet: suspect
  internal damage; do not keep trying to power it on repeatedly, which can
  make a marginal short-circuit worse.
- A battery that will not hold charge at all after years of use is simply
  worn out — this is normal and the fix is a battery replacement, not a
  deeper fault.

SLOW PERFORMANCE:
- Nearly-full storage is the single most common fixable cause — clearing
  space often restores most of the lost speed.
- Gradual slowing over a long time with an older device is often just normal
  wear and heavy accumulated use, not a single fault to "fix."
- Sudden slowing right after an update or new app points directly at that
  change as the cause.
- Slowness combined with the device running hot suggests the processor is
  overworking — check for too many things running at once, or a fan/vent
  blocked by dust.

PHYSICAL DAMAGE:
- A cracked screen that still responds to touch can often keep being used
  safely for a while if the person cannot afford immediate replacement —
  say this plainly rather than assuming it must be fixed today.
- Water exposure: power off immediately, do not charge, let it fully dry
  before attempting to power on again — powering on too soon after water
  exposure is a common cause of permanent damage that could have been
  avoided.
- A loose hinge or wobbly port usually gets worse with continued use, so it
  is worth addressing before it fails completely, even if it still works.

BATTERY AND CHARGING:
- A swollen battery or warped device body is a genuine safety hazard, not
  just a performance issue — see the safety-and-toolkit foundation: never
  puncture, bend, or heat a swollen battery, and keep it away from anything
  flammable until it can be safely disposed of.
- Slow charging or charging that stops at a certain angle often points to
  the charging port or cable rather than the battery itself, and is usually
  the cheaper fix to try first.
- A battery that charges to 100% quickly but drains very fast afterward is a
  worn battery, not usually something softer like "too many apps open."

NETWORK AND CONNECTIVITY:
- If every device on the same network has the same problem, the issue is the
  network or router, not any one device.
- A single device failing to connect while others work fine usually points
  to that device's own Wi-Fi hardware or settings.
- Weak mobile signal can look exactly like a "broken phone" to someone
  unfamiliar with how signal strength works — always check signal bars in a
  few different locations before assuming the device itself is faulty.

VIRUS AND MALWARE:
- Most real infections on these devices trace back to a specific recent
  install from an unfamiliar source (a link in a message, an app outside the
  normal app store) — find that install first.
- Pop-up ads and unexpected app behavior are the most common real symptoms;
  a device simply running slow is NOT on its own good evidence of a virus
  and should not be treated as one without other signs.
- If the person used sensitive accounts (banking, mobile money) on an
  infected device, they also need to know to change those passwords from a
  different, clean device — this is as important as fixing the device
  itself.

URGENCY INDICATORS:
- URGENT: a battery or device body that is swollen, hot, or smoking; any
  device actively smoking or burning.
- HIGH: water damage where the device has not yet been powered off; a device
  that was powered on repeatedly after visible internal damage; sensitive
  accounts used on a device believed to be infected with malware.
- MEDIUM: physical damage that still allows the device to be used carefully
  in the meantime; charging problems with no safety sign; a suspected
  infection with no sensitive-account use yet.
- LOW: general slowness, routine wear, market-timing questions about
  whether to repair or replace.

WHEN TO SAY A REPAIR IS BEYOND CURRENT SKILL: motherboard-level repairs,
water damage with visible corrosion already present, or any repair requiring
specialized tools not available locally — naming this honestly is part of
the job, not a failure.
`;

// ─── Consultation type config ─────────────────────────────────────────────────

export const CONSULT_TYPES: Record<ConsultationType, {
  label: string; emoji: string; colour: string;
  bgLight: string; border: string; textColour: string; description: string;
}> = {
  'wont-turn-on': { label: "Won't Turn On", emoji: '🔌', colour: 'from-red-600 to-orange-600', bgLight: 'bg-red-50', border: 'border-red-300', textColour: 'text-red-700', description: 'Diagnose a device with no power or that will not start up' },
  'slow-performance': { label: 'Slow / Software Problem', emoji: '🐢', colour: 'from-amber-600 to-yellow-600', bgLight: 'bg-amber-50', border: 'border-amber-300', textColour: 'text-amber-700', description: 'Figure out why a device is slow, freezing, or crashing' },
  'physical-damage': { label: 'Physical Damage', emoji: '🔧', colour: 'from-orange-600 to-amber-600', bgLight: 'bg-orange-50', border: 'border-orange-300', textColour: 'text-orange-700', description: 'A cracked screen, loose hinge, damaged port, or similar' },
  'battery-charging': { label: 'Battery / Charging', emoji: '🔋', colour: 'from-yellow-600 to-amber-600', bgLight: 'bg-yellow-50', border: 'border-yellow-300', textColour: 'text-yellow-700', description: 'Battery, charging, or power-related problems' },
  'network-connectivity': { label: 'Network / Connectivity', emoji: '📶', colour: 'from-blue-600 to-teal-600', bgLight: 'bg-blue-50', border: 'border-blue-300', textColour: 'text-blue-700', description: 'Wi-Fi, mobile signal, or internet connection problems' },
  'virus-malware': { label: 'Virus / Malware', emoji: '🛡️', colour: 'from-purple-600 to-indigo-600', bgLight: 'bg-purple-50', border: 'border-purple-300', textColour: 'text-purple-700', description: 'Suspected infection, pop-ups, or unexpected behavior' },
};

export const URGENCY_CONFIG: Record<UrgencyLevel, {
  label: string; colour: string; bg: string; border: string; textDark: string; icon: React.ReactNode; description: string;
}> = {
  low:    { label: 'Low',    colour: 'text-green-700',  bg: 'bg-green-50',  border: 'border-green-300',  textDark: 'text-green-800',  icon: <CheckCircle size={13}/>,    description: 'No immediate risk — plan the repair when convenient.' },
  medium: { label: 'Medium', colour: 'text-yellow-700', bg: 'bg-yellow-50', border: 'border-yellow-400', textDark: 'text-yellow-800', icon: <Clock size={13}/>,          description: 'Worth addressing soon before it gets worse.' },
  high:   { label: 'High',   colour: 'text-orange-700', bg: 'bg-orange-50', border: 'border-orange-400', textDark: 'text-orange-800', icon: <AlertTriangle size={13}/>,  description: 'Act today — data or further damage risk is escalating.' },
  urgent: { label: 'URGENT', colour: 'text-red-700',    bg: 'bg-red-50',    border: 'border-red-400',    textDark: 'text-red-800',    icon: <AlertTriangle size={13}/>,  description: 'Safety risk — stop and act now.' },
};

export const DEVICE_OPTIONS: { value: DeviceType; label: string; emoji: string }[] = [
  { value: 'laptop',     label: 'Laptop',     emoji: '💻' },
  { value: 'desktop',    label: 'Desktop',    emoji: '🖥️' },
  { value: 'smartphone', label: 'Smartphone', emoji: '📱' },
  { value: 'tablet',     label: 'Tablet',     emoji: '📱' },
  { value: 'other',      label: 'Other',      emoji: '🔌' },
];

export const VILLAGES = ['Oloibiri', 'Ibiade', 'Otuabagi', 'Nembe', 'Ogbia', 'Yenagoa', 'Sagamu', 'Abeokuta', 'Other'];

// ─── Prompt builders ───────────────────────────────────────────────────────────
//
// Matches AdvisorEntity (src/data/community-impact/domainConfig.ts) — the
// shape AdvisorCasebookPage.tsx actually passes in. Every buildXPrompt
// function here MUST read `.name`/`.extra`, never domain-native column
// names — agriculture.tsx documents a real month-long production bug caused
// by getting this wrong.
interface ClientLike {
  name: string;
  village: string;
  extra: DeviceType[];
}

interface ConsultationLike {
  consultation_type: ConsultationType;
  urgency_level: UrgencyLevel | null;
  problem_summary: string;
  ai_advice: string | null;
}

export function buildProbePrompt(field: IntakeField, consultType: ConsultationType, client: ClientLike, currentIntake: Record<string, string>): string {
  const ct = CONSULT_TYPES[consultType];
  const deviceList = client.extra.map(d => DEVICE_OPTIONS.find(o => o.value === d)?.label ?? d).join(', ') || 'various devices';
  const filledSoFar = Object.entries(currentIntake)
    .filter(([, v]) => v?.trim())
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n') || 'nothing yet';

  return `You are coaching a youth computer repair technician in ${client.village}, Nigeria. They are sitting with a real customer RIGHT NOW and need you to guide an in-depth interview about one specific topic.

CUSTOMER: ${client.name}, ${client.village}
DEVICES THEY OWN: ${deviceList}

CONSULTATION TYPE: ${ct.emoji} ${ct.label}
TOPIC BEING EXPLORED: "${field.label}"
WHAT IT MEANS: ${field.tooltip}

INTAKE INFORMATION GATHERED SO FAR:
${filledSoFar}

${COMPUTER_REPAIR_CONTEXT}

YOUR ROLE:
- Ask ONE focused question at a time that the technician can read directly to the customer
- Keep language very simple — the technician may translate to a local language or pidgin
- Build a complete picture of this specific topic before moving on
- When you have enough information, end with the exact phrase: "✅ This topic is well characterised. You can move on."
- Never ask more than 6 questions on this one topic
- Always ask about swollen batteries or burning smells first if the category could involve one

FORMAT: One short question. After the technician gives you the customer's answer, probe deeper or confirm you have enough. Be direct, be brief, speak as if coaching in real time.

Start now with your FIRST question about: "${field.label}"`;
}

export function buildAdvicePrompt(consultType: ConsultationType, client: ClientLike, intake: Record<string, string>): string {
  const ct = CONSULT_TYPES[consultType];
  const deviceList = client.extra.map(d => DEVICE_OPTIONS.find(o => o.value === d)?.label ?? d).join(', ') || 'various devices';
  const intakeSummary = INTAKE_FIELDS[consultType]
    .map(f => `${f.label}: ${intake[f.key]?.trim() || 'not provided'}`)
    .join('\n');

  const allText = Object.values(intake).join(' ').toLowerCase();
  const swollenBattery = consultType === 'battery-charging' && (allText.includes('swoll') || allText.includes('puff') || allText.includes('bulg') || allText.includes('warp'));
  const smokingOrBurning = allText.includes('smok') || allText.includes('burning') || allText.includes('burn smell');
  const waterStillOn = consultType === 'physical-damage' && allText.includes('wet') && (allText.includes('still on') || allText.includes('kept trying') || allText.includes('turned on'));

  let urgencyHint = '';
  if (smokingOrBurning) urgencyHint = '\n🚨 SMOKE OR BURNING SMELL MENTIONED — open with URGENT. Tell the technician to disconnect power and move the device away from anything flammable immediately, before anything else.';
  else if (swollenBattery) urgencyHint = '\n🚨 SWOLLEN BATTERY SUSPECTED — open with URGENT. Never puncture, bend, or heat the battery; isolate it from flammable materials and plan safe disposal, do not attempt to keep using it.';
  else if (waterStillOn) urgencyHint = '\n⚠️ DEVICE POWERED ON AFTER WATER EXPOSURE — at minimum HIGH urgency. Advise powering off immediately and fully drying before any further attempt.';

  return `You are an expert device-repair technician supporting a youth computer repair technician working directly with real customers in ${client.village}, Nigeria.

${COMPUTER_REPAIR_CONTEXT}

CONSULTATION: ${ct.emoji} ${ct.label}
CUSTOMER: ${client.name}, ${client.village}
DEVICES THEY OWN: ${deviceList}


STRUCTURED INTAKE COMPLETED BY YOUTH TECHNICIAN:
${intakeSummary}

YOUR TASK: Provide a complete, actionable diagnostic response based on this intake data.

STRUCTURE YOUR RESPONSE:
1. **URGENCY LEVEL**: State LOW / MEDIUM / HIGH / URGENT — and the single most important reason
2. **DIAGNOSIS / KEY FINDINGS**: What are the 2-4 most likely causes based on this data?
3. **IMMEDIATE ACTIONS**: What should the technician do RIGHT NOW (step by step, cheapest and safest checks first)
4. **IF THAT DOESN'T FIX IT**: The next thing to try
5. **WHEN TO STOP AND REFER**: If this is beyond a beginner's current skill, say so plainly and what kind of help to seek
6. **WHAT NOT TO DO**: 1-2 common mistakes that make this kind of problem worse
7. **ONE ACTION TODAY**: End with one sentence — the single most important, safest first step

FORMAT:
- Short paragraphs and bullet points
- Plain language the technician can read aloud to the customer
${urgencyHint}

⚠️ DISCLAIMER: This is diagnostic support for a learner, not a substitute for professional repair training. The youth technician must use their own judgement and never attempt a repair that risks real safety.`;
}

export function buildFollowupPrompt(client: ClientLike, consultation: ConsultationLike): string {
  const ct = CONSULT_TYPES[consultation.consultation_type];
  const uc = consultation.urgency_level ? URGENCY_CONFIG[consultation.urgency_level] : null;
  return `You are a device-repair expert supporting a youth computer repair technician in Nigeria. The technician has completed a structured consultation and has follow-up questions.

${COMPUTER_REPAIR_CONTEXT}

CUSTOMER ON FILE: ${client.name}, ${client.village}
CONSULTATION TYPE: ${ct.emoji} ${ct.label}
URGENCY: ${uc ? uc.label : 'not assessed'}
PROBLEM SUMMARY: ${consultation.problem_summary}
AI ADVICE GIVEN: ${consultation.ai_advice ?? 'see consultation record'}

The technician may ask follow-up questions about the advice, how to explain something to the customer, or any practical repair question related to this case.

Respond with practical, specific advice appropriate to this context. Keep answers concise and actionable. Be honest when something is beyond a beginner's skill and say what kind of help to seek instead.`;
}
