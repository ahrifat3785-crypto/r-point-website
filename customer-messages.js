const admin = require('firebase-admin');

function getDb() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON সেট করা নেই।');
    let serviceAccount;
    try { serviceAccount = JSON.parse(raw); }
    catch (_) { throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON সঠিক JSON নয়।'); }
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
  }
  return admin.firestore();
}

exports.handler = async (event) => {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, max-age=0',
    'Access-Control-Allow-Origin': 'https://shiny-baklava-f82977.netlify.app',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin'
  };
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ error: 'শুধু POST অনুরোধ গ্রহণযোগ্য।' }) };

  try {
    const body = JSON.parse(event.body || '{}');
    const phone = String(body.phone || '').replace(/\D/g, '');
    if (!/^01[3-9][0-9]{8}$/.test(phone)) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।' }) };
    }

    const db = getDb();
    const snap = await db.collection('messages').where('phoneNormalized', '==', phone).limit(30).get();
    const messages = snap.docs.map(doc => {
      const d = doc.data();
      const createdAt = d.createdAt && typeof d.createdAt.toDate === 'function' ? d.createdAt.toDate().toISOString() : null;
      return {
        id: doc.id,
        type: String(d.type || 'message'),
        message: String(d.message || '').slice(0, 3000),
        status: String(d.status || 'new'),
        createdAt,
        replies: Array.isArray(d.replies) ? d.replies.slice(0, 20).map(reply => ({
          text: String(reply && reply.text || '').slice(0, 3000),
          createdAt: reply && reply.createdAt && typeof reply.createdAt.toDate === 'function' ? reply.createdAt.toDate().toISOString() : null
        })) : []
      };
    }).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    return { statusCode: 200, headers, body: JSON.stringify({ messages }) };
  } catch (error) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'মেসেজ খুঁজতে সার্ভারে সমস্যা হয়েছে।' }) };
  }
};
