/**
 * Swappable Geolocation & OpenStreetMap Nominatim Wrapper Service.
 *
 * Isolates all reverse geocoding, address search, rate limiting, and caching in one module
 * so the underlying provider (currently free OpenStreetMap Nominatim) can be swapped later
 * (e.g. to Google Maps) without changing any UI component.
 *
 * Nominatim Usage Policy compliance:
 * - Rate-limited to at most 1 network request per second (1,050 ms spacing).
 * - Proper Accept-Language header matching the app language ('ar' / 'en').
 * - Caches responses in memory + sessionStorage to avoid redundant hits.
 */

import {
  checkServiceArea,
  type ServiceAreaCheckResult,
} from '../config/serviceAreas';
import type { Lang } from '../data/translations';

export interface GeoResolvedLocation {
  lat: number;
  lng: number;
  displayName: string;
  /** Public neighborhood / district / city name safe to show on listings (no street/coords) */
  publicArea: string;
  governorate: string;
  city: string;
  country: string;
  countryCode: string;
  serviceArea: ServiceAreaCheckResult;
}

export interface GeoSearchSuggestion extends GeoResolvedLocation {
  placeId: string;
}

interface NominatimAddress {
  road?: string;
  house_number?: string;
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  city_district?: string;
  town?: string;
  city?: string;
  county?: string;
  state?: string;
  province?: string;
  region?: string;
  country?: string;
  country_code?: string;
}

interface NominatimResponse {
  place_id?: number | string;
  lat?: string;
  lon?: string;
  display_name?: string;
  address?: NominatimAddress;
}

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';
const MIN_REQUEST_INTERVAL_MS = 1050;
const CACHE_STORAGE_KEY = 'mugawer_geo_cache_v1';

// In-memory cache & serialized 1-req/sec queue
const memoryCache = new Map<string, unknown>();
let lastNetworkCallAt = 0;
let queueTail: Promise<void> = Promise.resolve();

function loadFromCache<T>(key: string): T | null {
  if (memoryCache.has(key)) {
    return memoryCache.get(key) as T;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (key in parsed) {
      memoryCache.set(key, parsed[key]);
      return parsed[key] as T;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveToCache<T>(key: string, value: T): void {
  memoryCache.set(key, value);
  if (typeof window === 'undefined') return;
  try {
    const raw = window.sessionStorage.getItem(CACHE_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const keys = Object.keys(parsed);
    if (keys.length > 80) {
      delete parsed[keys[0]];
    }
    parsed[key] = value;
    window.sessionStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // ignore quota errors
  }
}

async function throttledFetchJson<T>(url: string, lang: Lang): Promise<T> {
  const run = async (): Promise<T> => {
    const now = Date.now();
    const waitMs = Math.max(0, MIN_REQUEST_INTERVAL_MS - (now - lastNetworkCallAt));
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    lastNetworkCallAt = Date.now();

    const acceptLanguage = lang === 'ar' ? 'ar,en;q=0.6' : 'en,ar;q=0.6';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'Accept-Language': acceptLanguage,
        },
      });
      if (!res.ok) {
        throw new Error(`Geocoding service unavailable (${res.status})`);
      }
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  };

  const next = queueTail.then(run, run);
  queueTail = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function parseNominatimEntry(entry: NominatimResponse, fallbackLat?: number, fallbackLng?: number): GeoResolvedLocation {
  const addr = entry.address ?? {};
  const lat = entry.lat ? Number(entry.lat) : (fallbackLat ?? 30.0444);
  const lng = entry.lon ? Number(entry.lon) : (fallbackLng ?? 31.2357);

  const governorate = addr.state || addr.province || addr.region || addr.county || '';
  const city = addr.city || addr.town || addr.city_district || '';
  const district = addr.suburb || addr.neighbourhood || addr.quarter || addr.city_district || '';
  const country = addr.country || '';
  const countryCode = (addr.country_code || '').toLowerCase();

  // Build concise, clean formatted address from structured fields when available
  const streetPart = [addr.road, addr.house_number].filter(Boolean).join(' ');
  const parts = [streetPart, district, city, governorate].filter(Boolean);
  const dedupedParts: string[] = [];
  for (const p of parts) {
    if (!dedupedParts.some((existing) => existing.toLowerCase() === p.toLowerCase())) {
      dedupedParts.push(p);
    }
  }
  const displayName = dedupedParts.join('، ') || entry.display_name || '';

  const areaParts = [district || city, governorate].filter(Boolean);
  const publicArea =
    areaParts.filter((p, i, arr) => arr.findIndex((x) => x.toLowerCase() === p.toLowerCase()) === i).join('، ') ||
    city ||
    governorate ||
    displayName;

  const serviceArea = checkServiceArea({
    countryCode,
    country,
    governorate,
    city,
    rawAddressText: displayName,
  });

  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    displayName,
    publicArea,
    governorate,
    city,
    country,
    countryCode,
    serviceArea,
  };
}

/**
 * Reverse geocode coordinates -> structured address, governorate, country, and service-area check.
 */
export async function reverseGeocode(
  lat: number,
  lng: number,
  lang: Lang
): Promise<GeoResolvedLocation> {
  const roundedLat = Number(lat.toFixed(4));
  const roundedLng = Number(lng.toFixed(4));
  const cacheKey = `rev:${roundedLat},${roundedLng}:${lang}`;
  const cached = loadFromCache<GeoResolvedLocation>(cacheKey);
  if (cached) {
    return { ...cached, lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
  }

  const acceptLang = lang === 'ar' ? 'ar' : 'en';
  const url = `${NOMINATIM_BASE}/reverse?format=jsonv2&lat=${encodeURIComponent(
    lat
  )}&lon=${encodeURIComponent(lng)}&addressdetails=1&zoom=16&accept-language=${acceptLang}`;

  const data = await throttledFetchJson<NominatimResponse>(url, lang);
  const resolved = parseNominatimEntry(data, lat, lng);
  saveToCache(cacheKey, resolved);
  return resolved;
}

/**
 * Search addresses via OpenStreetMap Nominatim (debounced by caller, rate-limited & cached here).
 */
export async function searchAddress(
  query: string,
  lang: Lang
): Promise<GeoSearchSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const cacheKey = `srch:${trimmed.toLowerCase()}:${lang}`;
  const cached = loadFromCache<GeoSearchSuggestion[]>(cacheKey);
  if (cached) return cached;

  const acceptLang = lang === 'ar' ? 'ar' : 'en';
  const url = `${NOMINATIM_BASE}/search?format=jsonv2&q=${encodeURIComponent(
    trimmed
  )}&addressdetails=1&limit=5&accept-language=${acceptLang}`;

  const rows = await throttledFetchJson<NominatimResponse[]>(url, lang);
  const results: GeoSearchSuggestion[] = (Array.isArray(rows) ? rows : []).map((row, idx) => ({
    placeId: String(row.place_id ?? `${idx}_${row.lat}_${row.lon}`),
    ...parseNominatimEntry(row),
  }));

  saveToCache(cacheKey, results);
  return results;
}

/**
 * Real device GPS reader via the browser Geolocation API with high accuracy enabled.
 */
export function getCurrentDevicePosition(): Promise<{ lat: number; lng: number; accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('GEOLOCATION_UNSUPPORTED'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: pos.coords.accuracy,
        });
      },
      (err) => {
        reject(err);
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    );
  });
}
