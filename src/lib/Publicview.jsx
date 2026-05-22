import React, { useState, useEffect, useRef } from 'react';
import { auth, db } from '../firebaseConfig.js';
import { signOut } from 'firebase/auth';
import {
  collection, addDoc, onSnapshot, query, orderBy,
  serverTimestamp, doc
} from 'firebase/firestore';
import { Camera, MapPin, Send, LogOut, Star, AlertTriangle, CheckCircle, Clock, XCircle, Shield, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import LocationPicker from './LocationPicker.jsx';

const TYPE_CONFIG = {
  congestion: { color: '#f59e0b', label: 'Traffic Jam', emoji: '🚦' },
  accident:   { color: '#ef4444', label: 'Accident',    emoji: '💥' },
  hazard:     { color: '#8b5cf6', label: 'Road Block',  emoji: '🚧' },
};

const DEFAULT_LAT = 19.1654;
const DEFAULT_LNG = 73.2595;

function ScoreBadge({ score }) {
  const clamped = Math.max(0, Math.min(100, score ?? 50));
  const color = clamped >= 70 ? '#10b981' : clamped >= 40 ? '#f59e0b' : '#ef4444';
  const label = clamped >= 70 ? 'Trusted' : clamped >= 40 ? 'Moderate' : 'Low Trust';
  const bars = Math.round(clamped / 20);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '12px', padding: '10px 16px' }}>
      <Star size={18} fill={color} color={color} />
      <div>
        <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.5)', fontWeight: '600', textTransform: 'uppercase' }}>Credibility</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
          <span style={{ fontWeight: '800', fontSize: '18px', color, fontFamily: 'monospace' }}>{clamped}</span>
          <span style={{ fontSize: '11px', color, fontWeight: '700', background: color + '22', padding: '1px 7px', borderRadius: '4px' }}>{label}</span>
        </div>
        <div style={{ display: 'flex', gap: '3px', marginTop: '4px' }}>
          {[1,2,3,4,5].map(i => (
            <div key={i} style={{ width: '20px', height: '4px', borderRadius: '2px', background: i <= bars ? color : 'rgba(255,255,255,0.15)' }} />
          ))}
        </div>
      </div>
    </div>
  );
}

function StatusPill({ status }) {
  const map = {
    verified: { bg: '#dcfce7', color: '#166534', icon: <CheckCircle size={11} />, label: 'Verified' },
    rejected: { bg: '#fee2e2', color: '#991b1b', icon: <XCircle size={11} />, label: 'Rejected' },
    pending:  { bg: '#fef9c3', color: '#854d0e', icon: <Clock size={11} />, label: 'Pending' },
  };
  const s = map[status] || map.pending;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10px', fontWeight: '700', padding: '2px 8px', borderRadius: '4px', background: s.bg, color: s.color }}>
      {s.icon}{s.label.toUpperCase()}
    </span>
  );
}

