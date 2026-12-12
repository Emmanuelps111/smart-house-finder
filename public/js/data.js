// Listings are now exclusively sourced from Lovable Cloud (landlord-submitted, admin-approved).
window.SHF_LISTINGS = [];


window.SHF = window.SHF || {};
window.SHF.formatPrice = function (n) {
  try { return 'TSh ' + Number(n).toLocaleString('en-TZ'); }
  catch (e) { return 'TSh ' + n; }
};

window.SHF.timeAgo = function (date) {
  if (!date) return 'recently';
  const then = new Date(date).getTime();
  if (isNaN(then)) return 'recently';
  const seconds = Math.floor((Date.now() - then) / 1000);
  if (seconds < 0) return 'just now';
  const intervals = [
    { label: 'year', seconds: 31536000 },
    { label: 'month', seconds: 2592000 },
    { label: 'week', seconds: 604800 },
    { label: 'day', seconds: 86400 },
    { label: 'hour', seconds: 3600 },
    { label: 'minute', seconds: 60 },
    { label: 'second', seconds: 1 }
  ];
  for (const i of intervals) {
    const count = Math.floor(seconds / i.seconds);
    if (count >= 1) return `${count} ${i.label}${count > 1 ? 's' : ''} ago`;
  }
  return 'just now';
};

// === Proximity & Commute Cost Calculator ===
// Supported universities. `domains` = official student email domains that get instant verification.
window.SHF.UNIVERSITIES = [
  { key: 'udsm',  name: 'University of Dar es Salaam (UDSM)', domains: ['student.udsm.ac.tz', 'udsm.ac.tz', 'duce.ac.tz'] },
  { key: 'ardhi', name: 'Ardhi University', domains: ['aru.ac.tz', 'student.aru.ac.tz'] },
  { key: 'ifm',   name: 'Institute of Finance Management (IFM)', domains: ['ifm.ac.tz', 'student.ifm.ac.tz'] },
  { key: 'muhas', name: 'Muhimbili University (MUHAS)', domains: ['muhas.ac.tz', 'student.muhas.ac.tz'] },
  { key: 'cbe',   name: 'College of Business Education (CBE)', domains: ['cbe.ac.tz', 'student.cbe.ac.tz'] },
];
window.SHF.CAMPUSES = [
  { key: 'all',     name: 'All Campuses',              lat: null,     lng: null },
  { key: 'mlimani', name: 'UDSM Main Campus (Mlimani)', uni: 'udsm',  lat: -6.7749,  lng: 39.2026 },
  { key: 'coict',   name: 'UDSM COICT Kijitonyama',     uni: 'udsm',  lat: -6.7645,  lng: 39.2435 },
  { key: 'duce',    name: "UDSM DUCE Chang'ombe",       uni: 'udsm',  lat: -6.8412,  lng: 39.2743 },
  { key: 'ardhi',   name: 'Ardhi University',           uni: 'ardhi', lat: -6.7671,  lng: 39.2147 },
  { key: 'ifm',     name: 'IFM City Centre',            uni: 'ifm',   lat: -6.8148,  lng: 39.2908 },
  { key: 'muhas',   name: 'MUHAS Upanga',               uni: 'muhas', lat: -6.8062,  lng: 39.2721 },
  { key: 'cbe',     name: 'CBE Dar es Salaam',          uni: 'cbe',   lat: -6.8167,  lng: 39.2797 },
];
// Returns the university for an official email, or null for personal emails.
window.SHF.universityForEmail = function (email) {
  const dom = String(email || '').toLowerCase().split('@')[1] || '';
  return window.SHF.UNIVERSITIES.find(u => u.domains.includes(dom)) || null;
};
try {
  const saved = localStorage.getItem('shf-campus');
  const found = window.SHF.CAMPUSES.find(c => c.key === saved);
  window.SHF.CAMPUS = found || window.SHF.CAMPUSES[0];
} catch (e) { window.SHF.CAMPUS = window.SHF.CAMPUSES[0]; }
window.SHF.setCampus = function (key) {
  const c = window.SHF.CAMPUSES.find(x => x.key === key) || window.SHF.CAMPUSES[0];
  window.SHF.CAMPUS = c;
  try { localStorage.setItem('shf-campus', c.key); } catch(e){}
  window.dispatchEvent(new CustomEvent('shf:campus-changed', { detail: c }));
};
window.SHF.haversineKm = function (lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some(v => v == null || isNaN(v))) return null;
  const toRad = d => d * Math.PI / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat/2)**2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng/2)**2;
  return 2 * R * Math.asin(Math.sqrt(a));
};
window.SHF.commuteCostTZS = function (km) {
  if (km == null) return null;
  const oneWay = Math.max(1000, Math.ceil((km / 2) * 1000));
  return oneWay * 2;
};
window.SHF.walkingTime = function (km) {
  if (km == null) return null;
  const mins = Math.round((km / 5) * 60);
  if (mins < 60) return mins + ' min walk';
  const h = Math.floor(mins / 60), m = mins % 60;
  return h + 'h ' + m + 'm walk';
};
window.SHF.distanceKm = function (lat, lng) {
  const c = window.SHF.CAMPUS;
  if (!c || c.lat == null || c.lng == null) return null;
  return window.SHF.haversineKm(lat, lng, c.lat, c.lng);
};
window.SHF.proximityBadges = function (lat, lng) {
  // Student-only feature: hide commute/walk/distance from renters & landlords
  try {
    const u = JSON.parse(localStorage.getItem('shf-user') || 'null');
    // Guests and students see commute info; renters/landlords don't.
    if (u && u.role !== 'student') return '';
  } catch (e) { return ''; }
  const c = window.SHF.CAMPUS;
  if (!c || c.lat == null || c.lng == null) return '';
  const km = window.SHF.haversineKm(lat, lng, c.lat, c.lng);
  if (km == null) return '';
  const cost = window.SHF.commuteCostTZS(km);
  const walk = window.SHF.walkingTime(km);
  return `<div class="proximity-badges" style="display:flex;flex-wrap:wrap;gap:.35rem;margin:.5rem 0;">
    <span class="badge" style="background:#EFF6FF;color:#1E40AF;border:none;flex:1;text-align:center;"><i class="fas fa-map-pin" style="color:#3B82F6;margin-right:.3rem;"></i>${km.toFixed(1)} km to ${c.name}</span>
    <span class="badge" style="background:#EFF6FF;color:#1E40AF;border:none;flex:1;text-align:center;"><i class="fas fa-taxi" style="color:#3B82F6;margin-right:.3rem;"></i>~TSh ${cost.toLocaleString('en-TZ')}/day</span>
    <span class="badge" style="background:#EFF6FF;color:#1E40AF;border:none;flex:1;text-align:center;"><i class="fas fa-person-walking" style="color:#3B82F6;margin-right:.3rem;"></i>${walk}</span>
  </div>`;
};

