// The Firebase *web* config for the Power of Atty project. It is not secret: it
// only identifies the project; firestore.rules decides who can read and write.
// Paste the values from Firebase console → Project settings → General → Your apps → Web app.
export const firebaseConfig = {
  apiKey: 'REPLACE_ME',
  authDomain: 'REPLACE_ME.firebaseapp.com',
  projectId: 'REPLACE_ME',
  storageBucket: 'REPLACE_ME.firebasestorage.app',
  messagingSenderId: 'REPLACE_ME',
  appId: 'REPLACE_ME',
};

export const isFirebaseConfigured = !Object.values(firebaseConfig).some(v => v.includes('REPLACE_ME'));
