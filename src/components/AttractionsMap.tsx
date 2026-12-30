import { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiIsLoaded,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin, RefreshCw, Star } from 'lucide-react';
import { UBUD_CENTER } from '../data/seedData';
import type { TranslationDict } from '../data/translations';

type PlaceCategory = 'tourist_attraction' | 'hindu_temple' | 'park' | 'cafe';

interface NearbyPlaceItem {
  id: string;
  name: string;
  address: string;
  rating: number | null;
  ratingCount: number | null;
  location: { lat: number; lng: number };
  googleMapsURI: string | null;
}

interface AttractionsMapProps {
  t: TranslationDict;
  hasMapsKey?: boolean;
}

function PlaceMarker({
  place,
  selected,
  onSelect,
  onClose,
  openLabel,
}: {
  place: NearbyPlaceItem;
  selected: boolean;
  onSelect: (id: string) => void;
  onClose: () => void;
  openLabel: string;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={place.location}
        title={place.name}
        onClick={() => onSelect(place.id)}
      >
        <Pin
          background={selected ? '#D97706' : '#14532D'}
          borderColor={selected ? '#92400E' : '#0B2616'}
          glyphColor="#FFFFFF"
          scale={selected ? 1.2 : 0.95}
        />
      </AdvancedMarker>
      {selected && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onClose}>
          <div className="p-1 text-[#14231B]">
            <h4 className="font-semibold text-sm leading-snug mb-1">{place.name}</h4>
            {place.rating !== null && (
              <div className="flex items-center gap-1 text-xs text-[#92400E] mb-1 tabular-nums">
                <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B]" aria-hidden="true" />
                <span>{place.rating.toFixed(1)}</span>
                {place.ratingCount !== null && (
                  <span className="text-[#4A5E52]">({place.ratingCount})</span>
                )}
              </div>
            )}
            <p className="text-xs text-[#4A5E52] leading-relaxed mb-2">{place.address}</p>
            {place.googleMapsURI && place.googleMapsURI.startsWith('https://') && (
              <a
                href={place.googleMapsURI}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline"
              >
                {openLabel}
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function HostelMarker({ label }: { label: string }) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={UBUD_CENTER}
        title={label}
        onClick={() => setOpen(true)}
      >
        <div className="flex items-center justify-center w-9 h-9 rounded-full bg-[#D97706] border-2 border-white shadow-md text-white">
          <MapPin className="w-4 h-4" aria-hidden="true" />
        </div>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} maxWidth={220} onCloseClick={() => setOpen(false)}>
          <div className="p-1 text-[#14231B]">
            <p className="font-semibold text-sm">{label}</p>
            <p className="text-xs text-[#4A5E52]">Ubud, Bali</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function AttractionsMap({ t, hasMapsKey = true }: AttractionsMapProps) {
  if (!hasMapsKey) {
    const bbox = `${UBUD_CENTER.lng - 0.025}%2C${UBUD_CENTER.lat - 0.02}%2C${UBUD_CENTER.lng + 0.025}%2C${UBUD_CENTER.lat + 0.02}`;
    const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${UBUD_CENTER.lat}%2C${UBUD_CENTER.lng}`;
    const osmLinkUrl = `https://www.openstreetmap.org/?mlat=${UBUD_CENTER.lat}&mlon=${UBUD_CENTER.lng}#map=14/${UBUD_CENTER.lat}/${UBUD_CENTER.lng}`;

    return (
      <section id="map" className="py-16 sm:py-24 bg-[#F5F7F4] border-t border-[#DCE4DE]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-8">
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#14231B] mb-3">
              {t.map.heading}
            </h2>
            <p className="text-base text-[#4A5E52] leading-relaxed">{t.map.hostelLabel} · Ubud, Bali</p>
          </div>
          <div className="h-[420px] sm:h-[480px] rounded-xl overflow-hidden border border-[#DCE4DE] bg-[#E5EFE8]">
            <iframe
              title="Ubud, Bali interactive map"
              src={osmEmbedUrl}
              loading="lazy"
              className="w-full h-full border-0"
            />
          </div>
          <div className="mt-4">
            <a
              href={osmLinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#14532D] hover:underline"
            >
              Open Ubud map
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>
    );
  }

  return <GoogleAttractionsMap t={t} />;
}

function GoogleAttractionsMap({ t }: { t: TranslationDict }) {
  const [category, setCategory] = useState<PlaceCategory>('tourist_attraction');
  const [places, setPlaces] = useState<NearbyPlaceItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const isLoaded = useApiIsLoaded();
  const placesLib = useMapsLibrary('places');

  const inFlightRef = useRef<{ key: string; promise: Promise<void> } | null>(null);
  const lastFetchedKeyRef = useRef<string>('');

  const categories: { id: PlaceCategory; label: string }[] = [
    { id: 'tourist_attraction', label: t.map.attractions },
    { id: 'hindu_temple', label: t.map.temples },
    { id: 'park', label: t.map.nature },
    { id: 'cafe', label: t.map.cafes },
  ];

  useEffect(() => {
    if (!isLoaded || !placesLib) return;
    const requestKey = `${category}-${retryTick}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setSelectedId(null);

    const runSearch = async () => {
      try {
        const { places: found } = await placesLib.Place.searchNearby({
          fields: [
            'id',
            'displayName',
            'location',
            'formattedAddress',
            'rating',
            'userRatingCount',
            'googleMapsURI',
          ],
          locationRestriction: {
            center: UBUD_CENTER,
            radius: 4500,
          },
          includedPrimaryTypes: [category],
          maxResultCount: 8,
          rankPreference: placesLib.SearchNearbyRankPreference.POPULARITY,
        });

        if (cancelled) return;

        interface SearchNearbyPlaceResult {
          id?: string;
          displayName?: string | null;
          formattedAddress?: string | null;
          rating?: number | null;
          userRatingCount?: number | null;
          googleMapsURI?: string | null;
          location?: {
            lat: number | (() => number);
            lng: number | (() => number);
          } | null;
        }

        const mapped: NearbyPlaceItem[] = ((found || []) as SearchNearbyPlaceResult[])
          .filter((p) => Boolean(p.location))
          .map((p, idx) => {
            const loc = p.location!;
            const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
            const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
            return {
              id: p.id || `${category}-${idx}`,
              name: p.displayName || 'Ubud Place',
              address: p.formattedAddress || 'Ubud, Bali',
              rating: typeof p.rating === 'number' ? p.rating : null,
              ratingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
              location: { lat, lng },
              googleMapsURI: p.googleMapsURI || null,
            };
          });

        setPlaces(mapped);
        lastFetchedKeyRef.current = requestKey;
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setErrorMsg(t.map.error);
        setPlaces([]);
        lastFetchedKeyRef.current = requestKey;
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    if (inFlightRef.current && inFlightRef.current.key === requestKey) {
      void inFlightRef.current.promise;
    } else {
      const promise = runSearch();
      inFlightRef.current = { key: requestKey, promise };
    }

    return () => {
      cancelled = true;
    };
  }, [isLoaded, placesLib, category, retryTick, t.map.error]);

  return (
    <section id="map" className="py-16 sm:py-24 bg-[#F5F7F4] border-t border-[#DCE4DE]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#14231B] mb-3">
              {t.map.heading}
            </h2>
            <p className="text-base text-[#4A5E52] leading-relaxed">{t.map.lead}</p>
          </div>

          <div
            role="tablist"
            aria-label="Attraction categories"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#E5EFE8] self-start"
          >
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={category === cat.id}
                onClick={() => setCategory(cat.id)}
                className={`px-3.5 py-2 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                  category === cat.id
                    ? 'bg-white text-[#14532D] shadow-sm'
                    : 'text-[#364A3E] hover:text-[#14532D]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-8 h-[420px] sm:h-[480px] rounded-xl overflow-hidden border border-[#DCE4DE] bg-[#E5EFE8]">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={UBUD_CENTER}
              defaultZoom={13}
              gestureHandling="greedy"
              mapTypeControl={false}
              streetViewControl={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              className="w-full h-full"
            >
              <HostelMarker label={t.map.hostelLabel} />
              {places.map((place) => (
                <PlaceMarker
                  key={place.id}
                  place={place}
                  selected={selectedId === place.id}
                  onSelect={(id) => setSelectedId(id)}
                  onClose={() => setSelectedId(null)}
                  openLabel={t.map.openInMaps}
                />
              ))}
            </GoogleMap>
          </div>

          <div className="lg:col-span-4 bg-white border border-[#DCE4DE] rounded-xl p-5 flex flex-col max-h-[480px]">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#DCE4DE]">
              <h3 className="font-display text-lg font-semibold text-[#14231B]">
                {categories.find((c) => c.id === category)?.label}
              </h3>
              <span className="text-xs text-[#4A5E52] tabular-nums">
                {places.length}
              </span>
            </div>

            {loading && (
              <div className="py-10 text-center text-sm text-[#4A5E52]">{t.map.loading}</div>
            )}

            {!loading && errorMsg && (
              <div className="py-8 text-center">
                <p className="text-sm text-[#92400E] mb-4">{errorMsg}</p>
                <button
                  type="button"
                  onClick={() => {
                    lastFetchedKeyRef.current = '';
                    setRetryTick((prev) => prev + 1);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#DCE4DE] text-xs font-medium text-[#14532D] hover:bg-[#F2F7F4]"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.map.retry}
                </button>
              </div>
            )}

            {!loading && !errorMsg && places.length === 0 && (
              <div className="py-10 text-center text-sm text-[#4A5E52]">{t.map.empty}</div>
            )}

            {!loading && !errorMsg && places.length > 0 && (
              <ul className="divide-y divide-[#DCE4DE] overflow-y-auto pr-1 -mr-1">
                {places.map((place) => {
                  const isActive = selectedId === place.id;
                  return (
                    <li key={place.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(place.id)}
                        className={`w-full text-left py-3 px-2 rounded-lg transition-colors ${
                          isActive ? 'bg-[#F2F7F4]' : 'hover:bg-[#F8FAF8]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-semibold text-[#14231B] leading-snug">
                            {place.name}
                          </span>
                          {place.rating !== null && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#92400E] shrink-0 tabular-nums">
                              <Star className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" aria-hidden="true" />
                              {place.rating.toFixed(1)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#4A5E52] mt-1 line-clamp-1">{place.address}</p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
