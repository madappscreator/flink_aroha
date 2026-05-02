import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { db } from "./firebase";

const USERS_COLLECTION = "users";

export async function saveUserDob(uid: string, dateOfBirth: string): Promise<void> {
  const ref = doc(db, USERS_COLLECTION, uid);
  try {
    await updateDoc(ref, { dateOfBirth });
  } catch {
    await setDoc(ref, { dateOfBirth }, { merge: true });
  }
}

export async function getUserDob(uid: string): Promise<string | null> {
  try {
    const snap = await getDoc(doc(db, USERS_COLLECTION, uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return typeof data?.dateOfBirth === "string" ? data.dateOfBirth : null;
  } catch {
    return null;
  }
}
