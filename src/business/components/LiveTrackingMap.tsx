import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Clock, MapPin, Navigation, Phone, Truck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { BusinessTrackingResponse } from '../api';

interface LiveTrackingMapProps {
  tracking: BusinessTrackingResponse;
  isDevMode?: boolean;
}

function formatEta(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function buildCollectorIcon(headingDeg: number) {
  return L.divIcon({
    className: 'mugawer-leaflet-pin',
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    html: `
      <div style="
        width:38px;height:38px;border-radius:999px;
        background:#0F5B4A;border:3px solid #FFD60A;
        box-shadow:0 6px 16px rgba(10,66,55,0.42);
        display:flex;align-items:center;justify-content:center;
        transform:rotate(${Math.round(headingDeg)}deg);
        transition:transform 180ms linear;
      ">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path d="M12 2L19 20L12 16L5 20L12 2Z" fill="#FFD60A"/>
        </svg>
      </div>
    `,
  });
}

function buildBranchIcon() {
  return L.divIcon({
    className: 'mugawer-leaflet-pin',
    iconSize: [32, 32],
    iconAnchor: [16, 30],
    html: `
      <div style="
        width:32px;height:32px;border-radius:10px;
        background:#12352C;border:2.5px solid #F3EAD8;
        box-shadow:0 4px 12px rgba(18,53,44,0.38);
        display:flex;align-items:center;justify-content:center;
      ">
        <div style="width:10px;height:10px;border-radius:999px;background:#FFD60A;"></div>
      </div>
    `,
  });
}

export function LiveTrackingMap({ tracking, isDevMode = false }: LiveTrackingMapProps) {
  const { lang } = useApp();
  const isAr = lang !== 'en';

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const collectorMarkerRef = useRef<L.Marker | null>(null);
  const completedLineRef = useRef<L.Polyline | null>(null);
  const rafRef = useRef<number | null>(null);

  const [liveEtaSec, setLiveEtaSec] = useState(tracking.etaSeconds);
  const [liveDistanceM, setLiveDistanceM] = useState(
    tracking.currentPoint?.distanceRemainingMeters ?? 0
  );
  const [liveStage, setLiveStage] = useState(tracking.collectorStatus);
  const [liveProgressPct, setLiveProgressPct] = useState(Math.round(tracking.progress * 100));

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || tracking.points.length === 0) return;

    const pts = tracking.points;
    const latLngs: [number, number][] = pts.map((p) => [p.lat, p.lng]);
    const branchCoord: [number, number] = [tracking.branch.lat, tracking.branch.lng];

    const map = L.map(container, {
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: true,
    });
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    // Remaining route dashed polyline
    L.polyline(latLngs, {
      color: '#0F5B4A',
      weight: 4,
      opacity: 0.45,
      dashArray: '8 8',
    }).addTo(map);

    // Completed trail solid canary/emerald polyline
    const completedLine = L.polyline([latLngs[0]], {
      color: '#0F5B4A',
      weight: 5,
      opacity: 0.95,
    }).addTo(map);
    completedLineRef.current = completedLine;

    // Destination branch pin (use DOM node + textContent to prevent HTML injection)
    const popupEl = document.createElement('strong');
    popupEl.textContent = tracking.branch.name;
    L.marker(branchCoord, { icon: buildBranchIcon() })
      .addTo(map)
      .bindPopup(popupEl);

    // Collector moving marker
    const initPt = tracking.currentPoint ?? pts[0];
    const collectorMarker = L.marker([initPt.lat, initPt.lng], {
      icon: buildCollectorIcon(initPt.heading),
    }).addTo(map);
    collectorMarkerRef.current = collectorMarker;

    const bounds = L.latLngBounds([...latLngs, branchCoord]);
    map.fitBounds(bounds, { padding: [36, 36] });

    // Smooth requestAnimationFrame interpolation synchronized to server timestamps
    const startMs = Date.parse(pts[0].ts);
    const endMs = Date.parse(pts[pts.length - 1].ts);
    const totalMs = Math.max(1000, endMs - startMs);
    const serverOffsetMs = Date.parse(tracking.serverNow) - Date.now();
    let lastHeading = initPt.heading;
    let lastUiUpdate = 0;

    const isFinished = tracking.status === 'collected' || tracking.status === 'completed';

    const updateFrame = () => {
      if (document.hidden) {
        rafRef.current = null;
        return;
      }

      const simNow = Date.now() + serverOffsetMs;
      const rawProgress = isFinished
        ? 1
        : Math.max(0, Math.min(1, (simNow - startMs) / totalMs));

      const exactIdx = rawProgress * (pts.length - 1);
      const lo = Math.min(pts.length - 1, Math.floor(exactIdx));
      const hi = Math.min(pts.length - 1, lo + 1);
      const frac = exactIdx - lo;
      const pLo = pts[lo];
      const pHi = pts[hi];

      const curLat = pLo.lat + (pHi.lat - pLo.lat) * frac;
      const curLng = pLo.lng + (pHi.lng - pLo.lng) * frac;
      const curDist = Math.round(
        pLo.distanceRemainingMeters + (pHi.distanceRemainingMeters - pLo.distanceRemainingMeters) * frac
      );

      collectorMarker.setLatLng([curLat, curLng]);
      if (Math.abs(pLo.heading - lastHeading) >= 8) {
        lastHeading = pLo.heading;
        collectorMarker.setIcon(buildCollectorIcon(lastHeading));
      }

      const walkedCoords: [number, number][] = [
        ...latLngs.slice(0, lo + 1),
        [curLat, curLng],
      ];
      completedLine.setLatLngs(walkedCoords);

      // Throttle React text HUD updates to ~2 Hz so DOM stays ultra smooth
      const nowPerf = performance.now();
      if (nowPerf - lastUiUpdate >= 450 || rawProgress >= 1) {
        lastUiUpdate = nowPerf;
        const remSec = isFinished ? 0 : Math.max(0, Math.ceil((endMs - simNow) / 1000));
        setLiveEtaSec(remSec);
        setLiveDistanceM(isFinished ? 0 : curDist);
        setLiveProgressPct(Math.round(rawProgress * 100));
        if (tracking.status === 'completed') {
          setLiveStage('completed');
        } else if (rawProgress >= 0.99 || isFinished) {
          setLiveStage('arrived');
        } else if (rawProgress < 0.08) {
          setLiveStage('accepted');
        } else {
          setLiveStage('on_the_way');
        }
      }

      if (!isFinished && rawProgress < 1) {
        rafRef.current = requestAnimationFrame(updateFrame);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(updateFrame);

    const onVisibility = () => {
      if (document.hidden && rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      } else if (!document.hidden && !isFinished && rafRef.current === null) {
        rafRef.current = requestAnimationFrame(updateFrame);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      map.remove();
      mapRef.current = null;
      collectorMarkerRef.current = null;
      completedLineRef.current = null;
    };
  }, [tracking]);

  const stageLabel =
    liveStage === 'accepted'
      ? isAr
        ? 'تم قبول الطلب — جاري التحرك'
        : 'Accepted — Preparing departure'
      : liveStage === 'on_the_way'
        ? isAr
          ? 'المندوب في الطريق إليك'
          : 'Collector is on the way'
        : liveStage === 'arrived'
          ? isAr
            ? 'وصل المندوب إلى الفرع'
            : 'Collector has arrived'
          : liveStage === 'completed'
            ? isAr
              ? 'تم الاستلام والتأكيد بنجاح'
              : 'Collection completed'
            : isAr
              ? 'في انتظار تعيين المندوب'
              : 'Awaiting collector assignment';

  return (
    <div
      data-testid="live-tracking-map"
      className="rounded-[18px] overflow-hidden border border-[#0F5B4A]/20 dark:border-[#F3EAD8]/20 bg-white dark:bg-[#0D4D3F] shadow-sm"
    >
      {/* Top Status & ETA HUD */}
      <div className="p-4 bg-[#0F5B4A] text-[#F3EAD8] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-[12px] bg-[#FFD60A] text-[#12352C] flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-extrabold truncate">{stageLabel}</p>
              {isDevMode && (
                <span className="px-2 py-0.5 rounded-[6px] bg-[#F3EAD8]/15 text-[#FFD60A] text-[10px] font-extrabold">
                  {isAr ? 'تجريبي' : 'Demo'}
                </span>
              )}
            </div>
            <p className="text-xs opacity-85 truncate">
              {tracking.branch.name} ·{' '}
              <span className="num-ltr">
                {liveDistanceM > 0
                  ? `${(liveDistanceM / 1000).toFixed(2)} ${isAr ? 'كم متبقي' : 'km left'}`
                  : isAr
                    ? 'عند الموقع'
                    : 'At location'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-[12px] px-3 py-1.5 bg-[#0A4237] border border-[#F3EAD8]/20 text-center">
            <div className="text-[10px] opacity-80 flex items-center justify-center gap-1">
              <Clock className="w-3 h-3 text-[#FFD60A]" />
              <span>{isAr ? 'الوصول خلال' : 'ETA'}</span>
            </div>
            <div className="num-ltr text-base font-extrabold text-[#FFD60A]">
              {formatEta(liveEtaSec)}
            </div>
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 w-full bg-[#F3EAD8] dark:bg-[#0A4237]">
        <div
          className="h-full bg-[#FFD60A] transition-all duration-300"
          style={{ width: `${Math.max(4, liveProgressPct)}%` }}
        />
      </div>

      {/* Leaflet Canvas */}
      <div ref={mapContainerRef} className="w-full h-[290px] sm:h-[340px]" />

      {/* Collector Card */}
      {tracking.collector && (
        <div className="p-3.5 bg-[#F3EAD8] dark:bg-[#0A4237] flex flex-wrap items-center justify-between gap-3 border-t border-[#0F5B4A]/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#0F5B4A] text-[#FFD60A] font-extrabold text-sm flex items-center justify-center">
              <Navigation className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs opacity-75">{isAr ? 'جهة الجمع المعيّنة' : 'Assigned collection org'}</p>
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-sm font-extrabold">{tracking.collector.name}</p>
                {tracking.collector.orgKind && (
                  <span className="px-2 py-0.5 rounded-[6px] bg-[#0F5B4A] text-[#FFD60A] text-[10px] font-extrabold">
                    {tracking.collector.orgKind === 'company'
                      ? isAr
                        ? 'شركة جمع'
                        : 'Collection Company'
                      : isAr
                        ? 'محل خامات'
                        : 'Collection Shop'}
                  </span>
                )}
              </div>
            </div>
          </div>
          {tracking.collector.phoneMasked && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-white dark:bg-[#0D4D3F] border border-[#12352C]/10 text-xs font-bold num-ltr">
              <Phone className="w-3.5 h-3.5 text-[#0F5B4A] dark:text-[#FFD60A]" />
              <span>{tracking.collector.phoneMasked}</span>
            </div>
          )}
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold opacity-80">
            <MapPin className="w-3.5 h-3.5 text-[#0F5B4A] dark:text-[#FFD60A]" />
            <span className="truncate max-w-[220px]">{tracking.branch.address}</span>
          </div>
        </div>
      )}
    </div>
  );
}
