import { initializeApp } from 'firebase/app';
import { indexedDBLocalPersistence, inMemoryPersistence, initializeAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
});
// Nunca localStorage. Sem IndexedDB, a sessão dura só enquanto a página estiver aberta.
export const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, inMemoryPersistence] });
auth.languageCode = 'pt-BR';
export const db = getFirestore(app);