window.SHF.starString = function (rating, max) {
  max = max || 5;
  const r = Math.round(rating || 0);
  return '★'.repeat(r) + '☆'.repeat(Math.max(0, max - r));
};

// Public review projection excludes private profile data and masks other users' IDs.
window.SHF.loadPropertyReviews = async function (propertyIds) {
  if (!propertyIds.length) return { data: [], error: null };
  try {
    const sb = await window.SHFCloud.ready;
    const result = await sb.rpc('list_property_reviews_public', { _property_ids: propertyIds });
    return { error: result.error, data: (result.data || []).map(r => ({ ...r, profiles: { full_name: r.reviewer_name, selfie_url: r.reviewer_avatar } })) };
  } catch (error) { return { data: [], error }; }
};
window.SHF.summarizeReviews = function (rows) {
  const valid = rows.filter(r => Number.isFinite(Number(r.rating)) && Number(r.rating) >= 1 && Number(r.rating) <= 5);
  return { avg: valid.length ? valid.reduce((sum, r) => sum + Number(r.rating), 0) / valid.length : 0, count: valid.length };
};
window.SHF.ratingBadge = function (avg, count) {
  if (!count) return '<span class="badge rating-badge rating-badge-empty"><i class="fa-regular fa-star" aria-hidden="true"></i> No ratings yet</span>';
  return `<span class="badge rating-badge"><i class="fa-solid fa-star" aria-hidden="true"></i> ${Number(avg).toFixed(1)} <span class="rating-count">(${Number(count)})</span></span>`;
};
window.SHF.getLandlordRating = async function (landlordId) {
  try {
    if (!landlordId || !window.SHFCloud) return { avg: 0, count: 0 };
    const sb = await window.SHFCloud.ready;
    const { data: props, error } = await sb.from('properties').select('id').eq('landlord_id', landlordId).eq('status', 'approved');
    if (error) return { avg: 0, count: 0 };
    const reviews = await window.SHF.loadPropertyReviews((props || []).map(p => p.id));
    return reviews.error ? { avg: 0, count: 0 } : window.SHF.summarizeReviews(reviews.data);
  } catch (e) { return { avg: 0, count: 0 }; }
};

