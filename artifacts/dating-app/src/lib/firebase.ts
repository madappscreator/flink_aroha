import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getDatabase } from "firebase/database";
import { ENV } from "./env";

const firebaseConfig = {
  apiKey:      ENV.FIREBASE_API_KEY,
  authDomain:  ENV.FIREBASE_AUTH_DOMAIN,
  projectId:   ENV.FIREBASE_PROJECT_ID,
  appId:       ENV.FIREBASE_APP_ID,
  // RTDB URL — Asia Southeast 1 region (as reported by Firebase SDK warning).
  databaseURL: `https://${ENV.FIREBASE_PROJECT_ID}-default-rtdb.asia-southeast1.firebasedatabase.app`,
};

const app = initializeApp(firebaseConfig);
export const auth           = getAuth(app);
export const db             = getFirestore(app);
export const rtdb           = getDatabase(app);
export const googleProvider = new GoogleAuthProvider();

export const signInWithGoogle = async () => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error("Error signing in with Google", error);
    throw error;
  }
};

export const logOut = async () => {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Error signing out", error);
    throw error;
  }
};
