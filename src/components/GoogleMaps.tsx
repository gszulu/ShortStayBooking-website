import React, { useEffect, useRef, useState } from 'react';

// Browser key for the Maps JavaScript API. Vite reads it at build time, so a
// new value only takes effect after a new rollout. It is visible to visitors:
// restrict it to the site's domains and to the Maps JavaScript API.
const API_KEY = ((import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '').trim();
const TANZANIA = { lat: -6.4, lng: 35.5 };

// The Maps API ships no types with this project, so its objects are untyped.
/* eslint-disable @typescript-eslint/no-explicit-any */
type MapsApi = any;

let loader: Promise<MapsApi> | null = null;
let authFailed = false;
const authListeners = new Set<() => void>();

function loadGoogleMaps(): Promise<MapsApi> {
  if (loader) return loader;
  loader = new Promise<MapsApi>((resolve, reject) => {
    const w = window as any;
    // Google calls this when the key is wrong, restricted or has no billing.
    w.gm_authFailure = () => {
      authFailed = true;
      authListeners.forEach((fn) => fn());
    };
    w.__shortstayMapsReady = async () => {
      try {
        await Promise.all([
          w.google.maps.importLibrary('core'),
          w.google.maps.importLibrary('maps'),
          w.google.maps.importLibrary('marker'),
        ]);
        resolve(w.google.maps);
      } catch (err) {
        reject(err);
      }
    };
    const params = new URLSearchParams({
      key: API_KEY,
      v: 'weekly',
      loading: 'async',
      region: 'TZ',
      callback: '__shortstayMapsReady',
    });
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
    script.async = true;
    script.onerror = () => {
      script.remove();
      loader = null; // let the next map try again
      reject(new Error('Google Maps could not be loaded'));
    };
    document.head.appendChild(script);
  });
  return loader;
}

function useGoogleMaps(): { maps: MapsApi | null; failed: boolean } {
  const [maps, setMaps] = useState<MapsApi | null>(null);
  const [failed, setFailed] = useState(!API_KEY || authFailed);

  useEffect(() => {
    if (!API_KEY || authFailed) return;
    let live = true;
    const onAuthFailure = () => setFailed(true);
    authListeners.add(onAuthFailure);
    loadGoogleMaps()
      .then((m) => live && setMaps(() => m))
      .catch((err) => {
        console.error(err);
        if (live) setFailed(true);
      });
    return () => {
      live = false;
      authListeners.delete(onAuthFailure);
    };
  }, []);

  return { maps, failed };
}

const MAP_OPTIONS = {
  mapTypeControl: false,
  streetViewControl: false,
  fullscreenControl: true,
  clickableIcons: false,
};

export interface PricePin {
  id: string;
  lat: number;
  lng: number;
  label: string;
  title: string;
  available: boolean;
}

/** Search results map: one price pill per property, as on Booking.com. */
export function PriceMap({
  pins,
  selectedId,
  onSelect,
  fallback,
}: {
  pins: PricePin[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  fallback: React.ReactNode;
}) {
  const { maps, failed } = useGoogleMaps();
  const el = useRef<HTMLDivElement | null>(null);
  const map = useRef<any>(null);
  const select = useRef(onSelect);
  select.current = onSelect;

  useEffect(() => {
    if (!maps || failed || !el.current) return;
    map.current = new maps.Map(el.current, { ...MAP_OPTIONS, center: TANZANIA, zoom: 6 });
    const listener = map.current.addListener('click', () => select.current(null));
    return () => {
      listener.remove();
      map.current = null;
    };
  }, [maps, failed]);

  // Move the view only when the set of properties changes, not on selection.
  const placeKey = pins.map((p) => `${p.id}:${p.lat}:${p.lng}`).join('|');
  useEffect(() => {
    if (!maps || !map.current || !pins.length) return;
    const bounds = new maps.LatLngBounds();
    pins.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
    const ne = bounds.getNorthEast();
    const sw = bounds.getSouthWest();
    if (ne.lat() - sw.lat() < 0.005 && ne.lng() - sw.lng() < 0.005) {
      map.current.setCenter(bounds.getCenter());
      map.current.setZoom(15);
    } else {
      map.current.fitBounds(bounds, 64);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maps, failed, placeKey]);

  const pinKey = JSON.stringify(pins);
  useEffect(() => {
    if (!maps || !map.current) return;
    const overlays = pins.map((pin) => {
      const active = pin.id === selectedId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = pin.label;
      btn.setAttribute('aria-label', `${pin.title}, ${pin.label}`);
      btn.setAttribute('aria-pressed', String(active));
      Object.assign(btn.style, {
        position: 'absolute',
        transform: 'translate(-50%, -100%)',
        padding: '5px 10px',
        borderRadius: '14px',
        border: '2px solid #fff',
        background: active ? '#369BED' : pin.available ? '#000' : '#64748B',
        color: active ? '#000' : '#fff',
        font: '700 13px Outfit, sans-serif',
        whiteSpace: 'nowrap',
        cursor: 'pointer',
        boxShadow: '0 2px 6px rgba(0,0,0,.3)',
        zIndex: active ? '2' : '1',
      });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        select.current(pin.id);
      });
      const overlay = new maps.OverlayView();
      overlay.onAdd = () => {
        maps.OverlayView.preventMapHitsAndGesturesFrom(btn);
        overlay.getPanes().floatPane.appendChild(btn);
      };
      overlay.draw = () => {
        const pt = overlay.getProjection()?.fromLatLngToDivPixel(new maps.LatLng(pin.lat, pin.lng));
        if (!pt) return;
        btn.style.left = `${pt.x}px`;
        btn.style.top = `${pt.y}px`;
      };
      overlay.onRemove = () => btn.remove();
      overlay.setMap(map.current);
      return overlay;
    });
    return () => overlays.forEach((o) => o.setMap(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maps, failed, pinKey, selectedId]);

  if (failed) return <>{fallback}</>;
  return <div ref={el} className="w-full h-full bg-[#E6F3FD]" role="region" aria-label="Map of search results" />;
}

/** One location. With onMove, the pin can be dragged or placed with a click. */
export function PinMap({
  lat,
  lng,
  title,
  onMove,
  fallback,
}: {
  lat: number;
  lng: number;
  title: string;
  onMove?: (lat: number, lng: number) => void;
  fallback: React.ReactNode;
}) {
  const { maps, failed } = useGoogleMaps();
  const el = useRef<HTMLDivElement | null>(null);
  const map = useRef<any>(null);
  const marker = useRef<any>(null);
  const move = useRef(onMove);
  move.current = onMove;
  const editable = !!onMove;

  useEffect(() => {
    if (!maps || failed || !el.current) return;
    const position = { lat, lng };
    map.current = new maps.Map(el.current, { ...MAP_OPTIONS, center: position, zoom: 15 });
    marker.current = new maps.Marker({ map: map.current, position, title, draggable: editable });
    const report = (e: any) => {
      if (e.latLng) move.current?.(Number(e.latLng.lat().toFixed(5)), Number(e.latLng.lng().toFixed(5)));
    };
    const listeners = editable
      ? [map.current.addListener('click', report), marker.current.addListener('dragend', report)]
      : [];
    return () => {
      listeners.forEach((l: any) => l.remove());
      marker.current?.setMap(null);
      marker.current = null;
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maps, failed, editable]);

  useEffect(() => {
    if (!marker.current || !map.current) return;
    marker.current.setPosition({ lat, lng });
    map.current.panTo({ lat, lng });
  }, [lat, lng]);

  if (failed) return <>{fallback}</>;
  return <div ref={el} className="w-full h-full bg-[#E6F3FD]" role="region" aria-label={`Map: ${title}`} />;
}