window.SHF.occupancyBadge = function (occ) {
  const isOcc = occ === 'occupied';
  return `<span class="badge" style="background:${isOcc?'#FEE2E2':'#DCFCE7'};color:${isOcc?'#B91C1C':'#166534'};border:none;">${isOcc?'🔴 Occupied':'🟢 Vacant'}</span>`;
};

// Defaults for any listing missing these fields
window.SHF_LISTINGS.forEach(l => {
  if (!l.amenities) l.amenities = [];
  if (!l.image_urls) l.image_urls = l.img ? [l.img] : [];
  if (!l.occupancy) l.occupancy = 'vacant';
});

function sortListings() {
  window.SHF_LISTINGS.sort((a, b) => {
    const aDsm = /dar es salaam/i.test(a.city || '') ? 0 : 1;
    const bDsm = /dar es salaam/i.test(b.city || '') ? 0 : 1;
    return aDsm - bDsm;
  });
}
sortListings();

// === Load landlord-submitted properties from Lovable Cloud ===
// Instant render from cached listings; fresh data replaces it when it arrives.
try {
  const c = JSON.parse(sessionStorage.getItem('shf-listings-cache') || 'null');
  if (Array.isArray(c) && c.length) window.SHF_LISTINGS = c;
} catch (e) {}
window.SHF.fetchDbListings = async function () {
  if (!window.SHFCloud || !window.SHFCloud.ready) return;
  try {
    const sb = await window.SHFCloud.ready;
    // contact_phone is readable by signed-in users only; omit it for guests.
    let signedIn = false;
    try { const { data: s } = await sb.auth.getSession(); signedIn = !!(s && s.session); } catch (e) {}
    const cols = 'id, landlord_id, title, description, address, price, beds, baths, size_sqm, city, neighbourhood, property_type, furnishing, image_urls, amenities, lat, lng, status, occupancy, deposit_months, available_from, created_at, video_url'
      + (signedIn ? ', contact_phone' : '');
    const { data, error } = await sb
      .from('properties')
      .select(cols)
      .eq('status', 'approved')
      .order('created_at', { ascending: false });
    if (error) { console.warn('[SHF] properties fetch failed:', error.message); return; }

    if (!data || !data.length) return;

    const mapped = data.map(p => {
      const photos = Array.isArray(p.image_urls) ? p.image_urls.filter(Boolean) : [];
      // Resolve bare storage paths (e.g. "uid/file.mp4") to full public URLs
      let videoUrl = p.video_url || '';
      if (videoUrl && !/^https?:\/\//i.test(videoUrl)) {
        try { videoUrl = sb.storage.from('property-videos').getPublicUrl(videoUrl).data.publicUrl || videoUrl; } catch (e) {}
      }
      return ({
      id: 'db-' + p.id,
      dbId: p.id,
      landlord_id: p.landlord_id,
      isDb: true,
      title: p.title || 'Untitled property',
      price: Number(p.price) || 0,
      beds: p.beds || 0,
      baths: p.baths || 0,
      size_sqm: p.size_sqm,
      area: p.size_sqm ? `${p.size_sqm} sqm` : '—',
      city: p.city || '',
      neighborhood: p.neighbourhood || '',
      address: p.address || '',
      tag: p.property_type || 'Property',
      furnishing: p.furnishing || '',
      amenities: Array.isArray(p.amenities) ? p.amenities : [],
      image_urls: photos,
      img: photos[0] || '',
      video_url: videoUrl,
      has_video: !!videoUrl,
      lat: p.lat != null ? Number(p.lat) : null,
      lng: p.lng != null ? Number(p.lng) : null,
      desc: p.description || '',
      occupancy: p.occupancy || 'vacant',
      deposit_months: p.deposit_months,
      contact_phone: p.contact_phone,
      available_from: p.available_from,
      created_at: p.created_at,
    });
    });

    // Replace any prior db-* entries (so updates reflect)
    window.SHF_LISTINGS = window.SHF_LISTINGS.filter(l => !(typeof l.id === 'string' && l.id.startsWith('db-')));
    window.SHF_LISTINGS = window.SHF_LISTINGS.concat(mapped);
    sortListings();
    try { sessionStorage.setItem('shf-listings-cache', JSON.stringify(mapped.map(m => ({ ...m, contact_phone: undefined })))); } catch (e) {}
    window.dispatchEvent(new CustomEvent('shf:listings-updated', { detail: { added: mapped.length } }));
  } catch (e) {
    console.warn('[SHF] fetchDbListings error:', e);
  }
};

