import type { Locale } from '../types/hostel';

export const LOCALE_OPTIONS: { code: Locale; label: string; short: string }[] = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'id', label: 'Bahasa Indonesia', short: 'ID' },
];

export interface TranslationDict {
  nav: {
    stays: string;
    tours: string;
    scooters: string;
    map: string;
    reviews: string;
    bookNow: string;
    signIn: string;
    signOut: string;
    admin: string;
    myBookings: string;
  };
  hero: {
    kicker: string;
    title: string;
    subtitle: string;
    primaryCta: string;
    secondaryCta: string;
    metricRateLabel: string;
    metricRatingLabel: string;
    metricToursLabel: string;
    metricScootersLabel: string;
  };
  stays: {
    heading: string;
    lead: string;
    perNight: string;
    available: string;
    soldOut: string;
    bookRoom: string;
    capacityPrefix: string;
  };
  tours: {
    heading: string;
    lead: string;
    difficultyLabel: string;
    durationLabel: string;
    all: string;
    easy: string;
    moderate: string;
    challenging: string;
    halfDay: string;
    fullDay: string;
    sunrise: string;
    spotsLeft: string;
    full: string;
    perPerson: string;
    hours: string;
    bookTour: string;
    emptyFilter: string;
    resetFilters: string;
  };
  scooters: {
    heading: string;
    lead: string;
    perDay: string;
    readyNow: string;
    allRented: string;
    reserveScooter: string;
    helmetNote: string;
  };
  guide: {
    heading: string;
    lead: string;
    all: string;
    culture: string;
    nature: string;
    wellness: string;
    food: string;
  };
  map: {
    heading: string;
    lead: string;
    attractions: string;
    temples: string;
    nature: string;
    cafes: string;
    loading: string;
    empty: string;
    error: string;
    retry: string;
    openInMaps: string;
    hostelLabel: string;
  };
  gallery: {
    heading: string;
    lead: string;
    galleryHero: string;
    galleryDorm: string;
    galleryTerrace: string;
    galleryCourtyard: string;
    galleryScooters: string;
    galleryWaterfall: string;
  };
  reviews: {
    heading: string;
    lead: string;
    writeReview: string;
    signInToReview: string;
    originLabel: string;
    typeLabel: string;
    commentLabel: string;
    ratingLabel: string;
    submit: string;
    cancel: string;
    saved: string;
  };
  booking: {
    title: string;
    stay: string;
    tour: string;
    scooter: string;
    selectItem: string;
    date: string;
    nights: string;
    days: string;
    quantity: string;
    guestName: string;
    guestEmail: string;
    notes: string;
    total: string;
    confirm: string;
    signInPrompt: string;
    successTitle: string;
    successBody: string;
    close: string;
    noAvailability: string;
  };
  chat: {
    openLabel: string;
    title: string;
    subtitle: string;
    placeholder: string;
    send: string;
    quickTitle: string;
    signInLive: string;
    greeting: string;
    faqs: { q: string; a: string }[];
  };
  footer: {
    address: string;
    rights: string;
    mapsNotice: string;
  };
}

