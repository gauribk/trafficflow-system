import React, { useState, useEffect } from 'react';
import TrafficMap from './lib/TrafficMap.jsx';
import PublicView from './lib/PublicView.jsx';
import ViolationDetector from './lib/ViolationDetector.jsx';
import OfficerView from './lib/OfficerView.jsx';
import Analytics from './lib/Analytics.jsx';
import LoginScreen from './lib/LoginScreen.jsx';
import OfficerIncidentForm from './lib/OfficerIncidentForm.jsx';
import { auth, db } from './firebaseConfig.js';
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut, createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile } from 'firebase/auth';
import {
  collection, onSnapshot, addDoc, updateDoc, deleteDoc,
  doc, query, orderBy, serverTimestamp, getDoc, setDoc
} from 'firebase/firestore';
import {
  LayoutDashboard, LogOut, PlusCircle, Shield, Activity,
  Camera, Map as MapIcon, TrendingUp, Users, Trash2,
  CheckCircle, XCircle, ClipboardList
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import './app-styles.css';

const incidentConfig = {
  congestion: { color: '#f59e0b', label: 'Traffic Jam' },
  accident:   { color: '#ef4444', label: 'Accident' },
  hazard:     { color: '#8b5cf6', label: 'Road Block' },
};

function Header({ user, onSignOut, role }) {
  return (
    <header className="main-header">
      <div className="header-title">TrafficFlow Administration</div>
      {user && (
        <div className="user-profile">
          <div className="user-info">
            <p className="user-name">{user.displayName || 'Officer'}</p>
            <span className={`role-badge ${role === 'admin' ? 'admin' : 'user'}`}>
              {role?.toUpperCase() || 'USER'}
            </span>
          </div>
          <div className="avatar">
            {user.displayName?.split(' ').map(n => n[0]).join('') || 'U'}
          </div>
          <button onClick={onSignOut} className="signout-btn" title="Sign Out">
            <LogOut size={16} />
          </button>
        </div>
      )}
    </header>
  );
}

// small inline component to show reporter trust score
function ReporterScore({ uid }) {
  const [score, setScore] = React.useState(null);

  React.useEffect(() => {
    getDoc(doc(db, 'users', uid)).then(snap => {
      if (snap.exists()) setScore(snap.data().score ?? 50);
    });
  }, [uid]);

  if (score === null) return null;
  const color = score >= 70 ? '#10b981' : score >= 40 ? '#f59e0b' : '#ef4444';
  const label = score >= 70 ? 'Trusted' : score >= 40 ? 'Moderate' : 'Low Trust';

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
      <span style={{ fontSize: '10px', fontWeight: '700', color, background: color + '18', padding: '1px 6px', borderRadius: '4px' }}>
        {score}/100
      </span>
      <span style={{ fontSize: '10px', color: '#94a3b8' }}>{label}</span>
    </div>
  );
}

