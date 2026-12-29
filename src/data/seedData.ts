import type {
  ActivityGuide,
  AdminSlot,
  Review,
  Scooter,
  SiteSettings,
  Stay,
  Tour,
} from '../types/hostel';

export const IMAGE_MAP: Record<string, string> = {
  hero: '/src/assets/images/hero_ubud_hostel_1798522523577.jpg',
  dorm: '/src/assets/images/hostel_bamboo_dorm_1798522522238.jpg',
  terrace: '/src/assets/images/ubud_rice_terrace_tour_1798522523644.jpg',
  scooter: '/src/assets/images/ubud_scooter_rental_1798522524673.jpg',
  pool: '/src/assets/images/ubud_pool_courtyard_1798522522809.jpg',
  waterfall: '/src/assets/images/ubud_waterfall_excursion_1798522523085.jpg',
};

export const GALLERY_ITEMS = [
  {
    id: 'gal-pool-view',
    imageKey: 'hero',
    captionKey: 'galleryHero',
    location: 'Terrace Pool Deck',
  },
  {
    id: 'gal-teak-pods',
    imageKey: 'dorm',
    captionKey: 'galleryDorm',
    location: 'Garden Wing',
  },
  {
    id: 'gal-rice-walk',
    imageKey: 'terrace',
    captionKey: 'galleryTerrace',
    location: 'Tegalalang Trail',
  },
  {
    id: 'gal-courtyard',
    imageKey: 'pool',
    captionKey: 'galleryCourtyard',
    location: 'Community Table',
  },
  {
    id: 'gal-scooter-line',
    imageKey: 'scooter',
    captionKey: 'galleryScooters',
    location: 'Courtyard Gate',
  },
  {
    id: 'gal-jungle-falls',
    imageKey: 'waterfall',
    captionKey: 'galleryWaterfall',
    location: 'Gianyar Valley',
  },
] as const;

export const SEED_STAYS: Stay[] = [
  {
    id: 'bamboo-pod-dorm',
    title: 'Teak Garden Pod',
    subtitle: 'Handcrafted privacy pod opening onto the garden',
    description:
      'Solid teakwood sleeping pods with blackout linen curtains, brass reading lights, personal lockers, cool quiet AC, and sliding doors to our tropical veranda.',
    roomType: 'dorm',
    pricePerNight: 22,
    capacity: 1,
    availableUnits: 9,
    totalUnits: 14,
    imageKey: 'dorm',
    highlights: 'Breakfast included · Personal locker · Fast Wi-Fi',
  },
  {
    id: 'courtyard-twin-suite',
    title: 'Courtyard Twin Room',
    subtitle: 'Peaceful private room steps from the plunge pool',
    description:
      'Bright ground-floor room ideal for friends, couples, or senior travelers seeking easy step-free access, a shaded terrace, and restful mornings.',
    roomType: 'private',
    pricePerNight: 54,
    capacity: 2,
    availableUnits: 4,
    totalUnits: 6,
    imageKey: 'pool',
    highlights: 'Step-free access · Private veranda · Daily fruit tray',
  },
  {
    id: 'terrace-family-cabana',
    title: 'Rice Terrace Family Suite',
    subtitle: 'Interconnected bamboo loft for up to four guests',
    description:
      'Spacious suite overlooking emerald paddies with one king bed, two single daybeds, extra-quiet ceiling fans, and an outdoor soaking shower.',
    roomType: 'family',
    pricePerNight: 78,
    capacity: 4,
    availableUnits: 2,
    totalUnits: 3,
    imageKey: 'hero',
    highlights: 'Sleeps 4 · Terrace views · All-ages welcome',
  },
];

