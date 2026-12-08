import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  type Firestore,
  getDoc,
  getDocFromServer,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const ADMIN_BOOTSTRAP_EMAIL = 'vectorgestor@gmail.com';
export const ADMIN_BOOTSTRAP_UIDS = ['mmdcYJHhLcYVzJ1RQOZsvv6fv0N2'] as const;

const app = initializeApp(firebaseConfig);

function createFirestoreClient(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: {
          timeoutSeconds: 15,
        },
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return initializeFirestore(
      app,
      {
        localCache: memoryLocalCache(),
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: {
          timeoutSeconds: 15,
        },
      },
      firebaseConfig.firestoreDatabaseId
    );
  }
}

export const db = createFirestoreClient();

export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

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

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      // Offline mode is handled gracefully via persistent local cache & IndexedDB
      return;
    }
  }
}

void testConnection();

export async function resolveUserRole(user: FirebaseUser): Promise<'admin' | 'customer'> {
  if (ADMIN_BOOTSTRAP_UIDS.includes(user.uid as (typeof ADMIN_BOOTSTRAP_UIDS)[number])) {
    return 'admin';
  }
  const emailLower = (user.email || '').trim().toLowerCase();
  if (user.emailVerified && emailLower === ADMIN_BOOTSTRAP_EMAIL) {
    return 'admin';
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (adminSnap.exists()) {
      return 'admin';
    }
  } catch {
    // Ignore read errors if offline or non-admin
  }
  return 'customer';
}

export async function syncFirebaseUserDoc(user: FirebaseUser): Promise<'admin' | 'customer'> {
  const role = await resolveUserRole(user);
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const fullName = user.displayName?.trim() || (user.email || 'Cliente').split('@')[0];
  const email = (user.email || '').trim().toLowerCase();

  try {
    const existing = await getDoc(userRef);
    if (!existing.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email,
        full_name: fullName,
        role: 'customer',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        email,
        full_name: fullName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
    if (
      msg.includes('offline') ||
      msg.includes('unavailable') ||
      msg.includes('network') ||
      msg.includes('timeout')
    ) {
      return role;
    }
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
  return role;
}

export async function signInWithGooglePopup(): Promise<FirebaseUser> {
  const credential = await signInWithPopup(auth, googleAuthProvider);
  return credential.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}
