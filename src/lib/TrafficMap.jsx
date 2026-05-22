import { useEffect, useRef, useState } from 'react';
import { db } from '../firebaseConfig.js';
import { collection, onSnapshot, query, orderBy, where } from 'firebase/firestore';

const incidentConfig = {
  congestion: { color: '#f59e0b', label: 'Traffic Jam' },
  accident:   { color: '#ef4444', label: 'Accident' },
  hazard:     { color: '#8b5cf6', label: 'Road Block' },
};

const DEFAULT_LAT = 19.1654;
const DEFAULT_LNG = 73.2595;
const DEFAULT_ZOOM = 13;

export default function TrafficMap() {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef([]);
  const [incidents, setIncidents] = useState([]);
  const [selected, setSelected] = useState(null);
  const [mapReady, setMapReady] = useState(false);

  const initMap = (lat, lng) => {
    const L = window.L;

    const map = L.map(mapRef.current, {
      center: [lat, lng],
      zoom: DEFAULT_ZOOM,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    // blue dot for current position
    L.circleMarker([lat, lng], {
      radius: 8,
      fillColor: '#3b82f6',
      color: '#fff',
      weight: 2,
      fillOpacity: 1,
    }).addTo(map).bindPopup('You are here');

    mapInstanceRef.current = map;
    setMapReady(true);
  };

  // load leaflet and get live location
  useEffect(() => {
    if (mapInstanceRef.current) return;

    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);

    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.onload = () => {
      // try to get real location first
      navigator.geolocation.getCurrentPosition(
        (position) => {
          initMap(position.coords.latitude, position.coords.longitude);
        },
        // if denied fall back to Badlapur
        () => {
          initMap(DEFAULT_LAT, DEFAULT_LNG);
        }
      );
    };
    document.head.appendChild(script);

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // listen to firestore incidents
  useEffect(() => {
    const q = query(collection(db, 'incidents'), where('status', '==', 'verified'), orderBy('timestamp', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setIncidents(data);
    });
    return unsub;
  }, []);

  // update markers when incidents change
  useEffect(() => {
    if (!mapReady || !mapInstanceRef.current) return;
    const L = window.L;
    const map = mapInstanceRef.current;

    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];

    incidents.forEach(inc => {
      const config = incidentConfig[inc.type] || incidentConfig.hazard;
      const hasExactLocation = !!(inc.lat && inc.lng);
      const lat = inc.lat || DEFAULT_LAT + (Math.random() - 0.5) * 0.05;
      const lng = inc.lng || DEFAULT_LNG + (Math.random() - 0.5) * 0.05;

      const marker = L.circleMarker([lat, lng], {
        radius: hasExactLocation ? 10 : 8,
        fillColor: config.color,
        color: hasExactLocation ? '#fff' : '#94a3b8',
        weight: 2,
        opacity: 1,
        fillOpacity: hasExactLocation ? 0.85 : 0.5,
      }).addTo(map);

      marker.bindPopup(`
        <div style="font-family: sans-serif; min-width: 160px;">
          <div style="font-weight: 700; font-size: 13px; color: ${config.color}; margin-bottom: 4px;">
            ${config.label}
          </div>
          <div style="font-size: 12px; color: #374151; margin-bottom: 6px;">
            ${inc.description || 'No details provided'}
          </div>
          <div style="font-size: 11px; color: #9ca3af;">
            Reported by: ${inc.reporter || 'Unknown'}
          </div>
        </div>
      `);

      marker.on('click', () => setSelected(inc));
      markersRef.current.push(marker);
    });
  }, [incidents, mapReady]);

  const handleLocateMe = () => {
    navigator.geolocation.getCurrentPosition((pos) => {
      mapInstanceRef.current?.setView(
        [pos.coords.latitude, pos.coords.longitude], 15
      );
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
        {Object.entries(incidentConfig).map(([type, cfg]) => {
          const count = incidents.filter(i => i.type === type).length;
          return (
            <div key={type} style={{
              display: 'flex', alignItems: 'center', gap: '8px',
              background: '#fff', border: '1px solid #e2e8f0',
              borderRadius: '8px', padding: '8px 14px',
              fontSize: '13px', fontWeight: '600'
            }}>
              <span style={{
                width: 10, height: 10, borderRadius: '50%',
                background: cfg.color, display: 'inline-block'
              }} />
              {cfg.label}: {count}
            </div>
          );
        })}
        <div style={{
          display: 'flex', alignItems: 'center', gap: '8px',
          background: '#fff', border: '1px solid #e2e8f0',
          borderRadius: '8px', padding: '8px 14px',
          fontSize: '13px', fontWeight: '600', color: '#059669'
        }}>
          Total: {incidents.length}
        </div>
      </div>

      <div style={{ position: 'relative', borderRadius: '12px', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
        <div ref={mapRef} style={{ height: '480px', width: '100%' }} />

        <button
          onClick={handleLocateMe}
          style={{
            position: 'absolute', top: 16, right: 16, zIndex: 1000,
            background: '#fff', border: '1px solid #e2e8f0',
            borderRadius: '8px', padding: '8px 12px',
            fontSize: '12px', fontWeight: '600',
            cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
          }}
        >
          Find my location
        </button>

        <div style={{
          position: 'absolute', bottom: 16, left: 16, zIndex: 1000,
          background: 'rgba(255,255,255,0.95)', borderRadius: '8px',
          padding: '10px 14px', fontSize: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
        }}>
          <div style={{ fontWeight: '700', marginBottom: '6px', fontSize: '11px', color: '#64748b' }}>
            LEGEND
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#3b82f6', display: 'inline-block' }} />
            <span style={{ color: '#374151' }}>Your location</span>
          </div>
          {Object.entries(incidentConfig).map(([type, cfg]) => (
            <div key={type} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: cfg.color, display: 'inline-block' }} />
              <span style={{ color: '#374151' }}>{cfg.label}</span>
            </div>
          ))}
        </div>
      </div>

      {selected && (
        <div style={{
          background: '#fff', border: '1px solid #e2e8f0',
          borderRadius: '10px', padding: '1rem',
          display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start'
        }}>
          <div>
            <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '4px' }}>SELECTED INCIDENT</div>
            <div style={{ fontWeight: '700', color: incidentConfig[selected.type]?.color }}>
              {incidentConfig[selected.type]?.label || selected.type}
            </div>
            <div style={{ fontSize: '13px', color: '#374151', marginTop: '4px' }}>{selected.description}</div>
            <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '4px' }}>By: {selected.reporter}</div>
          </div>
          <button
            onClick={() => setSelected(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: '18px' }}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}