function IncidentTable({ incidentList, userRole }) {

  const updateReporterScore = async (reporterUid, delta) => {
    if (!reporterUid) return;
    const userRef = doc(db, 'users', reporterUid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      const current = userSnap.data().score ?? 50;
      const updated = Math.min(100, Math.max(0, current + delta));
      await updateDoc(userRef, { score: updated });
    }
  };

  const handleVerify = async (id) => {
    try {
      const incidentRef = doc(db, 'incidents', id);
      const incSnap = await getDoc(incidentRef);
      if (!incSnap.exists()) { alert("Incident not found"); return; }
      await updateDoc(incidentRef, { status: 'verified' });
      if (incSnap.data().reporterUid) {
        await updateReporterScore(incSnap.data().reporterUid, +5);
      }
    } catch (error) {
      console.error(error);
      alert(error.message);
    }
  };

  const handleReject = async (id) => {
    const incSnap = await getDoc(doc(db, 'incidents', id));
    await updateDoc(doc(db, 'incidents', id), { status: 'rejected' });
    if (incSnap.exists()) {
      await updateReporterScore(incSnap.data().reporterUid, -10);
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Delete this incident?')) {
      await deleteDoc(doc(db, 'incidents', id));
    }
  };

  // mark as resolved - stays in db but removed from map
  const handleResolve = async (id) => {
    if (window.confirm('Mark this incident as resolved? It will be removed from the live map.')) {
      await updateDoc(doc(db, 'incidents', id), { status: 'resolved' });
    }
  };

  return (
    <div className="app-card" style={{ padding: 0 }}>
      <div style={{ padding: '1.25rem', fontWeight: '700', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Activity size={16} color="var(--primary)" /> Recent Incidents
      </div>
      <div className="table-container">
        <table className="app-table">
          <thead>
            <tr>
              <th style={{ paddingLeft: '1.25rem' }}>Time</th>
              <th>Photo</th>
              <th>Type</th>
              <th>Location</th>
              <th>Description</th>
              <th>Reporter</th>
              <th>Status</th>
              {(userRole === 'admin' || userRole === 'officer') && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {incidentList.length > 0 ? (
              incidentList.slice(0, 10).map(item => {
                const cfg = incidentConfig[item.type] || incidentConfig.hazard;
                return (
                  <tr key={item.id}>
                    <td style={{ paddingLeft: '1.25rem' }}>
                      {item.timestamp?.toDate ? format(item.timestamp.toDate(), 'HH:mm') : '...'}
                    </td>
                    <td>
                      {item.photoBase64
                        ? <img src={`data:${item.photoMimeType};base64,${item.photoBase64}`} alt="inc"
                            style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 6 }} />
                        : <span style={{ color: '#cbd5e1', fontSize: '11px' }}>—</span>
                      }
                    </td>
                    <td>
                      <span style={{ fontSize: '10px', fontWeight: '700', padding: '3px 8px', borderRadius: '4px', background: cfg.color + '22', color: cfg.color }}>
                        {cfg.label.toUpperCase()}
                      </span>
                    </td>
                    <td style={{ fontSize: '12px', color: '#64748b', maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.address || '—'}
                    </td>
                    <td style={{ fontSize: '12px' }}>{item.description}</td>
                    <td style={{ fontSize: '12px' }}>
                      <div style={{ fontWeight: '600' }}>{item.reporter || '—'}</div>
                      {item.reporterUid && <ReporterScore uid={item.reporterUid} />}
                    </td>
                    <td>
                      {item.status === 'verified' && <span style={{ fontSize: '10px', background: '#dcfce7', color: '#166534', padding: '2px 8px', borderRadius: '4px', fontWeight: '700' }}>VERIFIED</span>}
                      {item.status === 'rejected' && <span style={{ fontSize: '10px', background: '#fee2e2', color: '#991b1b', padding: '2px 8px', borderRadius: '4px', fontWeight: '700' }}>REJECTED</span>}
                      {item.status === 'resolved' && <span style={{ fontSize: '10px', background: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: '4px', fontWeight: '700' }}>RESOLVED</span>}
                      {(!item.status || item.status === 'pending') && <span style={{ fontSize: '10px', background: '#fef9c3', color: '#854d0e', padding: '2px 8px', borderRadius: '4px', fontWeight: '700' }}>PENDING</span>}
                    </td>
                    {(userRole === 'admin' || userRole === 'officer') && (
                      <td>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          {(!item.status || item.status === 'pending') && (
                            <>
                              <button onClick={() => handleVerify(item.id)} title="Verify (+5 pts)" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#16a34a' }}>
                                <CheckCircle size={15} />
                              </button>
                              <button onClick={() => handleReject(item.id)} title="Reject (-10 pts)" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626' }}>
                                <XCircle size={15} />
                              </button>
                            </>
                          )}
                          {userRole === 'admin' && item.status === 'verified' && (
                            <button onClick={() => handleResolve(item.id)} title="Mark Resolved" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#0369a1' }}>
                              <CheckCircle size={15} />
                            </button>
                          )}
                          {userRole === 'admin' && (
                            <button onClick={() => handleDelete(item.id)} title="Delete" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}>
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan="8" style={{ textAlign: 'center', padding: '2rem', opacity: 0.5 }}>
                  No incidents yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser]               = useState(null);
  const [userRole, setUserRole]       = useState(null);
  const [loading, setLoading]         = useState(true);
  const [incidents, setIncidents]     = useState([]);
  const [desc, setDesc]               = useState('');
  const [incType, setIncType]         = useState('congestion');
  const [incLocation, setIncLocation] = useState('');
  const [currentTab, setCurrentTab]   = useState('dashboard');

  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      if (u) {
        setUser(u);
        const userRef  = doc(db, 'users', u.uid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          setUserRole(userSnap.data().role);
        } else {
          await setDoc(userRef, {
            name: u.displayName, email: u.email,
            role: 'public', score: 50,
          });
          setUserRole('public');
        }
      } else {
        setUser(null); setUserRole(null);
      }
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!user || userRole === 'public') return;
    const q = query(collection(db, 'incidents'), orderBy('timestamp', 'desc'));
    return onSnapshot(q, (snapshot) => {
      setIncidents(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    });
  }, [user, userRole]);

  const handleLogin  = () => signInWithPopup(auth, new GoogleAuthProvider());
  const handleLogout = () => signOut(auth);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!desc.trim()) return;
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        let address = incLocation.trim();
        if (!address) {
          try {
            const res  = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`);
            const data = await res.json();
            const addrParts = data.address;
            address = [
              addrParts.road || addrParts.pedestrian || addrParts.neighbourhood,
              addrParts.suburb || addrParts.village || addrParts.town,
              addrParts.city || addrParts.county,
              addrParts.state
            ].filter(Boolean).join(', ') || data.display_name?.split(',').slice(0, 4).join(', ') || 'Unknown location';
          } catch { address = 'Location unavailable'; }
        }
        await addDoc(collection(db, 'incidents'), {
          type: incType, description: desc, address,
          timestamp: serverTimestamp(),
          reporter: user.displayName, reporterUid: user.uid,
          lat: latitude, lng: longitude,
          status: userRole === 'admin' ? 'verified' : 'pending',
        });
        setDesc(''); setIncLocation('');
      },
      async () => {
        await addDoc(collection(db, 'incidents'), {
          type: incType, description: desc,
          address: incLocation.trim() || 'Location not provided',
          timestamp: serverTimestamp(),
          reporter: user.displayName, reporterUid: user.uid,
          status: userRole === 'admin' ? 'verified' : 'pending',
        });
        setDesc(''); setIncLocation('');
      }
    );
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: '#64748b' }}>Loading...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen onGoogleLogin={handleLogin} />;
  }

  if (userRole === 'public') {
    return <PublicView user={user} />;
  }

  return (
    <div className="layout-wrapper">
      <aside className="sidebar">
        <div className="sidebar-logo">Traffic<span>Flow</span></div>
        <nav className="sidebar-nav">
          <div className="sidebar-section-label">Menu</div>

          <button className={`nav-item ${currentTab === 'dashboard' ? 'active' : ''}`} onClick={() => setCurrentTab('dashboard')}>
            <LayoutDashboard size={18} /> Dashboard
          </button>

          <button className={`nav-item ${currentTab === 'map' ? 'active' : ''}`} onClick={() => setCurrentTab('map')}>
            <MapIcon size={18} /> Traffic Map
          </button>

          <button className={`nav-item ${currentTab === 'violations' ? 'active' : ''}`} onClick={() => setCurrentTab('violations')}>
            <Camera size={18} /> Violations
          </button>



          <button className={`nav-item ${currentTab === 'reports' ? 'active' : ''}`} onClick={() => setCurrentTab('reports')}>
            <TrendingUp size={18} /> Reports
          </button>

          {userRole === 'admin' && (
            <button className={`nav-item ${currentTab === 'users' ? 'active' : ''}`} onClick={() => setCurrentTab('users')}>
              <Users size={18} /> Manage Users
            </button>
          )}
        </nav>
        <div className="sidebar-footer">
          <div style={{ fontWeight: '700' }}></div>
          <div style={{ fontSize: '10px' }}>v1.0</div>
        </div>
      </aside>

      <div className="flex-1" style={{ width: '100%', display: 'flex', flexDirection: 'column' }}>
        <Header user={user} onSignOut={handleLogout} role={userRole} />
        <main className="main-content">
          <div className="content-container">
            <AnimatePresence mode="wait">

              {currentTab === 'dashboard' && (
                <motion.div key="dashboard" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} className="space-y-6">
                  <div className="stats-grid">
                    <div className="stat-item">
                      <p className="stat-label">System Status</p>
                      <p className="stat-value" style={{ color: '#059669', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        Online <span className="online-dot"></span>
                      </p>
                    </div>
                    <div className="stat-item">
                      <p className="stat-label">Total Reports</p>
                      <p className="stat-value">{incidents.length}</p>
                    </div>
                    <div className="stat-item">
                      <p className="stat-label">Pending Verification</p>
                      <p className="stat-value" style={{ color: '#d97706' }}>
                        {incidents.filter(i => !i.status || i.status === 'pending').length}
                      </p>
                    </div>
                    <div className="stat-item">
                      <p className="stat-label">Verified Today</p>
                      <p className="stat-value" style={{ color: '#059669' }}>
                        {incidents.filter(i => i.status === 'verified').length}
                      </p>
                    </div>
                  </div>

                  <div className="dashboard-grid">
                    <div className="flex-1">
                      <IncidentTable incidentList={incidents} userRole={userRole} />
                    </div>
                    {/* officers can add incidents, admins manage only */}
                    {userRole === 'officer' && (
                      <div style={{ width: '350px' }}>
                        <OfficerIncidentForm user={user} />
                      </div>
                    )}
                    {userRole === 'admin' && (
                      <div style={{ width: '350px' }}>
                        <div className="app-card">
                          <div className="app-card-title" style={{ color: '#64748b' }}>Admin Panel</div>
                          <div style={{ fontSize: '13px', color: '#94a3b8', lineHeight: '1.6' }}>
                            <p>As admin you can:</p>
                            <ul style={{ paddingLeft: '16px', margin: '8px 0' }}>
                              <li>Verify or reject incidents from the table</li>
                              <li>Delete incidents using the trash icon</li>
                              <li>Mark resolved incidents from the table</li>
                              <li>Manage user roles in Manage Users tab</li>
                            </ul>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}

              {currentTab === 'map' && (
                <motion.div key="map" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <div style={{ marginBottom: '1rem' }}>
                    <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '700' }}>Live Traffic Map</h2>
                    <p style={{ color: '#64748b', fontSize: '13px', margin: '4px 0 0' }}>Live incident map — click any marker for details</p>
                  </div>
                  <TrafficMap />
                </motion.div>
              )}

              {currentTab === 'violations' && (
                <motion.div key="violations" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <ViolationDetector />
                </motion.div>
              )}

              {currentTab === 'officer' && (userRole === 'officer' || userRole === 'admin') && (
                <motion.div key="officer" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <div style={{ marginBottom: '1.5rem' }}>
                    <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '700' }}>Verify Reports</h2>
                    <p style={{ color: '#64748b', fontSize: '13px', margin: '4px 0 0' }}>Review pending incidents and manage reporter credibility scores</p>
                  </div>
                  <OfficerView />
                </motion.div>
              )}

              {currentTab === 'reports' && (
                <motion.div key="reports" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <Analytics />
                </motion.div>
              )}

              {currentTab === 'users' && userRole === 'admin' && (
                <motion.div key="users" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <UserManagement />
                </motion.div>
              )}

            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
  );
}

function UserManagement() {
  const [users, setUsers] = useState([]);

  useEffect(() => {
    return onSnapshot(collection(db, 'users'), (snap) => {
      setUsers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
  }, []);

  const changeRole = async (uid, newRole) => {
    await updateDoc(doc(db, 'users', uid), { role: newRole });
  };

  return (
    <div className="app-card" style={{ padding: 0 }}>
      <div style={{ padding: '1.5rem', fontWeight: '700', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Users size={16} color="var(--primary)" /> Manage Users
      </div>
      <div className="table-container">
        <table className="app-table">
          <thead>
            <tr>
              <th style={{ paddingLeft: '1.5rem' }}>Name</th>
              <th>Email</th>
              <th>Score</th>
              <th>Current Role</th>
              <th>Change Role</th>
            </tr>
          </thead>
          <tbody>
            {users.map(u => {
              const score = u.score ?? 50;
              const scoreColor = score >= 70 ? '#10b981' : score >= 40 ? '#f59e0b' : '#ef4444';
              return (
                <tr key={u.id}>
                  <td style={{ paddingLeft: '1.5rem', fontWeight: '600' }}>{u.name || '—'}</td>
                  <td style={{ fontSize: '13px', color: '#64748b' }}>{u.email}</td>
                  <td>
                    <span style={{ fontWeight: '700', color: scoreColor, fontSize: '14px' }}>{score}</span>
                    <span style={{ fontSize: '10px', color: '#94a3b8' }}>/100</span>
                  </td>
                  <td>
                    <span style={{
                      fontSize: '11px', fontWeight: '700', padding: '3px 8px', borderRadius: '4px',
                      background: u.role === 'admin' ? '#ede9fe' : u.role === 'officer' ? '#e0f2fe' : '#f1f5f9',
                      color: u.role === 'admin' ? '#6d28d9' : u.role === 'officer' ? '#0369a1' : '#475569',
                    }}>
                      {u.role?.toUpperCase() || 'PUBLIC'}
                    </span>
                  </td>
                  <td>
                    <select
                      value={u.role || 'public'}
                      onChange={e => changeRole(u.id, e.target.value)}
                      style={{ fontSize: '12px', padding: '4px 8px', border: '1px solid #e2e8f0', borderRadius: '6px', cursor: 'pointer' }}
                    >
                      <option value="public">Public</option>
                      <option value="officer">Officer</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}