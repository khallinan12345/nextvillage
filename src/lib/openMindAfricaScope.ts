/**
 * openMindAfricaScope — org boundary for defaults Open Mind Africa (Ghana)
 * doesn't need: Nigerian Pidgin translation/coaching (AIPidginCoachWrapper),
 * and voice output defaulting to on.
 *
 * organization_id isn't always populated for join-code signups, so callers
 * must check both organization_id and join_code_used — never organization_id
 * alone. Mirrors backToBasicsScope.ts.
 */

export const OPEN_MIND_AFRICA_ORG_ID    = '4ec05b80-a990-46a2-a112-604877edfcfa';
export const OPEN_MIND_AFRICA_JOIN_CODE = 'D4WMMA';

export const isOpenMindAfricaMember = (
  organizationId: string | null | undefined,
  joinCodeUsed: string | null | undefined,
): boolean =>
  organizationId === OPEN_MIND_AFRICA_ORG_ID ||
  joinCodeUsed?.trim() === OPEN_MIND_AFRICA_JOIN_CODE;