export const TRANSLATIONS: Record<Locale, TranslationDict> = {
  en: {
    nav: {
      stays: 'Stay',
      tours: 'Tours',
      scooters: 'Scooters',
      map: 'Map',
      reviews: 'Reviews',
      bookNow: 'Book Now',
      signIn: 'Sign in',
      signOut: 'Sign out',
      admin: 'Admin',
      myBookings: 'My bookings',
    },
    hero: {
      kicker: 'Ubud, Bali · All ages welcome',
      title: 'Lush rice terraces, warm company, and Bali made easy.',
      subtitle:
        'Stay in handcrafted teak pods or quiet family rooms, join small guided excursions, and roll out on spotless scooters right from our sunlit courtyard.',
      primaryCta: 'Book your stay',
      secondaryCta: 'Explore tours',
      metricRateLabel: 'Nightly beds from',
      metricRatingLabel: 'Guest satisfaction',
      metricToursLabel: 'Guided spots open',
      metricScootersLabel: 'Scooters ready today',
    },
    stays: {
      heading: 'Calm rooms for solo wanderers and families alike',
      lead: 'Thoughtful teak carpentry, cool garden breezes, and step-free ground-floor options designed for every generation.',
      perNight: '/ night',
      available: 'left today',
      soldOut: 'Booked out',
      bookRoom: 'Reserve room',
      capacityPrefix: 'Up to',
    },
    tours: {
      heading: 'Guided local tours with live spot counts',
      lead: 'Small-group adventures led by Balinese hosts who know quiet trails, temple customs, and the best morning coffee stops.',
      difficultyLabel: 'Difficulty',
      durationLabel: 'Duration',
      all: 'All',
      easy: 'Easy',
      moderate: 'Moderate',
      challenging: 'Challenging',
      halfDay: 'Half day',
      fullDay: 'Full day',
      sunrise: 'Sunrise',
      spotsLeft: 'spots left',
      full: 'Waitlist',
      perPerson: '/ guest',
      hours: 'hrs',
      bookTour: 'Book tour',
      emptyFilter: 'No tours match those filters yet.',
      resetFilters: 'Show all tours',
    },
    scooters: {
      heading: 'Courtyard scooter fleet with live availability',
      lead: 'Maintained daily with twin helmets, phone mounts, and local route tips so you can ride Ubud comfortably.',
      perDay: '/ day',
      readyNow: 'ready now',
      allRented: 'All out',
      reserveScooter: 'Rent scooter',
      helmetNote: 'Valid international driving permit recommended for all riders.',
    },
    guide: {
      heading: 'Neighborhood guide within minutes of our gate',
      lead: 'Curated by our Ubud front desk for unhurried mornings, gentle walks, family kitchens, and cultural crafts.',
      all: 'All picks',
      culture: 'Culture',
      nature: 'Nature',
      wellness: 'Wellness',
      food: 'Food',
    },
    map: {
      heading: 'Interactive map of nearby Ubud attractions',
      lead: 'Powered by live Google Maps places around JoyfulJourneys. Tap any category or marker to inspect ratings and directions.',
      attractions: 'Attractions',
      temples: 'Temples',
      nature: 'Nature',
      cafes: 'Cafes',
      loading: 'Searching nearby places around Ubud...',
      empty: 'No places found for this category nearby.',
      error: 'Unable to load nearby places right now.',
      retry: 'Try again',
      openInMaps: 'Open in Google Maps',
      hostelLabel: 'JoyfulJourneys Hostel',
    },
    gallery: {
      heading: 'Life around JoyfulJourneys',
      lead: 'Golden-hour swims, bamboo bedrooms, sunrise terrace walks, and unhurried courtyard mornings.',
      galleryHero: 'Infinity plunge pool overlooking the Ubud rice valley',
      galleryDorm: 'Teak sleeping pods with garden veranda light',
      galleryTerrace: 'Small-group sunrise walk through emerald terraces',
      galleryCourtyard: 'Afternoon fruit and Balinese coffee by the pool',
      galleryScooters: 'Freshly serviced automatic scooters at our carved gate',
      galleryWaterfall: 'Jungle waterfall swimming stop on our full-day route',
    },
    reviews: {
      heading: 'Voices from travelers of every age',
      lead: 'Real notes from solo backpackers, families, and retired couples who made JoyfulJourneys their home base in Bali.',
      writeReview: 'Write a review',
      signInToReview: 'Sign in to leave a review',
      originLabel: 'City / Country',
      typeLabel: 'Traveler profile',
      commentLabel: 'Share your experience',
      ratingLabel: 'Rating',
      submit: 'Publish review',
      cancel: 'Cancel',
      saved: 'Thank you for sharing your review.',
    },
    booking: {
      title: 'Book with JoyfulJourneys',
      stay: 'Stay',
      tour: 'Guided Tour',
      scooter: 'Scooter Rental',
      selectItem: 'Selection',
      date: 'Start date',
      nights: 'Nights',
      days: 'Days',
      quantity: 'Guests / Units',
      guestName: 'Full name',
      guestEmail: 'Email address',
      notes: 'Arrival time or special requests',
      total: 'Estimated total',
      confirm: 'Confirm reservation',
      signInPrompt: 'Sign in with Google to save your booking and lock in live availability.',
      successTitle: 'Reservation received',
      successBody: 'Our Ubud desk has reserved your spot and live availability has been updated. View or manage it under My bookings.',
      close: 'Done',
      noAvailability: 'This option is currently full.',
    },
    chat: {
      openLabel: 'Chat support',
      title: 'JoyfulJourneys Desk',
      subtitle: 'Instant answers & live host chat',
      placeholder: 'Ask about check-in, tours, scooters...',
      send: 'Send',
      quickTitle: 'Quick answers',
      signInLive: 'Sign in to chat live with our Ubud desk.',
      greeting: 'Om Swastiastu! Welcome to JoyfulJourneys Ubud. Ask anything below or tap a quick topic.',
      faqs: [
        { q: 'Check-in time?', a: 'Check-in opens at 14:00 and check-out is 11:00. Early luggage drop-off and pool access are always free.' },
        { q: 'Airport shuttle?', a: 'Yes! Private cars from Ngurah Rai (DPS) to our gate take about 75–90 minutes. Add your flight number in booking notes.' },
        { q: 'Scooter license?', a: 'We recommend an International Driving Permit with motorcycle endorsement. Two sanitized helmets and ponchos are included.' },
        { q: 'All-ages friendly?', a: 'Absolutely. We have step-free ground-floor rooms, family suites, and gentle-pace tours rated easy for kids and seniors.' },
      ],
    },
    footer: {
      address: 'Ubud, Bali, Indonesia',
      rights: 'JoyfulJourneys Ubud. All rights reserved.',
      mapsNotice: 'Interactive map and nearby places powered by Google Maps Platform.',
    },
  },
  id: {
    nav: {
      stays: 'Kamar',
      tours: 'Tur',
      scooters: 'Skuter',
      map: 'Peta',
      reviews: 'Ulasan',
      bookNow: 'Pesan',
      signIn: 'Masuk',
      signOut: 'Keluar',
      admin: 'Admin',
      myBookings: 'Pesanan saya',
    },
    hero: {
      kicker: 'Ubud, Bali · Ramah semua usia',
      title: 'Sawah hijau asri, suasana hangat, dan liburan Bali yang mudah.',
      subtitle:
        'Menginap di pod kayu jati atau kamar keluarga yang tenang, ikut tur lokal berjadwal langsung, dan sewa skuter terawat dari halaman kami.',
      primaryCta: 'Pesan kamar',
      secondaryCta: 'Lihat tur',
      metricRateLabel: 'Mulai per malam',
      metricRatingLabel: 'Kepuasan tamu',
      metricToursLabel: 'Kursi tur tersedia',
      metricScootersLabel: 'Skuter siap hari ini',
    },
    stays: {
      heading: 'Kamar nyaman untuk pelancong solo dan keluarga',
      lead: 'Kayu jati buatan lokal, angin taman sejuk, dan kamar lantai dasar tanpa tangga untuk semua generasi.',
      perNight: '/ malam',
      available: 'tersedia hari ini',
      soldOut: 'Penuh',
      bookRoom: 'Pesan kamar',
      capacityPrefix: 'Hingga',
    },
    tours: {
      heading: 'Tur lokal terpandu dengan ketersediaan langsung',
      lead: 'Petualangan kelompok kecil bersama pemandu Bali yang mengenal jalur sepi, adat pura, dan kopi pagi terbaik.',
      difficultyLabel: 'Tingkat',
      durationLabel: 'Durasi',
      all: 'Semua',
      easy: 'Mudah',
      moderate: 'Sedang',
      challenging: 'Menantang',
      halfDay: 'Setengah hari',
      fullDay: 'Seharian',
      sunrise: 'Matahari terbit',
      spotsLeft: 'kursi tersisa',
      full: 'Penuh',
      perPerson: '/ orang',
      hours: 'jam',
      bookTour: 'Pesan tur',
      emptyFilter: 'Tidak ada tur yang cocok dengan filter tersebut.',
      resetFilters: 'Tampilkan semua tur',
    },
    scooters: {
      heading: 'Armada skuter siap pakai dengan stok langsung',
      lead: 'Diservis setiap hari lengkap dengan dua helm, dudukan ponsel, dan saran rute terbaik sekitar Ubud.',
      perDay: '/ hari',
      readyNow: 'unit siap',
      allRented: 'Habis disewa',
      reserveScooter: 'Sewa skuter',
      helmetNote: 'Disarankan membawa SIM C atau SIM Internasional yang berlaku.',
    },
    guide: {
      heading: 'Panduan sekitar Ubud hanya beberapa menit jalan kaki',
      lead: 'Pilihan staf kami untuk pagi santai, wisata alam ramah keluarga, kuliner rumahan, dan tradisi Bali.',
      all: 'Semua',
      culture: 'Budaya',
      nature: 'Alam',
      wellness: 'Relaksasi',
      food: 'Kuliner',
    },
    map: {
      heading: 'Peta interaktif atraksi sekitar Ubud',
      lead: 'Menampilkan tempat nyata di sekitar JoyfulJourneys dari Google Maps. Pilih kategori atau pin untuk rute dan ulasan.',
      attractions: 'Atraksi',
      temples: 'Pura',
      nature: 'Alam',
      cafes: 'Kafe',
      loading: 'Mencari tempat menarik di sekitar Ubud...',
      empty: 'Belum ada hasil untuk kategori ini.',
      error: 'Gagal memuat lokasi sekitar saat ini.',
      retry: 'Coba lagi',
      openInMaps: 'Buka di Google Maps',
      hostelLabel: 'Hostel JoyfulJourneys',
    },
    gallery: {
      heading: 'Suasana di JoyfulJourneys',
      lead: 'Kolam sore keemasan, kamar kayu jati, jalan sawah pagi, dan meja komunitas yang akrab.',
      galleryHero: 'Kolam renang menghadap lembah sawah Ubud',
      galleryDorm: 'Pod tidur kayu jati dengan cahaya taman alami',
      galleryTerrace: 'Jalan pagi kelompok kecil melintasi sawah hijau',
      galleryCourtyard: 'Buah segar dan kopi Bali di tepi kolam',
      galleryScooters: 'Skuter otomatis bersih di gerbang ukir halaman',
      galleryWaterfall: 'Berhenti berenang di air terjun tersembunyi Gianyar',
    },
    reviews: {
      heading: 'Cerita dari tamu berbagai usia',
      lead: 'Ulasan asli dari solo traveler, keluarga lintas generasi, hingga pasangan pensiunan.',
      writeReview: 'Tulis ulasan',
      signInToReview: 'Masuk untuk menulis ulasan',
      originLabel: 'Kota / Negara',
      typeLabel: 'Profil pelancong',
      commentLabel: 'Bagikan pengalaman Anda',
      ratingLabel: 'Penilaian',
      submit: 'Kirim ulasan',
      cancel: 'Batal',
      saved: 'Terima kasih telah berbagi ulasan Anda.',
    },
    booking: {
      title: 'Pesan di JoyfulJourneys',
      stay: 'Menginap',
      tour: 'Tur Terpandu',
      scooter: 'Sewa Skuter',
      selectItem: 'Pilihan',
      date: 'Tanggal mulai',
      nights: 'Malam',
      days: 'Hari',
      quantity: 'Tamu / Unit',
      guestName: 'Nama lengkap',
      guestEmail: 'Alamat email',
      notes: 'Jam tiba atau permintaan khusus',
      total: 'Perkiraan total',
      confirm: 'Konfirmasi pesanan',
      signInPrompt: 'Masuk dengan Google untuk menyimpan pesanan dan mengunci ketersediaan langsung.',
      successTitle: 'Pesanan diterima',
      successBody: 'Meja resepsionis Ubud telah mencatat pesanan Anda dan stok langsung diperbarui.',
      close: 'Selesai',
      noAvailability: 'Pilihan ini sedang penuh.',
    },
    chat: {
      openLabel: 'Bantuan chat',
      title: 'Meja JoyfulJourneys',
      subtitle: 'Jawaban instan & chat host langsung',
      placeholder: 'Tanya soal check-in, tur, skuter...',
      send: 'Kirim',
      quickTitle: 'Jawaban cepat',
      signInLive: 'Masuk untuk chat langsung dengan tim Ubud kami.',
      greeting: 'Om Swastiastu! Selamat datang di JoyfulJourneys Ubud. Silakan pilih pertanyaan atau tulis pesan.',
      faqs: [
        { q: 'Jam check-in?', a: 'Check-in mulai pukul 14:00 dan check-out pukul 11:00. Penitipan tas lebih awal gratis.' },
        { q: 'Antar-jemput bandara?', a: 'Tersedia mobil pribadi dari Bandara Ngurah Rai (DPS) sekitar 75–90 menit.' },
        { q: 'Syarat sewa skuter?', a: 'Bawa SIM yang berlaku. Dua helm bersih dan jas hujan sudah termasuk.' },
        { q: 'Cocok semua usia?', a: 'Ya! Tersedia kamar lantai dasar tanpa tangga, suite keluarga, dan tur santai.' },
      ],
    },
    footer: {
      address: 'Ubud, Bali, Indonesia',
      rights: 'JoyfulJourneys Ubud. Seluruh hak cipta dilindungi.',
      mapsNotice: 'Peta interaktif dan tempat sekitar didukung oleh Google Maps Platform.',
    },
  },
};
