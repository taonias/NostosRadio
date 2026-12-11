// Mirrors backend/src/Nostos.Api/Contracts (camelCase JSON, enums serialized as camelCase strings).

export type Paged<T> = { items: T[]; page: number; pageSize: number; total: number };

export type TagKind = 'genre' | 'mood';
export type EpisodeKind = 'episode' | 'podcast' | 'mixtape' | 'interview';
export type UserRole = 'listener' | 'moderator' | 'admin';
export type PickTarget = 'episode' | 'show' | 'collection' | 'url';
export type NotificationCategory = 'liveNow' | 'reminder' | 'newEpisode' | 'competition' | 'stationNews';
export type DayOfWeek = 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday';

export type Tag = { slug: string; nameEn: string; nameEl: string; kind: TagKind };
export type ShowRef = { id: string; slug: string; title: string; imageUrl: string | null };

export type Presenter = {
  id: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  bio: string | null;
  city: string | null;
  instagramUrl: string | null;
  websiteUrl: string | null;
};

export type ShowSummary = {
  id: string;
  slug: string;
  title: string;
  imageUrl: string | null;
  description: string | null;
  hosts: string[];
  genres: string[];
};

export type Slot = { day: DayOfWeek; start: string; durationMinutes: number; isReplay: boolean };

export type ScheduleItem = {
  showId: string | null;
  showSlug: string | null;
  title: string;
  imageUrl: string | null;
  hosts: string[];
  genres: string[];
  startsAt: string;
  endsAt: string;
  isLive: boolean;
  isReplay: boolean;
  isSpecial: boolean;
  isFallback: boolean;
};

export type ScheduleDay = { date: string; items: ScheduleItem[] };

export type EpisodeSummary = {
  id: string;
  slug: string;
  title: string;
  imageUrl: string | null;
  publishedAt: string;
  durationSeconds: number | null;
  kind: EpisodeKind;
  show: ShowRef;
  genres: string[];
  hasAudio: boolean;
};

export type ShowDetail = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  websiteUrl: string | null;
  hosts: Presenter[];
  tags: Tag[];
  slots: Slot[];
  upcoming: ScheduleItem[];
  latestEpisodes: EpisodeSummary[];
  episodeCount: number;
  followerCount: number;
  isFollowing: boolean;
  reminderLeadMinutes: number | null;
  allowDownloads: boolean;
  chatEnabled: boolean;
  requestsEnabled: boolean;
};

export type Track = { id: string; position: number; offsetSeconds: number | null; artist: string; title: string; label: string | null };

export type EpisodeDetail = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  publishedAt: string;
  durationSeconds: number | null;
  kind: EpisodeKind;
  show: ShowRef;
  hosts: string[];
  tags: Tag[];
  tracks: Track[];
  hasAudio: boolean;
  allowDownload: boolean;
  externalUrl: string | null;
  playCount: number;
  isLiked: boolean;
  progressSeconds: number | null;
};

export type StreamInfo = { url: string; isHls: boolean; allowDownload: boolean };

export type NowPlaying = { artist: string | null; title: string; startedAt: string | null };
export type LiveTrack = { artist: string | null; title: string; playedAt: string };

export type Live = {
  show: ScheduleItem | null;
  next: ScheduleItem | null;
  nowPlaying: NowPlaying | null;
  listeners: number | null;
  streamOnline: boolean;
  streamUrl: string;
  lowBandwidthStreamUrl: string | null;
  hlsStreamUrl: string | null;
  recentTracks: LiveTrack[];
  serverTime: string;
};

export type Pick = {
  id: string;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  targetType: PickTarget;
  target: string;
  isHero: boolean;
};

export type CollectionSummary = { id: string; slug: string; title: string; subtitle: string | null; imageUrl: string | null; episodeCount: number };
export type Collection = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  imageUrl: string | null;
  episodes: EpisodeSummary[];
};

export type Competition = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  url: string | null;
  question: string | null;
  endsAt: string | null;
  isActive: boolean;
  publishedAt: string;
  hasEntered: boolean;
};

export type StationEvent = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  venue: string | null;
  city: string | null;
  startsAt: string | null;
  imageUrl: string | null;
  ticketUrl: string | null;
  url: string | null;
};

export type Discover = {
  hero: Pick[];
  picks: Pick[];
  genres: Tag[];
  moods: Tag[];
  latest: EpisodeSummary[];
  popular: EpisodeSummary[];
  collections: CollectionSummary[];
  shows: ShowSummary[];
  events: StationEvent[];
  competitions: Competition[];
};

export type Genre = { tag: Tag; shows: ShowSummary[]; episodes: EpisodeSummary[] };
export type PresenterDetail = { presenter: Presenter; shows: ShowSummary[] };
export type TrackHit = { artist: string; title: string; episodeId: string; episodeTitle: string; offsetSeconds: number | null };

export type SearchResult = {
  shows: ShowSummary[];
  episodes: EpisodeSummary[];
  hosts: Presenter[];
  tracks: TrackHit[];
  genres: Tag[];
};

export type AppConfig = {
  station: {
    name: string;
    frequency: string;
    city: string;
    timeZone: string;
    websiteUrl: string;
    contactEmail: string | null;
    privacyPolicyUrl: string | null;
    termsUrl: string | null;
    supportUrl: string | null;
    socials: Record<string, string>;
  };
  stream: { liveUrl: string; lowBandwidthUrl: string | null; hlsUrl: string | null };
  features: {
    chat: boolean;
    trackRequests: boolean;
    downloads: boolean;
    playlists: boolean;
    competitions: boolean;
    events: boolean;
    articles: boolean;
  };
  auth: { apple: boolean; google: boolean; email: boolean };
  app: {
    minimumVersion: { ios: string; android: string };
    appStoreUrl: string | null;
    playStoreUrl: string | null;
    noticeMessage: string | null;
  };
  chat: { maxMessageLength: number };
  onDemand: { soundCloud: boolean };
};

export type AuthUser = {
  id: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
  role: UserRole;
  language: string;
  isNew: boolean;
};

export type AuthResponse = {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  user: AuthUser;
};

export type NotificationPreferences = {
  liveNow: boolean;
  reminders: boolean;
  newEpisodes: boolean;
  competitions: boolean;
  stationNews: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
};

export type Me = {
  id: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
  role: UserRole;
  language: string;
  favoriteGenres: string[];
  notifications: NotificationPreferences;
  createdAt: string;
  hasApple: boolean;
  hasGoogle: boolean;
  stats: { following: number; likes: number; playlists: number; minutesListened: number };
};

export type SavedTrack = { id: string; artist: string; title: string; episodeId: string | null; createdAt: string };
export type PlaylistSummary = { id: string; name: string; count: number; imageUrl: string | null; updatedAt: string };
export type Playlist = { id: string; name: string; episodes: EpisodeSummary[]; updatedAt: string };
export type Progress = {
  episode: EpisodeSummary;
  positionSeconds: number;
  durationSeconds: number | null;
  completed: boolean;
  updatedAt: string;
};
export type Reminder = { id: string; show: ShowRef; leadMinutes: number };
export type InboxItem = {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  deepLink: string | null;
  createdAt: string;
  isRead: boolean;
};

export type ChatMessage = { id: string; userId: string; displayName: string; text: string; showId: string | null; createdAt: string };
export type ChatSendResult = { ok: boolean; error: string | null; message: ChatMessage | null };