export const SEED_TOURS: Tour[] = [
  {
    id: 'tegalalang-sunrise-walk',
    title: 'Tegalalang Sunrise Terrace Walk',
    summary:
      'Guided morning walk along quiet irrigation paths before the crowds arrive, paired with roasted Balinese coffee from a family farm.',
    difficulty: 'easy',
    durationCategory: 'sunrise',
    durationHours: 3,
    departureTime: '06:00',
    priceUsd: 26,
    spotsLeft: 6,
    maxSpots: 10,
    meetingPoint: 'Courtyard Tea Table',
    ageGuide: 'Ages 6–80 · Gentle pace',
    imageKey: 'terrace',
  },
  {
    id: 'hidden-waterfalls-day',
    title: 'Three Jungle Waterfalls & Village Lunch',
    summary:
      'Swim in spring-fed emerald pools, walk mossy canyon trails, and share a home-cooked Balinese buffet with our guide’s family.',
    difficulty: 'moderate',
    durationCategory: 'full-day',
    durationHours: 7,
    departureTime: '08:30',
    priceUsd: 48,
    spotsLeft: 5,
    maxSpots: 8,
    meetingPoint: 'Main Wooden Arch',
    ageGuide: 'Ages 10+ · Stone steps',
    imageKey: 'waterfall',
  },
  {
    id: 'campuhan-culture-loop',
    title: 'Campuhan Ridge & Temple Etiquette Tour',
    summary:
      'Stroll the scenic ridge trail, learn daily offering craft (canang sari), and visit a serene village water temple with sarongs provided.',
    difficulty: 'easy',
    durationCategory: 'half-day',
    durationHours: 4,
    departureTime: '09:00',
    priceUsd: 29,
    spotsLeft: 8,
    maxSpots: 12,
    meetingPoint: 'Reception Veranda',
    ageGuide: 'All ages · Shaded stops',
    imageKey: 'hero',
  },
  {
    id: 'mount-batur-ridge-trek',
    title: 'Mount Batur Dawn Volcanic Ridge',
    summary:
      'Pre-dawn guided hike along Bali’s active caldera rim with headlamps, warm breakfast steamed by volcanic vents, and optional hot springs.',
    difficulty: 'challenging',
    durationCategory: 'sunrise',
    durationHours: 6,
    departureTime: '02:15',
    priceUsd: 58,
    spotsLeft: 4,
    maxSpots: 8,
    meetingPoint: 'Front Gate Shuttle',
    ageGuide: 'Ages 14+ · Good fitness',
    imageKey: 'terrace',
  },
  {
    id: 'artisan-market-cooking',
    title: 'Morning Market & Balinese Kitchen Class',
    summary:
      'Browse local spice stalls with Chef Made, grind fresh golden turmeric paste, and cook five vibrant vegetarian or chicken dishes.',
    difficulty: 'easy',
    durationCategory: 'half-day',
    durationHours: 4,
    departureTime: '08:00',
    priceUsd: 35,
    spotsLeft: 7,
    maxSpots: 10,
    meetingPoint: 'Community Kitchen',
    ageGuide: 'All ages · Family favorite',
    imageKey: 'pool',
  },
  {
    id: 'ayung-highland-trek',
    title: 'Ayung River Gorge & Bamboo Trail',
    summary:
      'A spirited trek descending through bamboo forests, suspension bridges, and artisan carving hamlets with picnic lunch by the river.',
    difficulty: 'moderate',
    durationCategory: 'full-day',
    durationHours: 6,
    departureTime: '08:00',
    priceUsd: 44,
    spotsLeft: 3,
    maxSpots: 6,
    meetingPoint: 'Main Wooden Arch',
    ageGuide: 'Ages 12+ · Steady footing',
    imageKey: 'waterfall',
  },
];

export const SEED_SCOOTERS: Scooter[] = [
  {
    id: 'eco-110-cream',
    model: 'Honda Scoopy 110',
    engineCc: 110,
    transmission: 'Automatic',
    dailyRateUsd: 7,
    availableUnits: 6,
    totalUnits: 8,
    includes: '2 helmets · Phone mount · Rain poncho',
    idealFor: 'Ubud center, cafes & short village hops',
  },
  {
    id: 'tourer-125-forest',
    model: 'Yamaha Fazzio 125',
    engineCc: 125,
    transmission: 'Automatic',
    dailyRateUsd: 9,
    availableUnits: 5,
    totalUnits: 7,
    includes: '2 helmets · Phone mount · Surf/bag hook',
    idealFor: 'Rice terraces, temples & rolling hills',
  },
  {
    id: 'cruiser-155-gold',
    model: 'Yamaha NMAX 155',
    engineCc: 155,
    transmission: 'Automatic ABS',
    dailyRateUsd: 14,
    availableUnits: 3,
    totalUnits: 4,
    includes: '2 helmets · Under-seat storage · Full insurance option',
    idealFor: 'Two-up comfort & mountain day loops',
  },
];

