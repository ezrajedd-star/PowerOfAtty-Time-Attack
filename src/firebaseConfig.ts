// The Firebase *web* config for the Power of Atty project. It is not secret: it
// only identifies the project; firestore.rules decides who can read and write.
// Paste the values from Firebase console → Project settings → General → Your apps → Web app.
export const firebaseConfig = {
  apiKey: 'AIzaSyBVIAoGO6RKJ05Y0FOgd8JyUmGOHirIR9Y',
  authDomain: 'power-of-atty.firebaseapp.com',
  projectId: 'power-of-atty',
  storageBucket: 'power-of-atty.firebasestorage.app',
  messagingSenderId: '114341877538',
  appId: '1:114341877538:web:f4da3b9ec5f05566bc777b',
};

export const isFirebaseConfigured = !Object.values(firebaseConfig).some(v => v.includes('REPLACE_ME'));
