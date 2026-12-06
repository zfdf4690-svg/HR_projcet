import { getApp, getApps, initializeApp } from "firebase-admin/app";
import { DecodedIdToken, getAuth } from "firebase-admin/auth";
import firebaseConfig from "../../firebase-applet-config.json" with { type: "json" };

function getAdminAuth() {
  if (
    !firebaseConfig?.projectId ||
    firebaseConfig.projectId === "remixed-project-id"
  ) {
    return null;
  }
  const app = getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseConfig.projectId });
  return getAuth(app);
}

export async function verifyFirebaseIdToken(
  token: string
): Promise<DecodedIdToken | null> {
  const adminAuth = getAdminAuth();
  if (!adminAuth) return null;
  // verifyIdToken without revocation check requires zero IAM roles and works on all projects
  return adminAuth.verifyIdToken(token);
}
