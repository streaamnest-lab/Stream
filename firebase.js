import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  reload,
  sendPasswordResetEmail,
  sendEmailVerification,
  setPersistence,
  updateProfile,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
  setDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const authPersistenceReady = setPersistence(auth, browserLocalPersistence);

export {
  addDoc,
  collection,
  createUserWithEmailAndPassword,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  onAuthStateChanged,
  query,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setDoc,
  serverTimestamp,
  where,
  writeBatch,
  signInWithEmailAndPassword,
  signOut,
  updateProfile
};
