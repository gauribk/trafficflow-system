import { useEffect, useRef, useState } from 'react';
import { MapPin, X, Check } from 'lucide-react';

const DEFAULT_LAT = 19.1654;
const DEFAULT_LNG = 73.2595;

export default function LocationPicker({ onConfirm, onClose }) {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const [leafletLoaded, setLeafletLoaded] = useState(false);
  const [selectedCoords, setSelectedCoords] = useState(null);
  const [address, setAddress] = useState('');
  const [loadingAddress, setLoadingAddress] = useState(false);

  // load leaflet
  useEffect(() => {
    if (window.L) { setLeafletLoaded(true); return; }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.onload = () => setLeafletLoaded(true);
    document.head.appendChild(script);
  }, []);

  // init map after leaflet loads
  useEffect(() => {
    if (!leafletLoaded) return;
    const timer = setTimeout(() => {
      if (!mapRef.current || mapInstanceRef.current) return;
      const L = window.L;

      // try to get user's real location first
      navigator.geolocation.getCurrentPosition(
        pos => initMap(pos.coords.latitude, pos.coords.longitude, L),
        ()  => initMap(DEFAULT_LAT, DEFAULT_LNG, L),
        { timeout: 5000 }
      );
    }, 100);
    return () => clearTimeout(timer);
  }, [leafletLoaded]);

  const initMap = (lat, lng, L) => {
    if (!mapRef.current || mapInstanceRef.current) return;

    const map = L.map(mapRef.current, { center: [lat, lng], zoom: 15 });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
    }).addTo(map);

    // custom red pin icon
    const pinIcon = L.divIcon({
      html: `<div style="
        width: 30px; height: 30px;
        background: #ef4444;
        border: 3px solid white;
        border-radius: 50% 50% 50% 0;
        transform: rotate(-45deg);
        box-shadow: 0 2px 8px rgba(0,0,0,0.4);
      "></div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 30],
      className: '',
    });

    // place initial marker at user location
    const marker = L.marker([lat, lng], {
      icon: pinIcon,
      draggable: true,
    }).addTo(map);

    markerRef.current = marker;
    setSelectedCoords({ lat, lng });
    fetchAddress(lat, lng);

    // update on drag
    marker.on('dragend', (e) => {
      const { lat, lng } = e.target.getLatLng();
      setSelectedCoords({ lat, lng });
      fetchAddress(lat, lng);
    });

    // click on map to move pin
    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      marker.setLatLng([lat, lng]);
      setSelectedCoords({ lat, lng });
      fetchAddress(lat, lng);
    });

    mapInstanceRef.current = map;
  };

  const fetchAddress = async (lat, lng) => {
    setLoadingAddress(true);
    try {
      const res = await fetch(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`
      );
      const data = await res.json();
      const specific = [
        data.locality,
        data.localityInfo?.administrative?.[3]?.name,
        data.city || data.principalSubdivision,
        data.postcode
      ].filter(Boolean).join(', ');
      setAddress(specific || `${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    } catch {
      setAddress(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    }
    setLoadingAddress(false);
  };

  const handleConfirm = () => {
    if (!selectedCoords) return;
    onConfirm({
      lat: selectedCoords.lat,
      lng: selectedCoords.lng,
      address: address,
    });
  };

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'rgba(0,0,0,0.85)',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      zIndex: 9999, padding: '20px',
    }}>
      <div style={{
        width: '100%', maxWidth: '600px',
        background: '#1e293b', borderRadius: '16px',
        overflow: 'hidden', boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
      }}>

        {/* header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.08)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <MapPin size={18} color="#ef4444" />
            <span style={{ fontWeight: '700', fontSize: '15px', color: 'white' }}>Pin Exact Location</span>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.5)', cursor: 'pointer' }}>
            <X size={20} />
          </button>
        </div>

        {/* instruction */}
        <div style={{ padding: '10px 20px', background: 'rgba(37,99,235,0.15)', borderBottom: '1px solid rgba(37,99,235,0.2)' }}>
          <p style={{ margin: 0, fontSize: '12px', color: 'rgba(255,255,255,0.6)' }}>
            📍 <strong style={{ color: 'white' }}>Click anywhere on the map</strong> or <strong style={{ color: 'white' }}>drag the red pin</strong> to set the exact incident location
          </p>
        </div>

        {/* map */}
        <div ref={mapRef} style={{ height: '350px', width: '100%' }} />

        {/* selected address */}
        <div style={{ padding: '14px 20px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', marginBottom: '6px', fontWeight: '600', textTransform: 'uppercase' }}>
            Selected Location
          </div>
          <div style={{
            background: 'rgba(255,255,255,0.06)', borderRadius: '8px',
            padding: '10px 12px', fontSize: '13px', color: 'white',
            minHeight: '36px', display: 'flex', alignItems: 'center', gap: '8px',
          }}>
            <MapPin size={14} color="#ef4444" style={{ flexShrink: 0 }} />
            {loadingAddress
              ? <span style={{ color: 'rgba(255,255,255,0.4)' }}>Getting address...</span>
              : <span>{address || 'Click on the map to select location'}</span>
            }
          </div>
          {selectedCoords && (
            <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.3)', marginTop: '4px' }}>
              GPS: {selectedCoords.lat.toFixed(6)}, {selectedCoords.lng.toFixed(6)}
            </div>
          )}
        </div>

        {/* buttons */}
        <div style={{ padding: '0 20px 20px', display: 'flex', gap: '10px' }}>
          <button onClick={onClose} style={{
            flex: 1, padding: '12px', background: 'rgba(255,255,255,0.07)',
            color: 'rgba(255,255,255,0.6)', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '10px', fontWeight: '600', fontSize: '14px', cursor: 'pointer',
          }}>
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={!selectedCoords || loadingAddress}
            style={{
              flex: 2, padding: '12px',
              background: selectedCoords ? 'linear-gradient(135deg, #2563eb, #1d4ed8)' : 'rgba(255,255,255,0.1)',
              color: selectedCoords ? 'white' : 'rgba(255,255,255,0.3)',
              border: 'none', borderRadius: '10px', fontWeight: '700',
              fontSize: '14px', cursor: selectedCoords ? 'pointer' : 'not-allowed',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              boxShadow: selectedCoords ? '0 4px 12px rgba(37,99,235,0.4)' : 'none',
            }}>
            <Check size={16} /> Confirm Location
          </button>
        </div>
      </div>
    </div>
  );
}