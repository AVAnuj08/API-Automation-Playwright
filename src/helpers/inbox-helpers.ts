export const IB_PREFIX = '/inbox';

/**
 * - Author: Anuj
 * - Date: 02 July 2026
 *
 * - Summary: Build the full inbox users-list filter body.
 *
 * - Description:
 * - This helper encodes the verbose filter payload required by POST /users and
 * - POST /users/atlas-search under the inbox prefix. It also preserves live spec
 * - drift: isExport is an enum string and atlas-search rejects a query field.
 *
 * - Usage:
 * - Use for inbox user listing and atlas-search tests.
 * - Pass overrides to target specific filters without duplicating the full body.
 */
export function usersListBody(overrides: Record<string, unknown> = {}) {
  return {
    page: 1,
    limit: 10,
    isExport: 'none' as const,
    searchText: '',
    applicableFilters: [],
    createdAt: { startAt: '', endsAt: '' },
    lastSeenAt: { startAt: '', endsAt: '' },
    _botWebsite: [],
    _botWhatsapp: [],
    _botTelegram: [],
    _botFacebook: [],
    _botAutomation: [],
    _agentAssigned: [],
    isOnline: false,
    status: [],
    tags: [],
    tagsV2: [],
    userInteracted: false,
    lastMessageBy: [],
    isSubscriber: false,
    segments: [],
    isLiveChatActive: false,
    ctwaNewUsers: false,
    ctwaOldUsers: false,
    ...overrides,
  };
}

/**
 * - Author: Anuj
 * - Date: 02 July 2026
 *
 * - Summary: Build the empty segment filters object required by inbox segment APIs.
 *
 * - Description:
 * - This helper returns the complete default filter structure needed by POST /segments
 * - and PUT /segments/{id}. It prevents repeated specs from drifting on required
 * - arrays, booleans, and date-range shapes.
 *
 * - Usage:
 * - Use when creating or updating inbox segments.
 * - Spread or merge targeted filter overrides near the test for readability.
 */
export function emptySegmentFilters() {
  return {
    applicableFilters: [],
    _botWebsite: [],
    _botWhatsapp: [],
    _botTelegram: [],
    _botFacebook: [],
    _botAutomation: [],
    _agentAssigned: [],
    isOnline: false,
    status: [],
    lastSeenAt: { startAt: '', endsAt: '' },
    createdAt: { startAt: '', endsAt: '' },
    tags: [],
    tagsV2: [],
    userInteracted: false,
    lastMessageBy: [],
    isSubscriber: false,
    segments: [],
    isLiveChatActive: false,
    ctwaNewUsers: false,
    ctwaOldUsers: false,
  };
}
