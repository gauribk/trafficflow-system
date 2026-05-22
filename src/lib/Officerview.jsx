import React, { useState, useEffect } from 'react';
import { db } from '../firebaseConfig.js';
import {
  collection, onSnapshot, query, orderBy,
  updateDoc, doc, getDoc
} from 'firebase/firestore';
import { CheckCircle, XCircle, Zap } from 'lucide-react';
import { format } from 'date-fns';
import { checkDuplicateCluster } from './utils.js';

export default function OfficerView() {
  const [incidents, setIncidents] = useState([]);
  const [processing, setProcessing] = useState(null);

  useEffect(() => {
    const q = query(collection(db, 'incidents'), orderBy('timestamp', 'desc'));
    return onSnapshot(q, snap => {
      setIncidents(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
  }, []);

  const updateScore = async (uid, delta) => {
    if (!uid) return;
    try {
      const ref = doc(db, 'users', uid);
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const current = snap.data().score ?? 50;
      await updateDoc(ref, { score: Math.min(100, Math.max(0, current + delta)) });
    } catch (err) {
      console.error("Score update error:", err);
    }
  };

  // when verifying, also auto-verify nearby duplicate reports
  const autoVerifyNearbyCluster = async (inc) => {
    if (!inc.lat || !inc.lng) return;
    const thirtyMinsAgo = Date.now() - 30 * 60 * 1000;

    const nearby = incidents.filter(other => {
      if (!other.lat || !other.lng) return false;
      if (other.type !== inc.type) return false;
      if (other.id === inc.id) return false;
      if (other.status === 'verified') return false;
      const t = other.timestamp?.toDate?.()?.getTime?.() || 0;
      if (t < thirtyMinsAgo) return false;
      // inline haversine distance check
      const R = 6371000;
      const toRad = d => (d * Math.PI) / 180;
      const dLat = toRad(other.lat - inc.lat);
      const dLng = toRad(other.lng - inc.lng);
      const a = Math.sin(dLat/2)**2 + Math.cos(toRad(inc.lat)) * Math.cos(toRad(other.lat)) * Math.sin(dLng/2)**2;
      const dist = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
      return dist <= 500;
    });

    for (const other of nearby) {
      await updateDoc(doc(db, 'incidents', other.id), { status: 'verified', autoVerified: true });
      await updateScore(other.reporterUid, +5);
    }
  };

  const handleVerify = async (inc) => {
    try {
      setProcessing(inc.id);
      await updateDoc(doc(db, 'incidents', inc.id), { status: 'verified' });
      await updateScore(inc.reporterUid, +5);
      await autoVerifyNearbyCluster(inc);
    } catch (err) {
      alert("Permission denied or error");
      console.error(err);
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (inc) => {
    try {
      setProcessing(inc.id);
      await updateDoc(doc(db, 'incidents', inc.id), { status: 'rejected' });
      await updateScore(inc.reporterUid, -10);
    } catch (err) {
      alert("Permission denied or error");
      console.error(err);
    } finally {
      setProcessing(null);
    }
  };

  const pending = incidents.filter(i => !i.status || i.status === 'pending');

  return (
    <div>
      {pending.length === 0 ? (
        <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b', background: 'white', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
          All caught up — no pending incidents ✅
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {pending.map(inc => {
            const isCluster = checkDuplicateCluster(inc, incidents);
            return (
              <div key={inc.id} style={{
                border: `1px solid ${isCluster ? '#fbbf24' : '#e2e8f0'}`,
                borderRadius: '12px', padding: '16px',
                background: isCluster ? '#fffbeb' : 'white',
              }}>

                {/* cluster badge */}
                {isCluster && (
                  <div style={{
                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                    background: '#f59e0b', color: 'white', fontSize: '11px',
                    fontWeight: '700', padding: '3px 10px', borderRadius: '4px', marginBottom: '10px',
                  }}>
                    <Zap size={11} /> 3+ REPORTS NEARBY — LIKELY GENUINE
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <strong style={{ fontSize: '14px' }}>{inc.type?.toUpperCase()}</strong>
                  <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                    {inc.timestamp?.toDate ? format(inc.timestamp.toDate(), 'dd MMM HH:mm') : '—'}
                  </span>
                </div>

                <p style={{ margin: '0 0 6px', fontSize: '13px' }}>{inc.description}</p>
                <p style={{ margin: '0 0 4px', fontSize: '12px', color: '#64748b' }}>📍 {inc.address}</p>
                <p style={{ margin: '0 0 10px', fontSize: '12px' }}>
                  By: <strong>{inc.reporter}</strong>
                  {inc.reporterUid && (
                    <ScoreDisplay uid={inc.reporterUid} />
                  )}
                </p>

                {/* show attached photo */}
                {inc.photoBase64 && (
                  <img
                    src={`data:${inc.photoMimeType};base64,${inc.photoBase64}`}
                    alt="incident photo"
                    style={{ width: '100%', maxHeight: '200px', objectFit: 'cover', borderRadius: '8px', marginBottom: '12px' }}
                  />
                )}

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button onClick={() => handleVerify(inc)} disabled={processing === inc.id} style={{
                    flex: 1, padding: '9px', background: '#10b981', color: 'white',
                    border: 'none', borderRadius: '8px', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontWeight: '600',
                  }}>
                    <CheckCircle size={14} /> Verify (+5 pts)
                  </button>
                  <button onClick={() => handleReject(inc)} disabled={processing === inc.id} style={{
                    flex: 1, padding: '9px', background: '#ef4444', color: 'white',
                    border: 'none', borderRadius: '8px', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontWeight: '600',
                  }}>
                    <XCircle size={14} /> Reject (−10 pts)
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// small component to show reporter trust score inline
function ScoreDisplay({ uid }) {
  const [score, setScore] = useState(null);

  useEffect(() => {
    getDoc(doc(db, 'users', uid)).then(snap => {
      if (snap.exists()) setScore(snap.data().score ?? 50);
    });
  }, [uid]);

  if (score === null) return null;
  const color = score >= 70 ? '#10b981' : score >= 40 ? '#f59e0b' : '#ef4444';
  const label = score >= 70 ? 'Trusted' : score >= 40 ? 'Moderate' : 'Low Trust';

  return (
    <span style={{
      marginLeft: '8px', fontSize: '11px', fontWeight: '700',
      padding: '1px 8px', borderRadius: '4px',
      background: color + '22', color,
    }}>
      Score: {score} — {label}
    </span>
  );
}