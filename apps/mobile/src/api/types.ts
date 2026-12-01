/** Shapes returned by the existing Node API (see docs/TEAM.md and Engine.state in lib/engine.mjs). */
export interface Companion { name: string; species: string; color: string; accent: string; accessory: string | null; background: string | null }
export interface Item {
  id: string; kind: 'accessory' | 'background'; name: string; tier: 'starter' | 'achievement' | 'shop' | 'paid';
  rarity: 'common' | 'uncommon' | 'rare' | null; price: number | null; howEarned: string; art: { accessory?: string; background?: string; accent?: string }; sort: number; seasonal?: boolean;
}
export interface OwnedItem { itemId: string; source: string; howEarned: string; earnedAt: string }
export interface User {
  id: string;
  name: string;
  area?: string;
  color?: string;
  fictional?: boolean;
  avatar?: string | null;
  /** Friends (and people you share a sent plan with) see it; everyone else gets null. */
  companion?: Companion | null;
}
export interface Place {
  id: string;
  name: string;
  category: string;
  area?: string;
  address?: string;
  tags?: string[];
  source?: string;
  hours?: string | null;
  price?: number | null;
  distance?: number;
  distanceSource?: string;
  lat?: number;
  lon?: number;
  provenance?: string;
  reviewCount?: number;
}
export interface PlaceDetail extends Place {
  friendScore: number | null;
  friendCount: number;
  myRating: number | null;
  saved: boolean;
  tagCounts: { tag: string; count: number }[];
  reviews: (Review & { author: User })[];
  mapEmbed?: string;
  mapsLink?: string;
}
export interface Review {
  id: string;
  userId?: string;
  placeId: string;
  quote: string;
  rating: number;
  tags: string[];
  date: string;
  synthetic?: boolean;
  likes: string[];
  photo?: string | null;
}
export interface FeedReview extends Review {
  author: User;
  place: Place;
  comments: { id: string; author: User; text: string; at?: string }[];
}
export interface Option {
  date: string;
  time: string;
  allowance: number;
  place: Place;
  activity?: Place | null;
}
export type PlanState = 'drafting' | 'negotiating' | 'awaiting_approval' | 'needs_decision' | 'invited' | 'confirmed' | 'booked' | 'cancelled';
export type Rsvp = 'in' | 'out' | 'pending' | 'reconfirm';
export interface LogEntry { userId?: string; round: number; type: string; text: string }
export interface Plan {
  id: string;
  title: string;
  state: PlanState;
  hostId: string;
  isHost: boolean;
  canRsvp: boolean;
  myRsvp?: Rsvp;
  rsvps: Record<string, Rsvp>;
  participants: User[];
  option: Option;
  previous?: Option | null;
  candidates: { place: Place; reason?: string }[];
  round: number;
  revision: number;
  log: LogEntry[];
  history: { at: string; text: string }[];
  warnings: string[];
  why: { quote: string; author: string; authorId: string; synthetic?: boolean; date: string }[];
  issue?: string;
  hasPendingChange?: boolean;
  changeBy?: User | null;
  resolved?: string[];
  suggestions?: string[];
  booking?: { reference: string; note: string } | null;
  mode: string;
  myNightRating?: number | null;
  nightRatings: { author: User; placeId: string; rating: number; quote: string }[];
  stopSaves: Record<string, number>;
  /** Hold extras. */
  rating?: number | null;
  suggestedInvitees?: { user: User; reason: string }[];
  conflicts?: { id: string; title: string; state: PlanState }[];
  proposalExpiresAt?: string | null;
  expiresAt?: string;
  guests?: { id: string; name: string; rsvp: 'pending' | 'in' | 'out' }[];
  tasteReason?: string | null;
}
export interface Recommendation {
  place: Place;
  votes: number;
  reviews: (Review & { author: User })[];
  unmatched?: string[];
  /** A line from the person's own taste.md that this pick matches: "Suggested because: jazz kick, Nov 2026". */
  tasteReason?: string | null;
}
export interface ChatMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  kind?: string;
  planId?: string;
  picks?: Recommendation[];
  unvouched?: Place[];
  friends?: User[];
  pendingId?: string;
  placeId?: string;
  rating?: number;
  draft?: Record<string, unknown> & { friends?: string[]; placeId?: string; place?: string; query?: string };
}
export interface Thread { id: string; title: string; date: string; time: string; place?: string; messages: ChatMessage[] }
export interface Match {
  place: Place;
  friends: User[];
  window?: { date: string; time: string; text: string } | null;
  rating?: { author: User; rating: number; quote: string } | null;
}
export interface Opportunity {
  id: string;
  status: string;
  interestStatus?: string;
  isOrganizer?: boolean;
  venue: Place;
  eligibleParticipantCount: number;
}
export interface Notification { id: string; unreadKey: string; title: string; body: string; at: string; href?: string }
export interface BusyBlock { id: string; date: string; title: string; start: string; end: string }
export interface Me extends User {
  onboarded: boolean;
  items: OwnedItem[];
  saved: string[];
  pendingMemory?: { id: string } | null;
  temporary: Record<string, unknown>;
  calendar?: BusyBlock[];
  private: {
    budget: number;
    dietary: string;
    preferences: string;
    interests: string;
    start: string;
    end: string;
    energy: string;
    days: string[];
    memories: { id: string; text: string }[];
  };
}
export interface Friend extends User { ratings: number; adventures: number }
export interface Person extends User { mutual: string[]; ratings: number }
export interface AppState {
  revision: number;
  me: Me;
  catalog: Item[];
  chat: ChatMessage[];
  threads?: Thread[];
  friends: Friend[];
  people: Person[];
  /** People you blocked (never people who blocked you). */
  blocked?: User[];
  requests: { from: string; fromUser: User; mutual: string[] }[];
  sent: string[];
  plans: Plan[];
  feed: FeedReview[];
  saves: { author: User; at: string; places: Place[] }[];
  myReviews: (Review & { place: Place })[];
  savedPlaces: Place[];
  matches: Match[];
  notifications?: Notification[];
  proactive?: { settings?: { enabled?: boolean; shareSavedPlaces?: boolean; allowedFriends?: string[]; notificationFrequency?: string }; opportunities?: Opportunity[] };
  activities?: Place[];
  defaultDate: string;
  media?: boolean;
  provider: { provider: string };
}
export interface Facts {
  provider?: string;
  status?: string;
  summary?: string;
  checkedAt?: string;
  sources?: { title: string; url: string }[];
  open?: boolean | null;
  date?: string;
  time?: string;
  hours?: string;
  price?: number | null;
  priceHigh?: number | null;
  website?: string;
  phone?: string;
  searchSuggestions?: string;
}
export interface PlaceMedia { photo: string | null; address: string | null; attribution: string | null }
