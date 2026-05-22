import React, { useState, useRef } from 'react';
import { Camera, Upload, AlertTriangle, CheckCircle, Loader, RefreshCw, ZoomIn, X } from 'lucide-react';

export default function ViolationDetector() {
  const [photo, setPhoto]             = useState(null);
  const [photoBase64, setPhotoBase64] = useState(null);
  const [mimeType, setMimeType]       = useState('');
  const [result, setResult]           = useState(null);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState('');
  const [zoom, setZoom]               = useState(false);
  const [showWebcam, setShowWebcam]   = useState(false);
  const fileRef   = useRef();
  const videoRef  = useRef();
  const streamRef = useRef();

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setResult(null); setError('');
    setMimeType(file.type);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target.result;
      setPhoto(dataUrl);
      setPhotoBase64(dataUrl.split(',')[1]);
    };
    reader.readAsDataURL(file);
  };

  // webcam functions
  const startWebcam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      setShowWebcam(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 100);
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
    setPhoto(dataUrl);
    setPhotoBase64(dataUrl.split(',')[1]);
    setMimeType('image/jpeg');
    setResult(null); setError('');
    stopWebcam();
  };

  const stopWebcam = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    setShowWebcam(false);
  };

  const analyzeImage = async () => {
    if (!photoBase64) return;
    setLoading(true); setError(''); setResult(null);

    try {
      const byteString = atob(photoBase64);
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }
      const blob = new Blob([ab], { type: mimeType });
      const formData = new FormData();
      formData.append('image', blob, 'photo.jpg');

      const response = await fetch('http://localhost:5000/api/detect', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) throw new Error(`Flask API error ${response.status}`);
      const data = await response.json();

      setResult({
        safe: !data.violation,
        violations: data.violation
          ? data.detections
              .filter(d => d.class === 'no_helmet')
              .map(() => 'No helmet violation detected')
          : [],
        description: data.violation
          ? `${data.total_detected} object(s) detected. ${data.violation_count || 0} helmet violation(s) found.`
          : `${data.total_detected} object(s) detected. No violations found.`,
        severity: data.violation ? 'high' : 'none',
        recommendation: data.violation
          ? 'Stop the vehicle and issue a helmet violation challan.'
          : 'No action required.',
        annotatedImage: data.annotated_image,
      });

    } catch (err) {
      console.error(err);
      setError('Cannot connect to detection server. Make sure Flask is running on port 5000.');
    }
    setLoading(false);
  };

  const reset = () => {
    setPhoto(null); setPhotoBase64(null); setMimeType('');
    setResult(null); setError('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const severityColor = {
    none:   '#10b981',
    low:    '#84cc16',
    medium: '#f59e0b',
    high:   '#ef4444',
  };

  return (
    <div>
      <div style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '700' }}>AI Violation Detector</h2>
        <p style={{ color: '#64748b', fontSize: '13px', margin: '4px 0 0' }}>
          Upload a traffic image — YOLOv8 will detect violations instantly
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>

        {/* LEFT: Upload Panel */}
        <div className="app-card">
          <div className="app-card-title"><Camera size={16} /> Upload Image</div>

          {/* drop zone */}
          <div
            onClick={() => !photo && fileRef.current?.click()}
            style={{
              position: 'relative',
              height: '280px',
              background: photo ? '#000' : '#f8fafc',
              border: `2px dashed ${photo ? 'transparent' : '#cbd5e1'}`,
              borderRadius: '12px',
              overflow: 'hidden',
              cursor: photo ? 'default' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            {photo ? (
              <>
                <img
                  src={photo}
                  alt="uploaded"
                  style={{
                    width: '100%', height: '100%',
                    objectFit: zoom ? 'contain' : 'cover',
                  }}
                />
                <button
                  onClick={(e) => { e.stopPropagation(); setZoom(z => !z); }}
                  style={{
                    position: 'absolute', top: '10px', right: '10px',
                    background: 'rgba(0,0,0,0.55)', border: 'none', color: 'white',
                    borderRadius: '6px', padding: '5px 9px', cursor: 'pointer', fontSize: '11px',
                    display: 'flex', alignItems: 'center', gap: '4px',
                  }}>
                  <ZoomIn size={12} /> {zoom ? 'Fill' : 'Fit'}
                </button>
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: '2rem' }}>
                <Upload size={36} color="#94a3b8" style={{ marginBottom: '12px' }} />
                <p style={{ fontWeight: '600', color: '#475569', margin: '0 0 4px' }}>Click to upload image</p>
                <p style={{ fontSize: '12px', color: '#94a3b8', margin: 0 }}>JPG, PNG, WEBP supported</p>
              </div>
            )}
          </div>

          {/* buttons */}
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <button
              onClick={() => fileRef.current?.click()}
              style={{
                flex: 1, padding: '9px', borderRadius: '8px', border: '1px solid #e2e8f0',
                background: 'white', color: '#475569', fontWeight: '600', fontSize: '13px',
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
              }}>
              <Upload size={14} /> Gallery
            </button>
            <button
              onClick={startWebcam}
              style={{
                flex: 1, padding: '9px', borderRadius: '8px', border: '1px solid #e2e8f0',
                background: 'white', color: '#475569', fontWeight: '600', fontSize: '13px',
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
              }}>
              <Camera size={14} /> Camera
            </button>
            {photo && (
              <button onClick={reset} style={{
                padding: '9px 14px', borderRadius: '8px', border: '1px solid #fee2e2',
                background: 'white', color: '#dc2626', cursor: 'pointer',
              }}>
                <RefreshCw size={14} />
              </button>
            )}
          </div>

          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFile} />

          {/* analyze button */}
          {photo && !result && (
            <button
              onClick={analyzeImage}
              disabled={loading}
              style={{
                width: '100%', marginTop: '12px', padding: '12px',
                background: loading ? '#94a3b8' : 'linear-gradient(135deg, #2563eb, #1d4ed8)',
                color: 'white', border: 'none', borderRadius: '10px',
                fontWeight: '700', fontSize: '14px', cursor: loading ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                boxShadow: loading ? 'none' : '0 4px 12px rgba(37,99,235,0.35)',
              }}>
              {loading
                ? <><Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> Analyzing...</>
                : <><Camera size={16} /> Analyze for Violations</>
              }
            </button>
          )}

          {result && (
            <button onClick={reset} style={{
              width: '100%', marginTop: '12px', padding: '10px',
              background: 'white', color: '#475569', border: '1px solid #e2e8f0',
              borderRadius: '10px', fontWeight: '600', fontSize: '13px', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
            }}>
              <RefreshCw size={14} /> Analyze New Image
            </button>
          )}

         
        </div>

        {/* RIGHT: Result Panel */}
        <div className="app-card">
          <div className="app-card-title"><AlertTriangle size={16} /> Detection Result</div>

          {!photo && !result && (
            <div style={{ textAlign: 'center', padding: '4rem 2rem', color: '#94a3b8' }}>
              <Camera size={48} style={{ marginBottom: '12px', opacity: 0.4 }} />
              <p style={{ fontWeight: '600' }}>No image uploaded yet</p>
              <p style={{ fontSize: '12px' }}>Upload an image on the left to start detection</p>
            </div>
          )}

          {photo && !result && !loading && !error && (
            <div style={{ textAlign: 'center', padding: '4rem 2rem', color: '#94a3b8' }}>
              <CheckCircle size={48} style={{ marginBottom: '12px', opacity: 0.4 }} />
              <p style={{ fontWeight: '600' }}>Image ready</p>
              <p style={{ fontSize: '12px' }}>Click "Analyze for Violations" to run detection</p>
            </div>
          )}

          {loading && (
            <div style={{ textAlign: 'center', padding: '4rem 2rem' }}>
              <div style={{
                width: '56px', height: '56px', border: '4px solid #e2e8f0',
                borderTop: '4px solid #2563eb', borderRadius: '50%',
                animation: 'spin 0.8s linear infinite', margin: '0 auto 16px',
              }} />
              <p style={{ fontWeight: '600', color: '#475569' }}>YOLOv8 is analyzing the image...</p>
              <p style={{ fontSize: '12px', color: '#94a3b8' }}>Checking for helmet violations</p>
            </div>
          )}

          {error && (
            <div style={{ background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: '10px', padding: '1.25rem', color: '#dc2626' }}>
              <AlertTriangle size={20} style={{ marginBottom: '8px' }} />
              <p style={{ fontWeight: '700', margin: '0 0 4px' }}>Detection Error</p>
              <p style={{ fontSize: '13px', margin: 0 }}>{error}</p>
            </div>
          )}

          {result && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

              <div style={{
                padding: '14px 16px', borderRadius: '10px',
                background: result.safe ? '#f0fdf4' : '#fef2f2',
                border: `1px solid ${result.safe ? '#bbf7d0' : '#fecaca'}`,
                display: 'flex', alignItems: 'center', gap: '12px',
              }}>
                {result.safe
                  ? <CheckCircle size={28} color="#10b981" />
                  : <AlertTriangle size={28} color="#ef4444" />
                }
                <div>
                  <div style={{ fontWeight: '800', fontSize: '16px', color: result.safe ? '#166534' : '#991b1b' }}>
                    {result.safe ? '✓ No Violations Detected' : `⚠ ${result.violations?.length || 0} Violation(s) Found`}
                  </div>
                </div>
                {result.severity && result.severity !== 'none' && (
                  <span style={{
                    marginLeft: 'auto', fontSize: '11px', fontWeight: '700',
                    padding: '4px 10px', borderRadius: '6px',
                    background: severityColor[result.severity] + '22',
                    color: severityColor[result.severity],
                  }}>
                    {result.severity.toUpperCase()} SEVERITY
                  </span>
                )}
              </div>

              {result.description && (
                <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '14px', border: '1px solid #e2e8f0' }}>
                  <p style={{ fontSize: '11px', fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', margin: '0 0 6px', letterSpacing: '0.05em' }}>Scene Analysis</p>
                  <p style={{ fontSize: '13px', color: '#334155', margin: 0, lineHeight: '1.6' }}>{result.description}</p>
                </div>
              )}

              {!result.safe && result.violations?.length > 0 && (
                <div>
                  <p style={{ fontSize: '11px', fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', margin: '0 0 8px', letterSpacing: '0.05em' }}>Detected Violations</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {result.violations.map((v, i) => (
                      <div key={i} style={{
                        display: 'flex', alignItems: 'center', gap: '8px',
                        padding: '8px 12px', background: '#fef2f2', borderRadius: '8px',
                        border: '1px solid #fecaca',
                      }}>
                        <span style={{ color: '#ef4444', fontWeight: '700', fontSize: '13px' }}>#{i + 1}</span>
                        <span style={{ fontSize: '13px', color: '#7f1d1d' }}>{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {result.recommendation && (
                <div style={{ background: '#eff6ff', borderRadius: '10px', padding: '14px', border: '1px solid #bfdbfe' }}>
                  <p style={{ fontSize: '11px', fontWeight: '700', color: '#2563eb', textTransform: 'uppercase', margin: '0 0 6px', letterSpacing: '0.05em' }}>Officer Recommendation</p>
                  <p style={{ fontSize: '13px', color: '#1e40af', margin: 0 }}>{result.recommendation}</p>
                </div>
              )}

            </div>
          )}
        </div>
      </div>

      {/* webcam modal */}
      {showWebcam && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)',
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', zIndex: 9999, gap: '16px'
        }}>
          <div style={{ position: 'relative' }}>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              style={{ width: '500px', maxWidth: '90vw', borderRadius: '12px', display: 'block' }}
            />
            <button
              onClick={stopWebcam}
              style={{
                position: 'absolute', top: '10px', right: '10px',
                background: 'rgba(0,0,0,0.6)', border: 'none', color: 'white',
                borderRadius: '50%', width: '32px', height: '32px',
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
              <X size={16} />
            </button>
          </div>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button onClick={captureSnapshot} style={{
              padding: '12px 32px', background: '#2563eb', color: 'white',
              border: 'none', borderRadius: '10px', fontWeight: '700',
              fontSize: '15px', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: '8px'
            }}>
              <Camera size={18} /> Take Photo
            </button>
            <button onClick={stopWebcam} style={{
              padding: '12px 32px', background: '#ef4444', color: 'white',
              border: 'none', borderRadius: '10px', fontWeight: '700',
              fontSize: '15px', cursor: 'pointer'
            }}>
              Cancel
            </button>
          </div>
          <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '12px', margin: 0 }}>
            Position the camera and click Take Photo
          </p>
        </div>
      )}

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}