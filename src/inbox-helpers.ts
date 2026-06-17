export const IB_PREFIX = '/inbox';

// Full filters body required by POST /users and POST /users/atlas-search
// SPEC DRIFT: isExport is enum 'none'|'all'|'filtered'|'segment', not boolean
// atlas-search: omit `query` field (not allowed)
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

// Full filters object required by POST /segments and PUT /segments/{id}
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