function LiveMap({ incidents }) {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef([]);
  const [mapReady, setMapReady] = useState(false);
  const [leafletLoaded, setLeafletLoaded] = useState(false);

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

  useEffect(() => {
    if (!leafletLoaded || mapInstanceRef.current) return;
    const timer = setTimeout(() => {
      if (!mapRef.current) return;
      navigator.geolocation.getCurrentPosition(
        pos => initMap(pos.coords.latitude, pos.coords.longitude),
        ()  => initMap(DEFAULT_LAT, DEFAULT_LNG)
      );
    }, 150);
    return () => clearTimeout(timer);
  }, [leafletLoaded]);

  const initMap = (lat, lng) => {
    if (!mapRef.current || mapInstanceRef.current) return;
    const L = window.L;
    const map = L.map(mapRef.current, { center: [lat, lng], zoom: 13 });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
    }).addTo(map);
    L.circleMarker([lat, lng], {
      radius: 8, fillColor: '#3b82f6', color: '#fff', weight: 2, fillOpacity: 1,
    }).addTo(map).bindPopup('<b>You are here</b>');
    mapInstanceRef.current = map;
    setMapReady(true);
  };

  useEffect(() => {
    if (!mapReady || !mapInstanceRef.current) return;
    const L = window.L;
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];
    incidents.filter(i => i.status === 'verified').forEach(inc => {
      const cfg = TYPE_CONFIG[inc.type] || TYPE_CONFIG.hazard;
      const hasExact = !!(inc.lat && inc.lng);
      const lat = inc.lat || DEFAULT_LAT + (Math.random() - 0.5) * 0.05;
      const lng = inc.lng || DEFAULT_LNG + (Math.random() - 0.5) * 0.05;
      const marker = L.circleMarker([lat, lng], {
        radius: hasExact ? 10 : 8,
        fillColor: cfg.color,
        color: hasExact ? '#fff' : '#94a3b8',
        weight: 2,
        fillOpacity: hasExact ? 0.85 : 0.5,
      }).addTo(mapInstanceRef.current);
      marker.bindPopup(`
        <div style="font-family:sans-serif;min-width:160px">
          <div style="font-weight:700;font-size:13px;color:${cfg.color};margin-bottom:4px">${cfg.emoji} ${cfg.label}</div>
          <div style="font-size:12px;color:#374151;margin-bottom:4px">${inc.description || ''}</div>
          <div style="font-size:11px;color:#6b7280">📍 ${inc.address || ''}</div>
          <div style="font-size:11px;color:#9ca3af;margin-top:4px">By: ${inc.reporter || 'Unknown'}</div>
        </div>
      `);
      markersRef.current.push(marker);
    });
  }, [incidents, mapReady]);

  // re-render markers when switching to live tab
  const refreshMarkers = () => {
    if (!mapReady || !mapInstanceRef.current) return;
    // invalidate map size in case it was hidden when initialized
    setTimeout(() => mapInstanceRef.current?.invalidateSize(), 100);
  };

  return (
    <div style={{ position: 'relative', borderRadius: '16px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.1)' }}>
      <div ref={mapRef} style={{ height: '420px', width: '100%', background: '#1e293b' }} />
      <button
        onClick={() => navigator.geolocation.getCurrentPosition(pos => mapInstanceRef.current?.setView([pos.coords.latitude, pos.coords.longitude], 15))}
        style={{ position: 'absolute', top: 12, right: 12, zIndex: 1000, background: 'white', border: 'none', borderRadius: '8px', padding: '8px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.2)', display: 'flex', alignItems: 'center', gap: '4px', color: '#1e293b' }}>
        <MapPin size={13} /> Find me
      </button>
      <div style={{ position: 'absolute', bottom: 16, left: 16, zIndex: 1000, background: 'rgba(255,255,255,0.95)', borderRadius: '8px', padding: '10px 14px', fontSize: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.15)' }}>
        <div style={{ fontWeight: '700', marginBottom: '6px', fontSize: '11px', color: '#64748b' }}>LEGEND</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#3b82f6', display: 'inline-block' }} />
          <span style={{ color: '#374151' }}>Your location</span>
        </div>
        {Object.entries(TYPE_CONFIG).map(([type, cfg]) => (
          <div key={type} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: cfg.color, display: 'inline-block' }} />
            <span style={{ color: '#374151' }}>{cfg.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PublicView({ user }) {
  const [tab, setTab]                   = useState('report');
  const [desc, setDesc]                 = useState('');
  const [incType, setIncType]           = useState('congestion');
  const [photo, setPhoto]               = useState(null);
  const [photoFile, setPhotoFile]       = useState(null);
  const [locationText, setLocationText] = useState('');
  const [gpsCoords, setGpsCoords]       = useState(null);
  const [gpsStatus, setGpsStatus]       = useState('idle');
  const [submitting, setSubmitting]     = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [myScore, setMyScore]           = useState(50);
  const [myIncidents, setMyIncidents]   = useState([]);
  const [allIncidents, setAllIncidents] = useState([]);
  const [showWebcam, setShowWebcam]     = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const fileInputRef = useRef();
  const videoRef     = useRef();
  const streamRef    = useRef();

  useEffect(() => {
    if (!user) return;
    return onSnapshot(doc(db, 'users', user.uid), (snap) => {
      if (snap.exists()) setMyScore(snap.data().score ?? 50);
    });
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'incidents'), orderBy('timestamp', 'desc'));
    return onSnapshot(q, (snap) => {
      const all = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setAllIncidents(all);
      setMyIncidents(all.filter(i => i.reporterUid === user.uid));
    });
  }, [user]);

  const detectGPS = () => {
    setGpsStatus('loading');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setGpsCoords({ lat: latitude, lng: longitude });
        try {
          const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`);
          const data = await res.json();
          const specific = [
            data.locality,
            data.localityInfo?.administrative?.[3]?.name,
            data.city || data.principalSubdivision,
            data.postcode
          ].filter(Boolean).join(', ');
          setLocationText(specific || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        } catch {
          setLocationText(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        }
        setGpsStatus('done');
      },
      (err) => {
        if (err.code === 1) { setGpsStatus('denied'); } else { setGpsStatus('error'); }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setPhoto(ev.target.result);
    reader.readAsDataURL(file);
  };

  const startWebcam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      setShowWebcam(true);
      setTimeout(() => { if (videoRef.current) videoRef.current.srcObject = stream; }, 100);
    } catch {
      alert('Camera access denied. Please allow camera permission in browser settings.');
    }
  };

  const captureSnapshot = () => {
    const canvas = document.createElement('canvas');
    canvas.width  = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    canvas.getContext('2d').drawImage(videoRef.current, 0, 0);
    const dataUrl = canvas.toDataURL('image/jpeg');
    canvas.toBlob(blob => {
      setPhotoFile(new File([blob], 'camera.jpg', { type: 'image/jpeg' }));
    }, 'image/jpeg');
    setPhoto(dataUrl);
    stopWebcam();
  };

  const stopWebcam = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    setShowWebcam(false);
  };

  const toBase64 = (file) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result.split(',')[1]);
    r.onerror = rej;
    r.readAsDataURL(file);
  });

  const handleSubmit = async () => {
    if (!desc.trim() || !photo || !locationText.trim()) return;
    setSubmitting(true);
    try {
      const photoBase64 = await toBase64(photoFile);
      await addDoc(collection(db, 'incidents'), {
        type: incType,
        description: desc,
        address: locationText,
        lat: gpsCoords?.lat || null,
        lng: gpsCoords?.lng || null,
        photoBase64,
        photoMimeType: photoFile?.type || 'image/jpeg',
        timestamp: serverTimestamp(),
        reporter: user.displayName,
        reporterUid: user.uid,
        status: 'pending',
      });
      setDesc(''); setPhoto(null); setPhotoFile(null);
      setLocationText(''); setGpsCoords(null); setGpsStatus('idle');
      setSubmitSuccess(true);
      setTimeout(() => setSubmitSuccess(false), 3000);
    } catch (err) { console.error(err); }
    setSubmitting(false);
  };

  const canSubmit = desc.trim() && photo && locationText.trim() && !submitting;

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f2027 100%)', fontFamily: "'DM Sans', 'Segoe UI', sans-serif", color: 'white' }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.08)', backdropFilter: 'blur(10px)', position: 'sticky', top: 0, zIndex: 50, background: 'rgba(15,23,42,0.85)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ background: '#2563eb', padding: '6px', borderRadius: '8px' }}>
            <Shield size={18} color="white" />
          </div>
          <div>
            <div style={{ fontWeight: '800', fontSize: '15px' }}>TrafficFlow</div>
            <div style={{ fontSize: '10px', color: 'rgba(255,255,255,0.45)' }}>Citizen Reporter</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <ScoreBadge score={myScore} />
          <div style={{ fontSize: '13px', fontWeight: '700' }}>{user.displayName?.split(' ')[0]}</div>
          <button onClick={() => signOut(auth)} style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.6)', borderRadius: '8px', padding: '6px', cursor: 'pointer' }}>
            <LogOut size={15} />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', padding: '16px 20px 0', gap: '8px' }}>
        {[
          { id: 'report', label: '📸 Report Incident' },
          { id: 'feed',   label: '📋 My Reports' },
          { id: 'live',   label: '🗺️ Live Map' },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{
            padding: '8px 16px', borderRadius: '8px', border: 'none', cursor: 'pointer',
            fontWeight: '700', fontSize: '13px',
            background: tab === t.id ? '#2563eb' : 'rgba(255,255,255,0.07)',
            color: tab === t.id ? 'white' : 'rgba(255,255,255,0.5)',
          }}>{t.label}</button>
        ))}
      </div>

      <div style={{ padding: '20px', maxWidth: '700px', margin: '0 auto' }}>
        <AnimatePresence mode="wait">

          {/* REPORT TAB */}
          {tab === 'report' && (
            <motion.div key="report" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <AnimatePresence>
                {submitSuccess && (
                  <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
                    style={{ background: '#10b981', borderRadius: '12px', padding: '14px 18px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '700' }}>
                    <CheckCircle size={18} /> Incident submitted! Pending officer review.
                  </motion.div>
                )}
              </AnimatePresence>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

                {/* Photo Upload */}
                <div style={{ background: 'rgba(255,255,255,0.04)', border: `2px dashed ${photo ? '#10b981' : 'rgba(255,255,255,0.15)'}`, borderRadius: '16px', overflow: 'hidden', minHeight: '200px', position: 'relative' }}>
                  {photo ? (
                    <>
                      <img src={photo} alt="preview" style={{ width: '100%', height: '220px', objectFit: 'cover', display: 'block' }} />
                      <div style={{ position: 'absolute', top: '10px', right: '10px', display: 'flex', gap: '8px' }}>
                        <button onClick={() => { setPhoto(null); setPhotoFile(null); }} style={{ background: 'rgba(0,0,0,0.6)', color: 'white', border: 'none', borderRadius: '6px', padding: '4px 10px', fontSize: '12px', cursor: 'pointer', fontWeight: '700' }}>✕ Remove</button>
                        <button onClick={() => fileInputRef.current?.click()} style={{ background: 'rgba(37,99,235,0.8)', color: 'white', border: 'none', borderRadius: '6px', padding: '4px 10px', fontSize: '12px', cursor: 'pointer', fontWeight: '700' }}>Change</button>
                      </div>
                      <div style={{ position: 'absolute', bottom: '10px', left: '10px', background: '#10b981', borderRadius: '6px', padding: '3px 10px', fontSize: '11px', fontWeight: '700' }}>✓ Photo added</div>
                    </>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '200px', gap: '12px' }}>
                      <div style={{ background: 'rgba(37,99,235,0.2)', padding: '16px', borderRadius: '50%' }}>
                        <Camera size={32} color="#2563eb" />
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontWeight: '700', fontSize: '15px' }}>Upload Photo <span style={{ color: '#ef4444' }}>*</span></div>
                        <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.4)', marginTop: '4px' }}>Required for verification</div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button onClick={() => fileInputRef.current?.click()} style={{ background: '#2563eb', color: 'white', border: 'none', borderRadius: '8px', padding: '8px 16px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}>📁 Gallery</button>
                        <button onClick={startWebcam} style={{ background: 'rgba(255,255,255,0.1)', color: 'white', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '8px', padding: '8px 16px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}>📷 Camera</button>
                      </div>
                    </div>
                  )}
                  <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handlePhotoSelect} />
                </div>

                {/* Incident Type */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                  {Object.entries(TYPE_CONFIG).map(([key, cfg]) => (
                    <button key={key} onClick={() => setIncType(key)} style={{
                      padding: '12px 8px', borderRadius: '10px',
                      border: `2px solid ${incType === key ? cfg.color : 'rgba(255,255,255,0.1)'}`,
                      background: incType === key ? cfg.color + '22' : 'rgba(255,255,255,0.04)',
                      color: incType === key ? cfg.color : 'rgba(255,255,255,0.6)',
                      cursor: 'pointer', textAlign: 'center',
                    }}>
                      <div style={{ fontSize: '20px' }}>{cfg.emoji}</div>
                      <div style={{ fontSize: '11px', fontWeight: '700', marginTop: '4px' }}>{cfg.label}</div>
                    </button>
                  ))}
                </div>

                {/* Location */}
                <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '12px', padding: '14px', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', marginBottom: '10px' }}>
                    📍 Location <span style={{ color: '#ef4444' }}>*</span>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      value={locationText}
                      onChange={e => setLocationText(e.target.value)}
                      placeholder="Type address or use GPS or pin on map..."
                      style={{ flex: 1, background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', padding: '10px 12px', color: 'white', fontSize: '13px', outline: 'none' }}
                    />
                    <button onClick={detectGPS} disabled={gpsStatus === 'loading'} style={{ background: gpsStatus === 'done' ? '#10b981' : '#2563eb', color: 'white', border: 'none', borderRadius: '8px', padding: '10px 14px', cursor: 'pointer', fontWeight: '700', fontSize: '13px', opacity: gpsStatus === 'loading' ? 0.7 : 1, whiteSpace: 'nowrap' }}>
                      {gpsStatus === 'loading' ? '⏳' : gpsStatus === 'done' ? '✓ GPS' : '📍 GPS'}
                    </button>
                  </div>
                  {/* pin on map button */}
                  <button
                    onClick={() => setShowLocationPicker(true)}
                    style={{ width: '100%', marginTop: '8px', padding: '10px', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', color: '#ef4444', fontWeight: '700', fontSize: '13px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                    <MapPin size={14} /> Pin Exact Location on Map
                  </button>
                  {gpsCoords && (
                    <div style={{ fontSize: '11px', color: '#10b981', marginTop: '6px' }}>
                      ✓ Exact GPS saved: {gpsCoords.lat.toFixed(4)}, {gpsCoords.lng.toFixed(4)}
                    </div>
                  )}
                  {gpsStatus === 'error' && <div style={{ fontSize: '11px', color: '#ef4444', marginTop: '6px' }}>GPS signal weak — use Pin on Map instead.</div>}
                  {gpsStatus === 'denied' && <div style={{ fontSize: '11px', color: '#ef4444', marginTop: '6px' }}>Location denied — use Pin on Map to set location manually.</div>}
                </div>

                {/* Description */}
                <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '12px', padding: '14px', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', marginBottom: '10px' }}>
                    ✏️ Description <span style={{ color: '#ef4444' }}>*</span>
                  </div>
                  <textarea value={desc} onChange={e => setDesc(e.target.value)} placeholder="Describe what you see — be specific..." rows={3}
                    style={{ width: '100%', background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', padding: '10px 12px', color: 'white', fontSize: '13px', outline: 'none', resize: 'none', boxSizing: 'border-box' }} />
                </div>

                {/* score notice */}
                <div style={{ background: 'rgba(37,99,235,0.1)', border: '1px solid rgba(37,99,235,0.25)', borderRadius: '10px', padding: '12px 14px', fontSize: '12px', color: 'rgba(255,255,255,0.6)', display: 'flex', gap: '8px' }}>
                  <Star size={14} color="#2563eb" style={{ flexShrink: 0, marginTop: '1px' }} />
                  <span>Verified reports <strong style={{ color: '#10b981' }}>+5 pts</strong>, rejected reports <strong style={{ color: '#ef4444' }}>−10 pts</strong>.</span>
                </div>

                {/* Submit */}
                <button onClick={handleSubmit} disabled={!canSubmit} style={{ width: '100%', padding: '15px', borderRadius: '12px', border: 'none', background: canSubmit ? 'linear-gradient(135deg, #2563eb, #1d4ed8)' : 'rgba(255,255,255,0.1)', color: canSubmit ? 'white' : 'rgba(255,255,255,0.3)', fontWeight: '800', fontSize: '15px', cursor: canSubmit ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', boxShadow: canSubmit ? '0 4px 20px rgba(37,99,235,0.4)' : 'none' }}>
                  <Send size={17} />
                  {submitting ? 'Submitting...' : 'Submit Incident Report'}
                </button>
                {!canSubmit && !submitting && (
                  <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.35)', textAlign: 'center', marginTop: '-8px' }}>
                    {!photo ? '⬆ Photo required' : !locationText.trim() ? '📍 Location required' : !desc.trim() ? '✏️ Description required' : ''}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* MY REPORTS TAB */}
          {tab === 'feed' && (
            <motion.div key="feed" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <div style={{ fontWeight: '800', fontSize: '18px' }}>My Reports</div>
                <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.4)' }}>{myIncidents.length} submitted</div>
              </div>
              {myIncidents.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '3rem', color: 'rgba(255,255,255,0.3)' }}>
                  <AlertTriangle size={36} style={{ marginBottom: '12px' }} />
                  <div>No reports yet. Submit your first incident!</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {myIncidents.map(inc => {
                    const cfg = TYPE_CONFIG[inc.type] || TYPE_CONFIG.hazard;
                    return (
                      <motion.div key={inc.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                        style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '14px', overflow: 'hidden' }}>
                        <div style={{ display: 'flex', gap: '12px' }}>
                          {inc.photoBase64 && (
                            <img src={`data:${inc.photoMimeType};base64,${inc.photoBase64}`} alt="incident" style={{ width: '90px', height: '90px', objectFit: 'cover', flexShrink: 0 }} />
                          )}
                          <div style={{ padding: '12px 12px 12px 0', flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                              <span style={{ fontSize: '16px' }}>{cfg.emoji}</span>
                              <span style={{ fontSize: '13px', fontWeight: '700', color: cfg.color }}>{cfg.label}</span>
                              <StatusPill status={inc.status || 'pending'} />
                            </div>
                            <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.6)', marginBottom: '4px' }}>📍 {inc.address}</div>
                            <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.5)' }}>{inc.description}</div>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {/* LIVE MAP TAB */}
          {tab === 'live' && (
            <motion.div key="live" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <div style={{ marginBottom: '16px' }}>
                <div style={{ fontWeight: '800', fontSize: '18px' }}>Live Traffic Map</div>
                <div style={{ fontSize: '13px', color: 'rgba(255,255,255,0.4)', marginTop: '4px' }}>
                  {allIncidents.filter(i => i.status === 'verified').length} verified incidents — click any marker for details
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
                {Object.entries(TYPE_CONFIG).map(([type, cfg]) => (
                  <div key={type} style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', padding: '6px 12px', fontSize: '12px', fontWeight: '600' }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: cfg.color, display: 'inline-block' }} />
                    {cfg.label}: {allIncidents.filter(i => i.type === type && i.status === 'verified').length}
                  </div>
                ))}
              </div>
              <LiveMap incidents={allIncidents} />
              <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {allIncidents.filter(i => i.status === 'verified').length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: 'rgba(255,255,255,0.3)', background: 'rgba(255,255,255,0.04)', borderRadius: '12px' }}>
                    No verified incidents right now.
                  </div>
                ) : (
                  allIncidents.filter(i => i.status === 'verified').map(inc => {
                    const cfg = TYPE_CONFIG[inc.type] || TYPE_CONFIG.hazard;
                    return (
                      <div key={inc.id} style={{ background: 'rgba(255,255,255,0.04)', border: `1px solid ${cfg.color}33`, borderLeft: `4px solid ${cfg.color}`, borderRadius: '12px', padding: '14px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                            <span style={{ fontSize: '18px' }}>{cfg.emoji}</span>
                            <span style={{ fontWeight: '700', color: cfg.color }}>{cfg.label}</span>
                          </div>
                          <StatusPill status="verified" />
                        </div>
                        <div style={{ marginTop: '8px', fontSize: '13px', color: 'rgba(255,255,255,0.8)' }}>{inc.description}</div>
                        <div style={{ marginTop: '6px', fontSize: '11px', color: 'rgba(255,255,255,0.4)' }}>📍 {inc.address} · by {inc.reporter}</div>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      </div>

      {/* Webcam Modal */}
      {showWebcam && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.9)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 9999, gap: '16px' }}>
          <div style={{ position: 'relative' }}>
            <video ref={videoRef} autoPlay playsInline style={{ width: '500px', maxWidth: '90vw', borderRadius: '12px', display: 'block' }} />
            <button onClick={stopWebcam} style={{ position: 'absolute', top: '10px', right: '10px', background: 'rgba(0,0,0,0.6)', border: 'none', color: 'white', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <X size={16} />
            </button>
          </div>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button onClick={captureSnapshot} style={{ padding: '12px 32px', background: '#2563eb', color: 'white', border: 'none', borderRadius: '10px', fontWeight: '700', fontSize: '15px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Camera size={18} /> Take Photo
            </button>
            <button onClick={stopWebcam} style={{ padding: '12px 32px', background: '#ef4444', color: 'white', border: 'none', borderRadius: '10px', fontWeight: '700', fontSize: '15px', cursor: 'pointer' }}>
              Cancel
            </button>
          </div>
          <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: '12px', margin: 0 }}>Position the camera and click Take Photo</p>
        </div>
      )}

      {/* Location Picker Modal */}
      {showLocationPicker && (
        <LocationPicker
          onConfirm={(loc) => {
            setGpsCoords({ lat: loc.lat, lng: loc.lng });
            setLocationText(loc.address);
            setGpsStatus('done');
            setShowLocationPicker(false);
          }}
          onClose={() => setShowLocationPicker(false)}
        />
      )}

    </div>
  );
}