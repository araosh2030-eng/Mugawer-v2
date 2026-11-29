import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Loader2,
  MapPin,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getCitizenCopy } from '../citizenI18n';
import {
  ACTIVE_EGYPT_GOVERNORATES,
  SERVICE_AREA_UNAVAILABLE_MESSAGE,
  checkServiceArea,
  type ServiceAreaCheckResult,
} from '../../config/serviceAreas';
import {
  getCurrentDevicePosition,
  reverseGeocode,
  searchAddress,
  type GeoResolvedLocation,
  type GeoSearchSuggestion,
} from '../../services/geoService';

export interface MapLocationChange {
  address: string;
  lat: number | null;
  lng: number | null;
  governorate?: string;
  countryCode?: string;
  publicArea?: string;
  serviceAreaAllowed?: boolean;
}

interface MapPinPreviewProps {
  address: string;
  lat: number | null;
  lng: number | null;
  onChange: (next: MapLocationChange) => void;
  addressLabel?: string;
  placeholder?: string;
  inputId?: string;
  error?: string;
  /**
   * When true (default), enforces Egypt 10-governorate service-area validation and shows
   * the friendly out-of-area blocker banner.
   */
  enforceServiceArea?: boolean;
  /**
   * When true (e.g. Exchange Store public listing), fills the text input with the public area
   * name only (neighborhood/governorate) instead of full street address, keeping coordinates private.
   */
  publicAreaOnly?: boolean;
}

const DEFAULT_EGYPT_CENTER: [number, number] = [30.0444, 31.2357]; // Cairo

function createBrandPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'mugawer-leaflet-pin',
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
        <div style="width:36px;height:36px;border-radius:999px;background:#0F5B4A;border:3px solid #FFD60A;box-shadow:0 6px 16px rgba(10,66,55,0.42);display:flex;align-items:center;justify-content:center;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFD60A" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
            <circle cx="12" cy="10" r="3"/>
          </svg>
        </div>
        <div style="width:10px;height:4px;border-radius:999px;background:rgba(18,53,44,0.35);margin-top:2px;"></div>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export function MapPinPreview({
  address,
  lat,
  lng,
  onChange,
  addressLabel,
  placeholder,
  inputId = 'citizen-address-input',
  error,
  enforceServiceArea = true,
  publicAreaOnly = false,
}: MapPinPreviewProps) {
  const { lang } = useApp();
  const c = getCitizenCopy(lang);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const reverseTimerRef = useRef<number | null>(null);
  const searchTimerRef = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  const addressRef = useRef(address);
  const langRef = useRef(lang);

  onChangeRef.current = onChange;
  addressRef.current = address;
  langRef.current = lang;

  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<GeoSearchSuggestion[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const [geoMeta, setGeoMeta] = useState<{
    governorate: string;
    countryCode: string;
    publicArea: string;
    serviceArea: ServiceAreaCheckResult | null;
  }>({
    governorate: '',
    countryCode: '',
    publicArea: '',
    serviceArea: null,
  });

  const applyResolvedLocation = (resolved: GeoResolvedLocation, overwriteAddress = true) => {
    const nextAddr = overwriteAddress
      ? publicAreaOnly
        ? resolved.publicArea || resolved.displayName
        : resolved.displayName
      : addressRef.current || (publicAreaOnly ? resolved.publicArea : resolved.displayName);

    setGeoMeta({
      governorate: resolved.governorate,
      countryCode: resolved.countryCode,
      publicArea: resolved.publicArea,
      serviceArea: resolved.serviceArea,
    });

    onChangeRef.current({
      address: nextAddr,
      lat: resolved.lat,
      lng: resolved.lng,
      governorate: resolved.governorate,
      countryCode: resolved.countryCode,
      publicArea: resolved.publicArea,
      serviceAreaAllowed: resolved.serviceArea.allowed,
    });
  };

  const triggerReverseGeocode = (nextLat: number, nextLng: number, immediate = false) => {
    if (reverseTimerRef.current) {
      window.clearTimeout(reverseTimerRef.current);
      reverseTimerRef.current = null;
    }

    const execute = async () => {
      setResolving(true);
      try {
        const resolved = await reverseGeocode(nextLat, nextLng, langRef.current);
        applyResolvedLocation(resolved, true);
      } catch {
        // Keep coordinates & manual address if Nominatim is temporarily unreachable
        onChangeRef.current({
          address: addressRef.current,
          lat: nextLat,
          lng: nextLng,
          governorate: geoMeta.governorate,
          countryCode: geoMeta.countryCode,
          publicArea: geoMeta.publicArea,
          serviceAreaAllowed: geoMeta.serviceArea?.allowed,
        });
      } finally {
        setResolving(false);
      }
    };

    if (immediate) {
      void execute();
    } else {
      reverseTimerRef.current = window.setTimeout(() => {
        void execute();
      }, 750);
    }
  };

  // Initialize REAL Leaflet interactive map with OpenStreetMap tiles
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const initialCenter: [number, number] =
      lat !== null && lng !== null ? [lat, lng] : DEFAULT_EGYPT_CENTER;
    const initialZoom = lat !== null && lng !== null ? 15 : 11;

    const map = L.map(container, {
      center: initialCenter,
      zoom: initialZoom,
      zoomControl: true,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker(initialCenter, {
      draggable: true,
      icon: createBrandPinIcon(),
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      const nextLat = Number(pos.lat.toFixed(6));
      const nextLng = Number(pos.lng.toFixed(6));
      onChangeRef.current({
        address: addressRef.current,
        lat: nextLat,
        lng: nextLng,
      });
      triggerReverseGeocode(nextLat, nextLng, false);
    });

    map.on('click', (ev: L.LeafletMouseEvent) => {
      const nextLat = Number(ev.latlng.lat.toFixed(6));
      const nextLng = Number(ev.latlng.lng.toFixed(6));
      marker.setLatLng([nextLat, nextLng]);
      onChangeRef.current({
        address: addressRef.current,
        lat: nextLat,
        lng: nextLng,
      });
      triggerReverseGeocode(nextLat, nextLng, false);
    });

    mapRef.current = map;
    markerRef.current = marker;

    // Ensure proper tile sizing after mount animations settle
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 250);

    return () => {
      window.clearTimeout(resizeTimer);
      if (reverseTimerRef.current) window.clearTimeout(reverseTimerRef.current);
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Keep marker synced if parent updates lat/lng externally
  useEffect(() => {
    if (lat !== null && lng !== null && mapRef.current && markerRef.current) {
      const current = markerRef.current.getLatLng();
      if (Math.abs(current.lat - lat) > 0.00005 || Math.abs(current.lng - lng) > 0.00005) {
        markerRef.current.setLatLng([lat, lng]);
        mapRef.current.setView([lat, lng], Math.max(mapRef.current.getZoom(), 14), {
          animate: true,
        });
      }
    }
  }, [lat, lng]);

  // Debounced Nominatim address search
  useEffect(() => {
    if (searchTimerRef.current) {
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    searchTimerRef.current = window.setTimeout(async () => {
      try {
        const results = await searchAddress(q, lang);
        setSuggestions(results);
        setDropdownOpen(true);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 650);

    return () => {
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    };
  }, [searchQuery, lang]);

  // Real browser Geolocation API (high accuracy)
  const handleUseGps = async () => {
    setGpsStatus('loading');
    setGpsMessage(null);
    try {
      const pos = await getCurrentDevicePosition();
      if (mapRef.current && markerRef.current) {
        markerRef.current.setLatLng([pos.lat, pos.lng]);
        mapRef.current.setView([pos.lat, pos.lng], 16, { animate: true });
      }
      onChange({
        address,
        lat: pos.lat,
        lng: pos.lng,
      });
      setGpsStatus('success');
      triggerReverseGeocode(pos.lat, pos.lng, true);
    } catch (err: unknown) {
      setGpsStatus('error');
      const code = (err as { code?: number })?.code;
      if (code === 1) {
        setGpsMessage(
          lang === 'ar'
            ? 'تم رفض إذن الموقع — فعّل الموقع في المتصفح أو ابحث عن عنوانك على الخريطة.'
            : 'Location permission denied — enable GPS in your browser or search on the map.'
        );
      } else {
        setGpsMessage(c.auth.gpsFallback);
      }
    }
  };

  const handleSelectSuggestion = (item: GeoSearchSuggestion) => {
    setDropdownOpen(false);
    setSearchQuery('');
    setSuggestions([]);
    if (mapRef.current && markerRef.current) {
      markerRef.current.setLatLng([item.lat, item.lng]);
      mapRef.current.setView([item.lat, item.lng], 15, { animate: true });
    }
    setGpsStatus('success');
    applyResolvedLocation(item, true);
  };

  const handleChooseAnotherAddress = () => {
    setGeoMeta({ governorate: '', countryCode: '', publicArea: '', serviceArea: null });
    setSearchQuery('');
    setSuggestions([]);
    setGpsStatus('idle');
    setGpsMessage(null);
    onChange({
      address: '',
      lat: null,
      lng: null,
      governorate: '',
      countryCode: '',
      publicArea: '',
      serviceAreaAllowed: true,
    });
    if (mapRef.current && markerRef.current) {
      markerRef.current.setLatLng(DEFAULT_EGYPT_CENTER);
      mapRef.current.setView(DEFAULT_EGYPT_CENTER, 11, { animate: true });
    }
    searchInputRef.current?.focus();
  };

  const handleManualAddressChange = (nextText: string) => {
    // Re-evaluate manual text against service areas if no Nominatim governorate is locked
    const manualEval =
      !geoMeta.governorate && !geoMeta.countryCode && nextText.trim().length >= 3
        ? checkServiceArea({ rawAddressText: nextText })
        : null;

    // Flag manual text as blocked when it explicitly names an inactive governorate or foreign country
    const isManualBlocked =
      manualEval !== null &&
      !manualEval.allowed &&
      (manualEval.reason === 'inactive_governorate' || manualEval.reason === 'outside_egypt');

    const nextServiceArea =
      !geoMeta.governorate && !geoMeta.countryCode
        ? isManualBlocked
          ? manualEval
          : manualEval?.allowed
            ? manualEval
            : null
        : geoMeta.serviceArea;

    if (!geoMeta.governorate && !geoMeta.countryCode) {
      setGeoMeta((prev) => ({
        ...prev,
        serviceArea: nextServiceArea,
      }));
    }

    const allowed = nextServiceArea ? nextServiceArea.allowed : true;

    onChange({
      address: nextText,
      lat,
      lng,
      governorate: geoMeta.governorate,
      countryCode: geoMeta.countryCode,
      publicArea: geoMeta.publicArea,
      serviceAreaAllowed: allowed,
    });
  };

  const isOutOfServiceArea =
    enforceServiceArea && geoMeta.serviceArea !== null && !geoMeta.serviceArea.allowed;

  return (
    <div className="space-y-3 text-start">
      {/* Header Row + Real GPS Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-sm font-semibold text-ink dark:text-secondary">
          {addressLabel ?? c.auth.addressLabel}
        </label>
        <button
          type="button"
          onClick={handleUseGps}
          disabled={gpsStatus === 'loading' || resolving}
          data-testid="use-my-location-btn"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
        >
          {gpsStatus === 'loading' || resolving ? (
            <Loader2 className="w-3.5 h-3.5 text-[#FFD60A] animate-spin" aria-hidden="true" />
          ) : (
            <Crosshair className="w-3.5 h-3.5 text-[#FFD60A]" aria-hidden="true" />
          )}
          <span>
            {gpsStatus === 'loading' || resolving ? c.auth.gpsLoading : c.auth.useGps}
          </span>
        </button>
      </div>

      {/* Nominatim Address Search Box (debounced, free OpenStreetMap Nominatim) */}
      <div className="relative">
        <Search
          className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-[#0F5B4A] dark:text-[#FFD60A] pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={searchInputRef}
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onFocus={() => {
            if (suggestions.length > 0) setDropdownOpen(true);
          }}
          placeholder={
            lang === 'ar'
              ? 'ابحث عن الشارع أو الحي أو المحافظة على الخريطة...'
              : 'Search street, neighborhood, or governorate on map...'
          }
          aria-label={lang === 'ar' ? 'البحث على الخريطة' : 'Search address on map'}
          className="w-full h-10 ps-9 pe-9 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-white dark:bg-[#0A4237] text-ink dark:text-[#F3EAD8] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#FFD60A]"
        />
        {searching && (
          <Loader2
            className="w-4 h-4 absolute top-1/2 -translate-y-1/2 end-3 animate-spin text-[#0F5B4A] dark:text-[#FFD60A]"
            aria-hidden="true"
          />
        )}

        {dropdownOpen && suggestions.length > 0 && (
          <ul
            role="listbox"
            className="absolute z-[500] mt-1 inset-x-0 rounded-[12px] bg-white dark:bg-[#0D4D3F] border border-[#0F5B4A]/25 dark:border-[#F3EAD8]/25 shadow-xl overflow-hidden divide-y divide-[#12352C]/10 dark:divide-[#F3EAD8]/10 max-h-56 overflow-y-auto"
          >
            {suggestions.map((s) => (
              <li key={s.placeId}>
                <button
                  type="button"
                  onClick={() => handleSelectSuggestion(s)}
                  className="w-full px-3.5 py-2.5 text-start hover:bg-[#F3EAD8]/70 dark:hover:bg-[#0A4237] flex items-start justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#12352C] dark:text-[#F3EAD8] truncate">
                      {s.displayName}
                    </p>
                    <p className="text-[11px] opacity-75 truncate">
                      {[s.governorate, s.country].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  {enforceServiceArea && !s.serviceArea.allowed && (
                    <span className="px-2 py-0.5 rounded-[6px] bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-200 text-[10px] font-bold shrink-0">
                      {lang === 'ar' ? 'خارج النطاق' : 'Out of area'}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Real Interactive Leaflet Map Card (OpenStreetMap tiles, draggable brand pin, zoom, OSM attribution) */}
      <div className="rounded-[14px] overflow-hidden border-2 border-[#0F5B4A]/25 dark:border-[#FFD60A]/30 bg-[#E8DFC8] dark:bg-[#0B3B31] shadow-sm">
        <div
          ref={mapContainerRef}
          data-testid="leaflet-map-canvas"
          className="w-full h-56 sm:h-64 z-0"
        />
        <div className="px-3 py-2 bg-[#0F5B4A] dark:bg-[#08382E] text-[#F3EAD8] flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#FFD60A] shrink-0" aria-hidden="true" />
            <span>
              {lang === 'ar'
                ? 'اسحب الدبوس أو اضغط على الخريطة لتحديد مكانك بدقة'
                : 'Drag the pin or click the map to place your exact spot'}
            </span>
          </span>
          {lat !== null && lng !== null && (
            <span className="num-ltr px-2 py-0.5 rounded-[6px] bg-[#0A4237] text-[#FFD60A]">
              {lat.toFixed(4)}, {lng.toFixed(4)}
            </span>
          )}
        </div>
      </div>

      {/* Out-of-Service-Area Friendly Blocker Banner (Egypt 10 Governorates Only) */}
      {isOutOfServiceArea && (
        <div
          role="alert"
          data-testid="service-area-blocked"
          className="rounded-[12px] p-3.5 bg-red-50 dark:bg-[#2A1616] border border-red-300 dark:border-red-400/50 text-red-800 dark:text-[#FFD60A] space-y-2.5"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-red-600 dark:text-[#FFD60A]" />
            <div className="space-y-1 text-xs">
              <p className="font-extrabold text-sm">
                {SERVICE_AREA_UNAVAILABLE_MESSAGE[lang]}
              </p>
              {geoMeta.governorate && (
                <p className="opacity-85">
                  {lang === 'ar' ? 'الموقع المحدد: ' : 'Detected location: '}
                  <span className="font-bold">{geoMeta.governorate}</span>
                </p>
              )}
              <p className="opacity-85 leading-relaxed">
                {lang === 'ar'
                  ? `الخدمة متاحة حالياً في مصر فقط داخل: ${ACTIVE_EGYPT_GOVERNORATES.map((g) => g.nameAr).join('، ')}.`
                  : `Currently active in Egypt only across: ${ACTIVE_EGYPT_GOVERNORATES.map((g) => g.nameEn).join(', ')}.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleChooseAnotherAddress}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-bold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#FFD60A]" />
            <span>{lang === 'ar' ? 'اختر عنواناً آخر' : 'Choose another address'}</span>
          </button>
        </div>
      )}

      {/* Allowed Location Confirmation */}
      {!isOutOfServiceArea && geoMeta.serviceArea?.allowed && geoMeta.serviceArea.matchedGovernorate && (
        <p className="text-xs font-semibold text-[#0F5B4A] dark:text-[#FFD60A] flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            {lang === 'ar'
              ? `الخدمة متاحة في ${geoMeta.serviceArea.matchedGovernorate.nameAr}`
              : `Service available in ${geoMeta.serviceArea.matchedGovernorate.nameEn}`}
          </span>
        </p>
      )}

      {gpsStatus === 'error' && gpsMessage && (
        <p className="text-xs font-medium text-[#12352C]/85 dark:text-[#F3EAD8]/85">
          {gpsMessage}
        </p>
      )}

      {/* Manual / Editable Address Text Field */}
      <input
        id={inputId}
        type="text"
        value={address}
        onChange={(e) => handleManualAddressChange(e.target.value)}
        placeholder={placeholder ?? c.auth.addressPlaceholder}
        className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-ink dark:text-[#F3EAD8] text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD60A]"
      />

      {error && (
        <p role="alert" className="text-xs font-semibold text-red-700 dark:text-[#FFD60A]">
          {error}
        </p>
      )}
    </div>
  );
}
