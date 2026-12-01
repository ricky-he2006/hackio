/** The engine's working state. PgStore loads it from Postgres and writes back only what changed; MemoryStore keeps it in memory. */

export type Weekday = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
export type Energy = 'low' | 'medium' | 'high';

export interface Memory { id: string; text: string; patch: Partial<PrivateContext>; previous: Partial<PrivateContext>; at: string }
/** Only this person's agent reads these values. Other users never receive them. */
export interface PrivateContext {
  budget: number; dietary: string; preferences: string; interests: string;
  start: string; end: string; energy: Energy; days: Weekday[]; memories: Memory[];
  /** Unanswered holds (proposals and invitations) expire after this many hours. 6–168, default 48. */
  holdExpiryHours?: number;
}
export interface BusyBlock { id: string; date: string; start: string; end: string; title: string }
export interface ProactiveSettings {
  enabled: boolean; shareSavedPlaces: boolean; allowedFriends: string[];
  notificationFrequency: 'daily' | 'often' | 'never'; quietHours: { start: string; end: string };
  useAvailability: boolean; useBudget: boolean; dismissed: string[];
}
export interface ChatMessage { id: string; role: 'user' | 'agent'; text: string; at: string; kind?: string; planId?: string; [extra: string]: unknown }
export interface Thread { createdAt: string; messages: ChatMessage[] }
export interface PendingMemory { id: string; text: string; patch: Partial<PrivateContext> }

export type Species = 'blob' | 'bear' | 'bunny' | 'frog' | 'duck' | 'pup';
/** The person's companion. accessory/background are owned item ids. */
export interface Companion { name: string; species: Species; color: string; accent: string; accessory: string | null; background: string | null }
export interface Item {
  id: string; kind: 'accessory' | 'background'; name: string; tier: 'starter' | 'achievement' | 'shop' | 'paid';
  rarity: 'common' | 'uncommon' | 'rare' | null; price: number | null; howEarned: string;
  art: { accessory?: string; background?: string; accent?: string }; sort: number; startsAt?: string | null; endsAt?: string | null; seasonal?: boolean;
}
export interface OwnedItem { itemId: string; source: 'starter' | 'achievement' | 'shop' | 'reward' | 'paid'; detail: string | null; earnedAt: string }

export interface User {
  id: string; name: string; area: string; color: string;
  /** Seeded demo people. They have no login and cannot be planned with. */
  fictional: boolean;
  friends: string[]; private: PrivateContext; temporary?: Partial<PrivateContext>; calendar?: BusyBlock[];
  chat: ChatMessage[]; threads?: Record<string, Thread>; pendingMemory: PendingMemory | null;
  saved: string[]; savedAt?: Record<string, string>; hiddenMatches?: Record<string, number>;
  onboarded?: boolean; proactive: ProactiveSettings; avatarVersion?: string | null; lastQuery?: string;
  companion?: Companion | null; items?: OwnedItem[];
  notify?: NotifyPrefs;
}
/** Push preferences. Times are local (America/New_York in v1). */
export interface NotifyPrefs { enabled: boolean; digestTime: string; quietStart: string; quietEnd: string; todayReminders: boolean; habitReminders: boolean; habitTime: string }

export interface Place {
  id: string; name: string; category: string; area: string; address: string; tags: string[];
  source: string | null; osmUrl?: string; hours: string | null; price: number | null;
  distance?: number; distanceSource?: string; lat?: number; lon?: number; provenance: string;
}
export interface Comment { id: string; userId: string; text: string; at: string }
export interface Review {
  id: string; userId: string; placeId: string; quote: string; rating: number; tags: string[]; date: string;
  synthetic: boolean; likes: string[]; comments?: Comment[]; photoVersion?: string | null; planId?: string;
}

