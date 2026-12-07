const haversineKm = (latitudeA, longitudeA, latitudeB, longitudeB) => {
  const raw = [latitudeA, longitudeA, latitudeB, longitudeB];
  if (raw.some(v => v === null || v === undefined || v === '')) return null;
  const values = raw.map(Number);
  if (values.some((v) => !Number.isFinite(v))) return null;
  const [a, b, c, d] = values;
  if (Math.abs(a)>90 || Math.abs(c)>90 || Math.abs(b)>180 || Math.abs(d)>180) return null;
  const R=6371, rad=x=>x*Math.PI/180, da=rad(c-a), db=rad(d-b);
  const h=Math.sin(da/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(db/2)**2;
  return 2*R*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));
};
module.exports = { haversineKm };