export const SEED_ACTIVITIES: ActivityGuide[] = [
  {
    id: 'act-kajeng-walk',
    title: 'Kajeng Rice Field Stroll',
    category: 'nature',
    bestTime: '06:30 – 08:30',
    distanceText: '2 min walk',
    tip: 'Step straight out behind our garden for palm-lined paths, duck herders, and tiny coconut stands.',
  },
  {
    id: 'act-morning-market',
    title: 'Traditional Morning Market',
    category: 'culture',
    bestTime: '06:00 – 09:00',
    distanceText: '8 min walk',
    tip: 'Arrive early to see flower offerings and woven baskets before the afternoon souvenir stalls open.',
  },
  {
    id: 'act-garden-yoga',
    title: 'Sunrise Pavilion Movement',
    category: 'wellness',
    bestTime: '07:30 daily',
    distanceText: 'On-site deck',
    tip: 'Gentle stretching and breathwork adapted for beginners, families, and seasoned yogis alike.',
  },
  {
    id: 'act-warung-route',
    title: 'Family Warung Tasting Trail',
    category: 'food',
    bestTime: '17:30 – 20:00',
    distanceText: '10 min walk',
    tip: 'Ask our front desk for our hand-drawn map of family kitchens serving crispy tempeh and fresh satay.',
  },
  {
    id: 'act-offering-workshop',
    title: 'Canang Sari Weaving Afternoon',
    category: 'culture',
    bestTime: '15:00 Thu & Sun',
    distanceText: 'On-site garden',
    tip: 'Free for guests. Learn the meaning behind Bali’s colorful coconut-leaf flower baskets.',
  },
  {
    id: 'act-herbal-bath',
    title: 'Botanical Flower Foot Soak',
    category: 'wellness',
    bestTime: '14:00 – 19:00',
    distanceText: '5 min scooter',
    tip: 'Soothe tired hiking feet with warm lemongrass, pandan, and sea salt after exploring waterfalls.',
  },
];

export const SEED_REVIEWS: Review[] = [
  {
    id: 'rev-hannah-martin',
    userId: 'seed-guest-1',
    authorName: 'Hannah Lindholm',
    origin: 'Gothenburg, Sweden',
    travelerType: 'Solo traveler · Age 27',
    rating: 5,
    comment:
      'The teak pods felt calm and spotless, and booking the Tegalalang sunrise walk took thirty seconds. Everyone actually chats at the breakfast table.',
  },
  {
    id: 'rev-carlos-familia',
    userId: 'seed-guest-2',
    authorName: 'Mateo & Sofia Delgado',
    origin: 'Madrid, Spain',
    travelerType: 'Traveling with family',
    rating: 5,
    comment:
      'Our parents in their sixties and our two teenagers all loved JoyfulJourneys. Step-free rooms, gentle guided walks, and patient hosts.',
  },
  {
    id: 'rev-kenji-sato',
    userId: 'seed-guest-3',
    authorName: 'Kenji Takahashi',
    origin: 'Kyoto, Japan',
    travelerType: 'Retired couple',
    rating: 5,
    comment:
      'Having the interface in Japanese and renting a super-clean automatic scooter right from the courtyard made our week in Ubud effortless.',
  },
  {
    id: 'rev-amelia-putri',
    userId: 'seed-guest-4',
    authorName: 'Putri Maharani',
    origin: 'Surabaya, Indonesia',
    travelerType: 'Weekend getaway',
    rating: 5,
    comment:
      'Warm gold lighting at dusk, emerald rice views in the morning, and genuinely helpful staff in live chat whenever we needed local tips.',
  },
];

export const SEED_SETTINGS: SiteSettings = {
  welcomeNote:
    'Morning coffee and seasonal fruit are served daily from 07:00 on the terrace deck.',
  deskHours: '06:30 – 22:30 WITA daily',
  phoneDisplay: '+62 361 555 0194',
  shuttleNote: 'Private airport pickups from Ngurah Rai (DPS) available on request.',
};

export const PRIMARY_ADMIN_EMAIL = 'dody.wala@gmail.com';
export const DEFAULT_SECONDARY_ADMIN_EMAIL = 'host.editor@joyfuljourneys.id';

export const SEED_ADMIN_SLOTS: AdminSlot[] = [
  {
    slot: 'primary',
    email: PRIMARY_ADMIN_EMAIL,
    displayName: 'Dody Wala (Primary Editor)',
  },
  {
    slot: 'secondary',
    email: DEFAULT_SECONDARY_ADMIN_EMAIL,
    displayName: 'Ubud Desk Host (Second Editor)',
  },
];

export const UBUD_CENTER = { lat: -8.5069, lng: 115.2625 };