window.SHF.fetchDbListings();
if (!window.SHFCloud) {
  const retry = () => window.SHF.fetchDbListings();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', retry, { once: true });
  } else {
    setTimeout(retry, 50);
  }
}

// Realtime: refetch when any property row changes (e.g. landlord flips occupancy)
(async () => {
  try {
    if (!window.SHFCloud || !window.SHFCloud.ready) return;
    const sb = await window.SHFCloud.ready;
    sb.channel('shf-properties-public')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'properties' },
          () => window.SHF.fetchDbListings())
      .subscribe();
  } catch(e) { /* noop */ }
})();


// === Video first-frame poster capture (cached) ===
window.SHF.__posterCache = window.SHF.__posterCache || {};
window.SHF.capturePoster = function (videoUrl) {
  if (!videoUrl) return Promise.reject(new Error('no url'));
  const cache = window.SHF.__posterCache;
  if (cache[videoUrl]) return cache[videoUrl];
  cache[videoUrl] = new Promise(async (resolve, reject) => {
    try {
      // Fetch as a blob so the canvas stays untainted (cross-origin video
      // elements refuse frame reads even with CORS headers present).
      let src = videoUrl;
      const objUrls = [];
      if (!videoUrl.startsWith('blob:') && !videoUrl.startsWith('data:')) {
        const resp = await fetch(videoUrl);
        if (!resp.ok) throw new Error('video fetch ' + resp.status);
        const objUrl = URL.createObjectURL(await resp.blob());
        objUrls.push(objUrl);
        src = objUrl;
      }
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.muted = true;
      v.playsInline = true;
      v.src = src;
      const done = (err, url) => {
        v.remove();
        objUrls.forEach(u => URL.revokeObjectURL(u));
        if (err) { delete cache[videoUrl]; reject(err); } else { resolve(url); }
      };
      let attempts = 0;
      const grab = () => {
        const c = document.createElement('canvas');
        c.width = v.videoWidth || 640;
        c.height = v.videoHeight || 480;
        try {
          const ctx = c.getContext('2d');
          ctx.drawImage(v, 0, 0, c.width, c.height);
          // Detect a fully-black frame (video intro / fade-in) and retry deeper
          if (attempts < 3) {
            const px = ctx.getImageData(0, 0, Math.min(c.width, 64), Math.min(c.height, 64)).data;
            let lum = 0;
            for (let i = 0; i < px.length; i += 4) lum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
            if (lum / (px.length / 4) < 12) {
              attempts++;
              v.currentTime = (v.duration || 4) * (attempts === 1 ? 0.3 : attempts === 2 ? 0.55 : 0.8);
              return;
            }
          }
          done(null, c.toDataURL('image/jpeg', 0.82));
        } catch (e) { done(e); }
      };
      v.addEventListener('loadedmetadata', () => {
        try { v.currentTime = Math.min(1, (v.duration || 2) * 0.25); } catch(e){}
      });
      v.addEventListener('seeked', grab, { once: false });
      v.addEventListener('error', () => done(new Error('video load error')), { once: true });
      setTimeout(() => done(new Error('timeout')), 20000);
    } catch (e) { reject(e); }
  });
  return cache[videoUrl];
};

