import React, { useState, useEffect } from 'react';
import { db } from '../firebaseConfig.js';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { TrendingUp, AlertTriangle, CheckCircle, Clock, Activity } from 'lucide-react';
import { format, subDays, isAfter } from 'date-fns';

const incidentConfig = {
  congestion: { color: '#f59e0b', label: 'Traffic Jam' },
  accident:   { color: '#ef4444', label: 'Accident' },
  hazard:     { color: '#8b5cf6', label: 'Road Block' },
};

export default function Analytics() {
  const [incidents, setIncidents] = useState([]);

  useEffect(() => {
    const q = query(collection(db, 'incidents'), orderBy('timestamp', 'desc'));
    return onSnapshot(q, snap => {
      setIncidents(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
  }, []);

  // stats
  const total     = incidents.length;
  const verified  = incidents.filter(i => i.status === 'verified').length;
  const pending   = incidents.filter(i => !i.status || i.status === 'pending').length;
  const rejected  = incidents.filter(i => i.status === 'rejected').length;

  // last 7 days data
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const date = subDays(new Date(), 6 - i);
    const dateStr = format(date, 'dd MMM');
    const count = incidents.filter(inc => {
      if (!inc.timestamp?.toDate) return false;
      const d = inc.timestamp.toDate();
      return format(d, 'dd MMM') === dateStr;
    }).length;
    return { date: dateStr, count };
  });

  const maxCount = Math.max(...last7Days.map(d => d.count), 1);

  // type breakdown
  const typeBreakdown = Object.entries(incidentConfig).map(([type, cfg]) => ({
    type, ...cfg,
    count: incidents.filter(i => i.type === type).length,
    percent: total > 0 ? Math.round((incidents.filter(i => i.type === type).length / total) * 100) : 0,
  }));

  // top reporters
  const reporterMap = {};
  incidents.forEach(inc => {
    if (inc.reporter) {
      reporterMap[inc.reporter] = (reporterMap[inc.reporter] || 0) + 1;
    }
  });
  const topReporters = Object.entries(reporterMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  // recent activity - last 24hrs
  const last24h = incidents.filter(inc => {
    if (!inc.timestamp?.toDate) return false;
    return isAfter(inc.timestamp.toDate(), subDays(new Date(), 1));
  }).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

      <div>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '700' }}>Traffic Analytics</h2>
        <p style={{ color: '#64748b', fontSize: '13px', margin: '4px 0 0' }}>Overview of all reported incidents</p>
      </div>

      {/* stat cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem' }}>
        {[
          { label: 'Total Reports', value: total, color: '#3b82f6', icon: <Activity size={20} /> },
          { label: 'Verified', value: verified, color: '#10b981', icon: <CheckCircle size={20} /> },
          { label: 'Pending', value: pending, color: '#f59e0b', icon: <Clock size={20} /> },
          { label: 'Last 24 Hours', value: last24h, color: '#8b5cf6', icon: <TrendingUp size={20} /> },
        ].map((stat, i) => (
          <div key={i} className="app-card" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div style={{ background: stat.color + '18', padding: '12px', borderRadius: '10px', color: stat.color }}>
              {stat.icon}
            </div>
            <div>
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b', fontWeight: '600' }}>{stat.label}</p>
              <p style={{ margin: 0, fontSize: '28px', fontWeight: '800', color: stat.color }}>{stat.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>

        {/* bar chart - last 7 days */}
        <div className="app-card">
          <div className="app-card-title"><TrendingUp size={16} /> Incidents — Last 7 Days</div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px', height: '160px', marginTop: '1rem' }}>
            {last7Days.map((day, i) => (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', height: '100%', justifyContent: 'flex-end' }}>
                <span style={{ fontSize: '11px', fontWeight: '700', color: '#3b82f6' }}>
                  {day.count > 0 ? day.count : ''}
                </span>
                <div style={{
                  width: '100%', borderRadius: '6px 6px 0 0',
                  background: day.count > 0 ? '#3b82f6' : '#e2e8f0',
                  height: `${Math.max((day.count / maxCount) * 120, day.count > 0 ? 12 : 4)}px`,
                  transition: 'height 0.3s ease',
                }} />
                <span style={{ fontSize: '10px', color: '#94a3b8', textAlign: 'center' }}>{day.date}</span>
              </div>
            ))}
          </div>
        </div>

        {/* incident type breakdown */}
        <div className="app-card">
          <div className="app-card-title"><AlertTriangle size={16} /> Incident Type Breakdown</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '1rem' }}>
            {typeBreakdown.map(t => (
              <div key={t.type}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '600', color: t.color }}>{t.label}</span>
                  <span style={{ fontSize: '13px', fontWeight: '700', color: '#374151' }}>{t.count} <span style={{ color: '#94a3b8', fontWeight: '400' }}>({t.percent}%)</span></span>
                </div>
                <div style={{ height: '8px', background: '#f1f5f9', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{
                    height: '100%', borderRadius: '4px',
                    background: t.color,
                    width: `${t.percent}%`,
                    transition: 'width 0.5s ease',
                  }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* verification status donut-style */}
        <div className="app-card">
          <div className="app-card-title"><CheckCircle size={16} /> Verification Status</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '1rem' }}>
            {[
              { label: 'Verified', count: verified, color: '#10b981', bg: '#dcfce7' },
              { label: 'Pending', count: pending, color: '#f59e0b', bg: '#fef9c3' },
              { label: 'Rejected', count: rejected, color: '#ef4444', bg: '#fee2e2' },
            ].map(s => (
              <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', background: s.bg, borderRadius: '10px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: s.color + '22', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ fontWeight: '800', fontSize: '16px', color: s.color }}>{s.count}</span>
                </div>
                <div>
                  <div style={{ fontWeight: '700', color: s.color }}>{s.label}</div>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>
                    {total > 0 ? Math.round((s.count / total) * 100) : 0}% of total reports
                  </div>
                </div>
                <div style={{ marginLeft: 'auto' }}>
                  <div style={{ height: '6px', width: '80px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', background: s.color, width: `${total > 0 ? (s.count / total) * 100 : 0}%`, borderRadius: '3px' }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* top reporters */}
        <div className="app-card">
          <div className="app-card-title"><Activity size={16} /> Top Reporters</div>
          {topReporters.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8', fontSize: '13px' }}>No reports yet</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '1rem' }}>
              {topReporters.map(([name, count], i) => (
                <div key={name} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{
                    width: '28px', height: '28px', borderRadius: '50%', flexShrink: 0,
                    background: i === 0 ? '#fef9c3' : i === 1 ? '#f1f5f9' : '#f8fafc',
                    border: `2px solid ${i === 0 ? '#f59e0b' : i === 1 ? '#94a3b8' : '#e2e8f0'}`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '12px', fontWeight: '800',
                    color: i === 0 ? '#d97706' : '#64748b',
                  }}>
                    {i + 1}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '13px', fontWeight: '600', color: '#374151' }}>{name}</div>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>{count} report{count > 1 ? 's' : ''}</div>
                  </div>
                  <div style={{ height: '6px', width: '60px', background: '#f1f5f9', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%', borderRadius: '3px', background: '#3b82f6',
                      width: `${(count / (topReporters[0]?.[1] || 1)) * 100}%`
                    }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}