import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type {
  AreaClusterSummary,
  ManualRoundRouteResult,
  ManualRoundStop,
  OnDemandRouteResult,
} from '../../lib/collectorRules';

interface AreasLeafletMapProps {
  areas: AreaClusterSummary[];
  selectedDistrictKey: string | null;
  onSelectArea?: (area: AreaClusterSummary) => void;
  orgCoords?: { lat: number | null; lng: number | null };
  activeRoute?: OnDemandRouteResult | ManualRoundRouteResult | null;
  roundStops?: ManualRoundStop[];
  lang: 'ar' | 'en';
  heightClass?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildAreaClusterIcon(
  area: AreaClusterSummary,
  isSelected: boolean,
  lang: 'ar' | 'en'
) {
  const isAr = lang !== 'en';
  const name = escapeHtml(isAr ? area.nameAr : area.nameEn);
  const topMat = area.materials[0];
  const topMatLabel = topMat
    ? escapeHtml(isAr ? topMat.nameAr : topMat.nameEn)
    : isAr
      ? 'خامات'
      : 'Mixed';
  const countLabel = isAr ? `${area.openRequestCount} طلب` : `${area.openRequestCount} req`;
  const kgLabel = `${area.totalWeightKg} ${isAr ? 'كجم' : 'kg'}`;

  const bg = isSelected ? '#FFD60A' : '#0F5B4A';
  const fg = isSelected ? '#12352C' : '#F3EAD8';
  const border = isSelected ? '#12352C' : '#FFD60A';
  const badgeBg = isSelected ? '#12352C' : '#FFD60A';
  const badgeFg = isSelected ? '#FFD60A' : '#12352C';

  return L.divIcon({
    className: 'mugawer-area-cluster-pin',
    iconSize: [148, 62],
    iconAnchor: [74, 31],
    html: `
      <div style="
        min-width:138px;
        padding:6px 10px;
        border-radius:14px;
        background:${bg};
        color:${fg};
        border:2.5px solid ${border};
        box-shadow:0 8px 20px rgba(10,66,55,0.36);
        font-family:'IBM Plex Sans Arabic',system-ui,sans-serif;
        direction:${isAr ? 'rtl' : 'ltr'};
        cursor:pointer;
      ">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:3px;">
          <span style="font-weight:800;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${name}</span>
          <span style="padding:1px 6px;border-radius:8px;background:${badgeBg};color:${badgeFg};font-size:10px;font-weight:800;white-space:nowrap;">${countLabel}</span>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:10px;opacity:0.95;">
          <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${topMatLabel}</span>
          <span style="font-weight:800;direction:ltr;white-space:nowrap;">${kgLabel}</span>
        </div>
      </div>
    `,
  });
}

function buildBaseIcon(lang: 'ar' | 'en') {
  const label = lang === 'en' ? 'Base' : 'المقر';
  return L.divIcon({
    className: 'mugawer-org-base-pin',
    iconSize: [52, 28],
    iconAnchor: [26, 14],
    html: `
      <div style="
        padding:3px 8px;border-radius:10px;
        background:#12352C;color:#FFD60A;
        border:2px solid #F3EAD8;
        font-size:10px;font-weight:800;text-align:center;
        box-shadow:0 4px 12px rgba(18,53,44,0.45);
      ">${label}</div>
    `,
  });
}

function buildStopPin(seq: number) {
  return L.divIcon({
    className: 'mugawer-route-stop-pin',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `
      <div style="
        width:28px;height:28px;border-radius:999px;
        background:#FFD60A;color:#12352C;
        border:2.5px solid #0F5B4A;
        font-size:12px;font-weight:800;
        display:flex;align-items:center;justify-content:center;
        box-shadow:0 4px 10px rgba(10,66,55,0.35);
      ">${seq}</div>
    `,
  });
}

export function AreasLeafletMap({
  areas,
  selectedDistrictKey,
  onSelectArea,
  orgCoords,
  activeRoute,
  roundStops,
  lang,
  heightClass = 'h-[48vh] min-h-[320px] max-h-[480px]',
}: AreasLeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const centerLat = orgCoords?.lat ?? 30.0444;
    const centerLng = orgCoords?.lng ?? 31.2357;

    const map = L.map(el, {
      center: [centerLat, centerLng],
      zoom: 11,
      zoomControl: true,
      scrollWheelZoom: false,
      zoomAnimation: false,
      fadeAnimation: false,
      attributionControl: true,
    });
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Re-render markers & optional on-demand straight-line route whenever data changes
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: [number, number][] = [];

    // Org base pin
    if (typeof orgCoords?.lat === 'number' && typeof orgCoords?.lng === 'number') {
      const pt: [number, number] = [orgCoords.lat, orgCoords.lng];
      L.marker(pt, { icon: buildBaseIcon(lang) }).addTo(group);
      boundsPoints.push(pt);
    }

    // Area cluster markers
    for (const area of areas) {
      const pt: [number, number] = [area.lat, area.lng];
      const marker = L.marker(pt, {
        icon: buildAreaClusterIcon(area, area.districtKey === selectedDistrictKey, lang),
      }).addTo(group);
      if (onSelectArea) {
        marker.on('click', () => onSelectArea(area));
      }
      boundsPoints.push(pt);
    }

    // Optional on-demand straight-line polyline (drawn ONLY when user requested a route or in Round)
    if (activeRoute && activeRoute.polyline.length >= 2) {
      const lineCoords: [number, number][] = activeRoute.polyline.map(([lat, lng]) => [lat, lng]);
      L.polyline(lineCoords, {
        color: '#0F5B4A',
        weight: 5,
        opacity: 0.9,
      }).addTo(group);
      L.polyline(lineCoords, {
        color: '#FFD60A',
        weight: 2.5,
        opacity: 1,
        dashArray: '8 8',
      }).addTo(group);

      for (const coord of lineCoords) {
        boundsPoints.push(coord);
      }

      if ('destination' in activeRoute && activeRoute.destination) {
        const destPt: [number, number] = [activeRoute.destination.lat, activeRoute.destination.lng];
        const popupEl = document.createElement('strong');
        popupEl.textContent = activeRoute.destination.label ?? (lang === 'en' ? 'Destination' : 'الوجهة');
        L.marker(destPt, { icon: buildStopPin(1) })
          .addTo(group)
          .bindPopup(popupEl);
      } else if (roundStops && roundStops.length > 0) {
        roundStops.forEach((stop, index) => {
          const pt: [number, number] = [stop.lat, stop.lng];
          const popupEl = document.createElement('strong');
          popupEl.textContent = lang === 'en' ? stop.labelEn : stop.labelAr;
          L.marker(pt, { icon: buildStopPin(index + 1) })
            .addTo(group)
            .bindPopup(popupEl);
          boundsPoints.push(pt);
        });
      }
    }

    if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [44, 44], maxZoom: 14, animate: false });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 13, { animate: false });
    }
  }, [areas, selectedDistrictKey, onSelectArea, orgCoords?.lat, orgCoords?.lng, activeRoute, roundStops, lang]);

  return (
    <div
      data-testid="collector-areas-map"
      className="rounded-[18px] overflow-hidden border border-[#0F5B4A]/25 dark:border-[#F3EAD8]/20 bg-[#0A4237] shadow-[0_8px_24px_rgba(10,66,55,0.16)]"
    >
      <div ref={containerRef} className={`w-full ${heightClass}`} />
    </div>
  );
}
