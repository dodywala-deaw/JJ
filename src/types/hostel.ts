export type Locale = 'en' | 'id' | 'es' | 'fr' | 'de' | 'nl' | 'ja' | 'ko' | 'zh';

export type RoomType = 'dorm' | 'private' | 'family';
export type TourDifficulty = 'easy' | 'moderate' | 'challenging';
export type TourDurationCategory = 'half-day' | 'full-day' | 'sunrise';
export type ActivityCategory = 'culture' | 'nature' | 'wellness' | 'food';
export type BookingItemType = 'stay' | 'tour' | 'scooter';
export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export interface Stay {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  roomType: RoomType;
  pricePerNight: number;
  capacity: number;
  availableUnits: number;
  totalUnits: number;
  imageKey: string;
  highlights: string;
  lastBookingId?: string;
}

export interface Tour {
  id: string;
  title: string;
  summary: string;
  difficulty: TourDifficulty;
  durationCategory: TourDurationCategory;
  durationHours: number;
  departureTime: string;
  priceUsd: number;
  spotsLeft: number;
  maxSpots: number;
  meetingPoint: string;
  ageGuide: string;
  imageKey: string;
  lastBookingId?: string;
}

export interface Scooter {
  id: string;
  model: string;
  engineCc: number;
  transmission: string;
  dailyRateUsd: number;
  availableUnits: number;
  totalUnits: number;
  includes: string;
  idealFor: string;
  lastBookingId?: string;
}

export interface ActivityGuide {
  id: string;
  title: string;
  category: ActivityCategory;
  bestTime: string;
  distanceText: string;
  tip: string;
}

export interface Booking {
  id: string;
  userId: string;
  guestName: string;
  guestEmail: string;
  itemType: BookingItemType;
  itemId: string;
  itemTitle: string;
  startDate: string;
  daysOrNights: number;
  quantity: number;
  totalUsd: number;
  notes: string;
  status: BookingStatus;
  confirmationCode?: string;
  createdAt?: { seconds: number };
  updatedAt?: { seconds: number };
}

export interface Review {
  id: string;
  userId: string;
  authorName: string;
  origin: string;
  travelerType: string;
  rating: number;
  comment: string;
  createdAt?: { seconds: number };
}

export interface SupportThread {
  id: string;
  userId: string;
  guestName: string;
  guestEmail: string;
  lastMessage: string;
  status: 'open' | 'resolved';
  updatedAt?: { seconds: number };
}

export interface SupportMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'guest' | 'admin';
  text: string;
  createdAt?: { seconds: number };
}

export interface AdminSlot {
  slot: 'primary' | 'secondary';
  email: string;
  displayName: string;
}

export interface SiteSettings {
  welcomeNote: string;
  deskHours: string;
  phoneDisplay: string;
  shuttleNote: string;
}

export interface DemoAccessPass {
  email: string;
  note: string;
  grantedBy: string;
  expiresAt?: { seconds: number; nanoseconds?: number; toMillis?: () => number };
  maxBookings: number;
  bookingsUsed: number;
  lastBookingId?: string;
  revoked: boolean;
  updatedAt?: { seconds: number };
}
