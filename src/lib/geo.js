const EARTH_RADIUS_METERS = 6_371_000;

export function distanceMeters(aLat, aLng, bLat, bLng) {
  const rad = (value) => (value * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const x = Math.sin(dLat / 2) ** 2
    + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(x));
}

export function priorityScore(severity, reportCount, createdAt) {
  const waitingDays = Math.max(0, (Date.now() - new Date(createdAt).getTime()) / 86_400_000);
  const score = 100 * (
    0.4 * Math.min(severity / 5, 1)
    + 0.3 * Math.min(reportCount / 10, 1)
    + 0.3 * Math.min(waitingDays / 14, 1)
  );
  return Math.round(score * 100) / 100;
}