export interface Facts {
  status: 'sourced' | 'unverified' | 'unavailable'; summary: string; sources: { title: string; url: string }[];
  checkedAt: string | null; open?: boolean | null; price?: number | null; priceHigh?: number | null; dietary?: string[];
  hours?: string | null; provider?: string; website?: string | null; phone?: string | null; searchSuggestions?: string | null;
  date?: string; time?: string; activity?: Facts | null;
}
export interface PlanOption { place: Place; date: string; time: string; allowance: number; activity: Place | null }
export interface LogEntry { id: string; round: number; userId?: string; type: string; text: string; at: string }
export interface Candidate { placeId: string; reason: string; rank?: number }
export interface Suggestion { text: string; option: Record<string, unknown> }
export type PlanState = 'drafting' | 'negotiating' | 'awaiting_approval' | 'needs_decision' | 'invited' | 'confirmed' | 'booked' | 'cancelled';
export type Rsvp = 'in' | 'out' | 'pending' | 'reconfirm';
export interface Plan {
  id: string; hostId: string; participants: string[]; title: string; state: PlanState; round: number; revision: number;
  option: PlanOption; previous?: PlanOption | null; previousFacts?: Facts | null; facts?: Facts | null;
  candidates: Candidate[]; overrides: Record<string, Partial<PrivateContext>>; rsvps: Record<string, Rsvp>;
  log: LogEntry[]; history: { text: string; at: string }[]; warnings: string[];
  createdAt: string; invitedOnce: boolean; invitedAt?: string; expiresAt?: string; approvedRevision?: number | null;
  mode: string; query: string; issue?: string | null; changeBy?: string | null;
  booking?: { reference: string; simulated: boolean; note: string } | null;
  suggestions?: Suggestion[]; suggestionsFor?: number;
  /** When an unapproved proposal lapses (host's hold expiry setting). */
  proposalExpiresAt?: string;
  /** People the host invited who aren't on Disco. They RSVP on a web page by link; their constraints aren't checked. */
  guests?: Guest[];
}
export interface Guest { id: string; name: string; token: string; rsvp: 'pending' | 'in' | 'out'; at?: string }

export interface Block { by: string; target: string; at: string }
export type ReportTarget = 'take' | 'photo' | 'username' | 'companion_name' | 'comment';
export interface Report { id: string; by: string; targetType: ReportTarget; targetId: string; targetUserId: string | null; reason: string; at: string }
/** via 'invite': sent from the recipient's invite link (the recipient is the inviter). */
export interface FriendRequest { id: string; from: string; to: string; createdAt?: string; via?: 'invite' }
export interface Activity { type: 'save'; userId: string; placeId: string; at: string }
export interface Negotiation { by: string; friend: string; at: string }
export interface OpportunityParticipant { userId: string; eligibilityStatus: 'eligible' | 'declined'; interestStatus: 'pending' | 'accepted' | 'deferred' | 'declined'; consentTimestamp: string | null }
export interface OpportunityMessage { id: string; opportunityId: string; planId?: string; senderAgentId: string; recipientAgentId: string; messageType: string; round: number; payload: Record<string, unknown>; createdAt: string }
export interface Opportunity {
  id: string; key: string; venueId: string; triggerType: 'shared_venue'; score: number;
  status: 'awaiting_interest' | 'deferred' | 'consented' | 'negotiating' | 'proposal_ready' | 'superseded' | 'cancelled' | 'expired';
  participants: OpportunityParticipant[]; messages: OpportunityMessage[]; organizerId?: string | null; planId?: string;
  createdAt: string; expiresAt: string;
}
export interface ProactiveNotification { id: string; userId: string; opportunityId: string; type: 'interest_check'; status: 'unread' | 'dismissed'; createdAt: string }

export interface State {
  version: number; revision: number;
  users: Record<string, User>; places: Record<string, Place>; reviews: Review[]; plans: Plan[];
  facts: Record<string, Facts>; requests: FriendRequest[]; opportunities: Opportunity[];
  blocks?: Block[]; reports?: Report[];
  /** Item catalog, loaded from the items table (managed by migrations, never written by the server). */
  items?: Record<string, Item>;
  proactiveNotifications?: ProactiveNotification[]; activity?: Activity[]; negotiations?: Negotiation[];
  googleIds?: Record<string, string>; googleIdsRule?: string; createdAt?: string;
}

export interface StoredImage { type: string; data: Buffer }
/** What the engine needs from storage. Mutations happen on `data`; `save()` persists them and pings listeners. */
export interface Store {
  data: State;
  save(): void;
  listeners: Set<(revision: number) => void>;
  setAvatar(userId: string, type: string, data: Buffer): void;
  avatar(userId: string): StoredImage | null;
  removeAvatar(userId: string): void;
  setReviewPhoto(reviewId: string, type: string, data: Buffer): void;
  reviewPhoto(reviewId: string): StoredImage | null;
  removeReviewPhoto(reviewId: string): void;
}

/** A user as other people see them: no private context, ever. */
export interface PublicUser { id: string; name: string; area: string; color: string; fictional: boolean; avatar: string | null; companion?: Companion | null }
