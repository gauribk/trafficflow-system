// UI Utility: simple class name joiner
export function cn(...inputs) {
  return inputs.filter(Boolean).join(' ');
}

// Firestore Operation Types
export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};
// Add this to your utils.js file

// haversine formula - calculates distance between two GPS coords in meters
export function getDistanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000; // earth radius in meters
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// checks if 3+ users reported same type within 500m in last 30 mins
// returns true if duplicate cluster found → should auto-verify
export function checkDuplicateCluster(newIncident, allIncidents) {
  if (!newIncident.lat || !newIncident.lng) return false;

  const thirtyMinsAgo = Date.now() - 30 * 60 * 1000;

  const nearby = allIncidents.filter(inc => {
    if (!inc.lat || !inc.lng) return false;
    if (inc.type !== newIncident.type) return false;
    if (inc.reporterUid === newIncident.reporterUid) return false; // dont count same user
    if (inc.id === newIncident.id) return false;

    // check within last 30 mins
    const incTime = inc.timestamp?.toDate?.()?.getTime?.() || 0;
    if (incTime < thirtyMinsAgo) return false;

    // check within 500 meters
    const dist = getDistanceMeters(
      newIncident.lat, newIncident.lng,
      inc.lat, inc.lng
    );
    return dist <= 500;
  });

  // 2 nearby + the new one = 3 total reports → auto verify
  return nearby.length >= 2;
}
// Global error handler for database operations
export function handleFirestoreError(error, operationType, path, auth) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
    },
    operationType,
    path
  };
  console.error('Database Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
