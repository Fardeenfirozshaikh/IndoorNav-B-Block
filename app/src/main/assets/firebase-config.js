/**
 * firebase-config.js
 * 
 * Set FIREBASE_ENABLED = true and fill in FIREBASE_CONFIG with your
 * project credentials to enable live position sharing via Firebase
 * Realtime Database.
 * 
 * Leave FIREBASE_ENABLED = false (default) to run the app fully offline.
 */

const FIREBASE_ENABLED = false;

const FIREBASE_CONFIG = {
    apiKey:            "YOUR_API_KEY",
    authDomain:        "YOUR_PROJECT.firebaseapp.com",
    databaseURL:       "https://YOUR_PROJECT-default-rtdb.firebaseio.com",
    projectId:         "YOUR_PROJECT",
    storageBucket:     "YOUR_PROJECT.appspot.com",
    messagingSenderId: "YOUR_SENDER_ID",
    appId:             "YOUR_APP_ID"
};
