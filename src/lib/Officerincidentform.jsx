import { useState, useRef } from 'react';
import { db, auth } from '../firebaseConfig.js';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { PlusCircle, MapPin, Camera, X } from 'lucide-react';
import LocationPicker from './LocationPicker.jsx';

export default function OfficerIncidentForm({ user }) {
  const [incType, setIncType]           = useState('congestion');
  const [desc, setDesc]                 = useState('');
  const [locationText, setLocationText] = useState('');
  const [gpsCoords, setGpsCoords]       = useState(null);
  const [gpsStatus, setGpsStatus]       = useState('idle');
  const [photo, setPhoto]               = useState(null);
  const [photoFile, setPhotoFile]       = useState(null);
  const [showPicker, setShowPicker]     = useState(false);
  const [submitting, setSubmitting]     = useState(false);
  const fileRef = useRef();

  const detectGPS = () => {
    setGpsStatus('loading');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setGpsCoords({ lat: latitude, lng: longitude });
        try {
          const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`);
          const data = await res.json();
          const addr = [
            data.locality,
            data.localityInfo?.administrative?.[3]?.name,
            data.city || data.principalSubdivision,
            data.postcode
          ].filter(Boolean).join(', ');
          setLocationText(addr || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        } catch { setLocationText(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`); }
        setGpsStatus('done');
      },
      () => setGpsStatus('error'),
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

  const toBase64 = (file) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result.split(',')[1]);
    r.onerror = rej;
    r.readAsDataURL(file);
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!desc.trim()) return;
    setSubmitting(true);
    try {
      let photoBase64 = null;
      let photoMimeType = null;
      if (photoFile) {
        photoBase64 = await toBase64(photoFile);
        photoMimeType = photoFile.type;
      }
      await addDoc(collection(db, 'incidents'), {
        type: incType,
        description: desc,
        address: locationText || 'Location not provided',
        lat: gpsCoords?.lat || null,
        lng: gpsCoords?.lng || null,
        photoBase64,
        photoMimeType,
        timestamp: serverTimestamp(),
        reporter: user.displayName,
        reporterUid: user.uid,
        // officer incidents auto-verified
        status: 'verified',
      });
      setDesc(''); setLocationText(''); setGpsCoords(null);
      setGpsStatus('idle'); setPhoto(null); setPhotoFile(null);
    } catch (err) {
      console.error(err);
      alert('Could not save report.');
    }
    setSubmitting(false);
  };

  return (
    <div className="app-card">
      <div className="app-card-title"><PlusCircle size={16} /> Add Incident</div>
      <form onSubmit={handleSubmit} className="space-y-4">

        {/* type */}
        <div className="form-group">
          <label className="form-label">Incident Type</label>
          <select className="form-select" value={incType} onChange={e => setIncType(e.target.value)}>
            <option value="congestion">Traffic Jam</option>
            <option value="accident">Accident</option>
            <option value="hazard">Road Block</option>
          </select>
        </div>

        {/* location */}
        <div className="form-group">
          <label className="form-label">Location</label>
          <div style={{ display: 'flex', gap: '6px' }}>
            <input
              className="form-select"
              type="text"
              placeholder="Type or use GPS..."
              value={locationText}
              onChange={e => setLocationText(e.target.value)}
              style={{ flex: 1 }}
            />
            <button
              type="button"
              onClick={detectGPS}
              disabled={gpsStatus === 'loading'}
              style={{
                padding: '8px 10px', borderRadius: '8px', border: '1px solid #e2e8f0',
                background: gpsStatus === 'done' ? '#dcfce7' : 'white',
                color: gpsStatus === 'done' ? '#16a34a' : '#475569',
                cursor: 'pointer', fontSize: '12px', fontWeight: '600', whiteSpace: 'nowrap',
              }}
            >
              {gpsStatus === 'loading' ? '⏳' : gpsStatus === 'done' ? '✓ GPS' : '📍 GPS'}
            </button>
          </div>
          {/* pin on map */}
          <button
            type="button"
            onClick={() => setShowPicker(true)}
            style={{
              width: '100%', marginTop: '6px', padding: '8px',
              background: '#fef2f2', border: '1px solid #fecaca',
              borderRadius: '8px', color: '#ef4444', fontWeight: '600',
              fontSize: '12px', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px',
            }}
          >
            <MapPin size={13} /> Pin Exact Location on Map
          </button>
          {gpsCoords && (
            <p style={{ fontSize: '11px', color: '#10b981', margin: '4px 0 0' }}>
              ✓ Exact coords saved: {gpsCoords.lat.toFixed(4)}, {gpsCoords.lng.toFixed(4)}
            </p>
          )}
        </div>

        {/* photo upload */}
        <div className="form-group">
          <label className="form-label">Photo (optional)</label>
          {photo ? (
            <div style={{ position: 'relative' }}>
              <img src={photo} alt="preview" style={{ width: '100%', height: '120px', objectFit: 'cover', borderRadius: '8px' }} />
              <button
                type="button"
                onClick={() => { setPhoto(null); setPhotoFile(null); }}
                style={{ position: 'absolute', top: '6px', right: '6px', background: 'rgba(0,0,0,0.6)', border: 'none', color: 'white', borderRadius: '50%', width: '24px', height: '24px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={13} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              style={{
                width: '100%', padding: '10px', borderRadius: '8px',
                border: '2px dashed #e2e8f0', background: '#f8fafc',
                color: '#64748b', cursor: 'pointer', fontSize: '13px',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
              }}
            >
              <Camera size={14} /> Upload Photo
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handlePhotoSelect} />
        </div>

        {/* description */}
        <div className="form-group">
          <label className="form-label">Details</label>
          <textarea
            className="form-textarea"
            value={desc}
            onChange={e => setDesc(e.target.value)}
            placeholder="Describe the incident..."
            required
          />
        </div>

        <button type="submit" className="btn-submit" disabled={submitting}>
          {submitting ? 'Submitting...' : 'Submit Report'}
        </button>
      </form>

      {/* location picker modal */}
      {showPicker && (
        <LocationPicker
          onConfirm={(loc) => {
            setGpsCoords({ lat: loc.lat, lng: loc.lng });
            setLocationText(loc.address);
            setGpsStatus('done');
            setShowPicker(false);
          }}
          onClose={() => setShowPicker(false)}
        />
      )}
    </div>
  );
}