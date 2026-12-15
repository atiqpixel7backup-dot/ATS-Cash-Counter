import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  sendPasswordResetEmail,
  onAuthStateChanged,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { DrawerCounts, INITIAL_COUNTS, TransactionEntry } from '../types/cash';
import { decryptJson, encryptJson } from './cryptoService';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

let dbInstance: Firestore;
try {
  dbInstance = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    },
    firebaseConfig.firestoreDatabaseId
  );
} catch {
  dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = dbInstance;
export const auth = getAuth(app);

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('https://www.googleapis.com/auth/drive.file');

// In-memory Drive access token ONLY (never stored in localStorage or sessionStorage)
let cachedDriveAccessToken: string | null = null;
let isSigningInWithGoogle = false;

export function getCachedDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function subscribeAuthState(
  onUser: (user: User | null, driveToken: string | null) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedDriveAccessToken = null;
      onUser(null, null);
      return;
    }
    if (!isSigningInWithGoogle) {
      onUser(user, cachedDriveAccessToken);
    } else {
      onUser(user, cachedDriveAccessToken);
    }
  });
}

export async function signInWithGoogleDrive(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  try {
    isSigningInWithGoogle = true;
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedDriveAccessToken = credential?.accessToken ?? null;
    return {
      user: result.user,
      accessToken: cachedDriveAccessToken,
    };
  } finally {
    isSigningInWithGoogle = false;
  }
}

export async function signUpWithEmail(
  username: string,
  email: string,
  password: string
): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanUsername = username.trim().slice(0, 64);
  if (cleanUsername) {
    await updateProfile(cred.user, { displayName: cleanUsername });
  }
  await sendEmailVerification(cred.user);
  return cred.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function sendResetPasswordLink(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) return;
  await sendEmailVerification(auth.currentUser);
}

export async function reloadCurrentUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  return auth.currentUser;
}

export async function logoutAccount(): Promise<void> {
  cachedDriveAccessToken = null;
  await signOut(auth);
}

export async function ensureUserVaultProfile(
  user: User,
  localKeyBase64: string
): Promise<string> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (snap.exists()) {
    const data = snap.data() as { wrappedVaultKey?: string };
    if (data.wrappedVaultKey && data.wrappedVaultKey.length >= 16) {
      return data.wrappedVaultKey;
    }
  }

  if (!user.emailVerified || !user.email) {
    return localKeyBase64;
  }

  const safeUsername = (user.displayName || user.email.split('@')[0] || 'ShopOwner')
    .trim()
    .slice(0, 64);

  try {
    if (snap.exists()) {
      await updateDoc(ref, {
        username: safeUsername,
        wrappedVaultKey: localKeyBase64,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: user.uid,
        username: safeUsername,
        email: user.email,
        wrappedVaultKey: localKeyBase64,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return localKeyBase64;
}

export async function saveEncryptedStateToCloud(
  uid: string,
  keyBase64: string,
  counts: DrawerCounts,
  version: number
): Promise<void> {
  const path = `users/${uid}/vault/state`;
  const ref = doc(db, 'users', uid, 'vault', 'state');
  const encrypted = await encryptJson({ counts, updatedAt: Date.now() }, keyBase64);

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  try {
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        encryptedPayload: encrypted.ciphertext,
        iv: encrypted.iv,
        version,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        encryptedPayload: encrypted.ciphertext,
        iv: encrypted.iv,
        version,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchEncryptedStateFromCloud(
  uid: string,
  keyBase64: string
): Promise<{ counts: DrawerCounts; version: number } | null> {
  const path = `users/${uid}/vault/state`;
  const ref = doc(db, 'users', uid, 'vault', 'state');

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) return null;
  const data = snap.data() as {
    encryptedPayload: string;
    iv: string;
    version: number;
  };
  try {
    const decrypted = await decryptJson<{ counts: DrawerCounts }>(
      data.encryptedPayload,
      data.iv,
      keyBase64
    );
    return {
      counts: { ...INITIAL_COUNTS, ...decrypted.counts },
      version: data.version || 1,
    };
  } catch {
    return null;
  }
}

export async function pushEncryptedTransactionToCloud(
  uid: string,
  keyBase64: string,
  tx: TransactionEntry
): Promise<void> {
  const safeId = tx.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const path = `users/${uid}/transactions/${safeId}`;
  const ref = doc(db, 'users', uid, 'transactions', safeId);

  const encrypted = await encryptJson(
    {
      id: safeId,
      drawerId: tx.drawerId,
      denomination: tx.denomination,
      txType: tx.txType,
      deltaCount: tx.deltaCount,
      amount: tx.amount,
      note: tx.note || '',
      createdAt: tx.createdAt,
    },
    keyBase64
  );

  try {
    await setDoc(ref, {
      ownerId: uid,
      drawerId: tx.drawerId,
      txType: tx.txType,
      encryptedPayload: encrypted.ciphertext,
      iv: encrypted.iv,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchEncryptedTransactionsFromCloud(
  uid: string,
  keyBase64: string
): Promise<TransactionEntry[]> {
  const path = `users/${uid}/transactions`;
  const colRef = collection(db, 'users', uid, 'transactions');
  const q = query(
    colRef,
    where('ownerId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(100)
  );

  let snap;
  try {
    snap = await getDocs(q);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }

  const entries: TransactionEntry[] = [];
  for (const docSnap of snap.docs) {
    const raw = docSnap.data() as {
      encryptedPayload: string;
      iv: string;
    };
    try {
      const dec = await decryptJson<TransactionEntry>(
        raw.encryptedPayload,
        raw.iv,
        keyBase64
      );
      entries.push(dec);
    } catch {
      // Skip undecryptable legacy records safely
    }
  }
  entries.sort((a, b) => b.createdAt - a.createdAt);
  return entries;
}

export async function clearCloudTransactions(
  uid: string,
  txIds: string[]
): Promise<void> {
  if (!txIds.length) return;
  const path = `users/${uid}/transactions`;
  try {
    const batch = writeBatch(db);
    for (const id of txIds.slice(0, 450)) {
      const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      batch.delete(doc(db, 'users', uid, 'transactions', safeId));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteSingleCloudTransaction(
  uid: string,
  txId: string
): Promise<void> {
  const safeId = txId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const path = `users/${uid}/transactions/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
