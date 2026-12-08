import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';

// Cấu hình lấy từ window.__ENV (Cloud Run sinh khi khởi động) hoặc từ .env.local (khi chạy bằng Vite).
const env = { ...import.meta.env, ...(window.__ENV || {}) };
export const useEmulator = String(env.VITE_USE_EMULATOR) === 'true';

if (!useEmulator && (!env.VITE_FIREBASE_API_KEY || !env.VITE_FIREBASE_AUTH_DOMAIN
  || !env.VITE_FIREBASE_PROJECT_ID || !env.VITE_FIREBASE_APP_ID
  || env.VITE_FIREBASE_PROJECT_ID.startsWith('demo-'))) {
  throw new Error('Missing production Firebase web configuration.');
}

const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY || 'demo-key',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'demo-hatmoc',
  appId: env.VITE_FIREBASE_APP_ID,
});

export const auth = getAuth(app);
export const db = getFirestore(app);

if (useEmulator) {
  const host = env.VITE_EMULATOR_HOST || '127.0.0.1';
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, host, 8080);
}
