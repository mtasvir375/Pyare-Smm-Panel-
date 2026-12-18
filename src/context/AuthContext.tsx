import React, { createContext, useContext, useEffect, useState } from 'react';
import { 
  onAuthStateChanged, 
  User as FirebaseUser,
  signOut as firebaseSignOut
} from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { dbClient, UserProfile } from '@/lib/dbClient';
import { toast } from 'sonner';
import axios from 'axios';
import { formatApiUrl } from '@/lib/apiConfig';

export const ADMIN_EMAILS = ['mtasvir375@gmail.com', 'mdsaudalam621@gmail.com'] as const;

export const isAdminEmailAddress = (email?: string | null): boolean => {
  if (!email) return false;
  return (ADMIN_EMAILS as readonly string[]).includes(email.trim().toLowerCase());
};

interface AuthContextType {
  user: FirebaseUser | null;
  userProfile: UserProfile | null;
  loading: boolean;
  isAdmin: boolean;
  isPaymentAdmin: boolean;
  signOut: () => Promise<void>;
  updateUserProfileLocal?: (updatedFields: Partial<UserProfile>) => void;
  refreshUserProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  userProfile: null,
  loading: true,
  isAdmin: false,
  isPaymentAdmin: false,
  signOut: async () => {},
  updateUserProfileLocal: () => {},
  refreshUserProfile: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUserProfile = async () => {
    if (user) {
      try {
        let profile = await dbClient.getUserProfile(user.uid);
        if (!profile && user.email) {
          try {
            const { clientTursoGetDoc } = await import("@/lib/tursoClient");
            const byEmail = await clientTursoGetDoc("users", user.email);
            if (byEmail) {
              profile = { ...byEmail, uid: user.uid };
            }
          } catch (e) {}
        }
        if (profile) {
          const isAdminEmail = isAdminEmailAddress(user.email);
          profile.role = isAdminEmail ? 'admin' : 'student';
          setUserProfile(profile);
          try {
            localStorage.setItem(`user_profile_${user.uid}`, JSON.stringify(profile));
          } catch (e) {}
        }
      } catch (error) {
        console.error("Error refreshing user profile:", error);
      }
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const ref = params.get("ref");
      if (ref) {
        localStorage.setItem("referred_by", ref);
      }
    }
  }, []);

  useEffect(() => {
    // Add request interceptor to automatically inject the user's ID token in the Authorization header
    const interceptor = axios.interceptors.request.use(async (config) => {
      const currentUser = auth.currentUser;
      if (currentUser) {
        try {
          const token = await currentUser.getIdToken();
          config.headers['Authorization'] = `Bearer ${token}`;
        } catch (e) {
          console.warn("[AXIOS-INTERCEPTOR] Failed to retrieve or refresh ID token:", e);
        }
      }
      return config;
    }, (error) => {
      return Promise.reject(error);
    });

    let unsubSnapshot: (() => void) | null = null;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      
      // Cleanup previous user snapshot listener if any
      if (unsubSnapshot) {
        unsubSnapshot();
        unsubSnapshot = null;
      }
      
      if (firebaseUser) {
        // First check if we have a locally cached profile to instantly show balance without waiting
        let localCached: any = null;
        try {
          const saved = localStorage.getItem(`user_profile_${firebaseUser.uid}`);
          if (saved) {
            localCached = JSON.parse(saved);
            setUserProfile(localCached);
          }
        } catch (e) {}

        try {
          const isAdminEmail = isAdminEmailAddress(firebaseUser.email);
          const refParam = typeof window !== 'undefined' ? localStorage.getItem("referred_by") : null;
          let seoSource: any = null;
          try {
            const seoSlug = typeof window !== 'undefined' ? localStorage.getItem("pyare_seo_source_slug") : null;
            if (seoSlug) {
              seoSource = {
                slug: seoSlug,
                title: localStorage.getItem("pyare_seo_source_title") || seoSlug,
                category: localStorage.getItem("pyare_seo_source_category") || "",
                referrer: localStorage.getItem("pyare_seo_referrer") || "direct",
                landedAt: localStorage.getItem("pyare_seo_landed_at") || ""
              };
            }
          } catch {}
          let profile: any = null;

          // Authoritative server-side init (creates user if new + safely credits configured welcome bonus in DB)
          try {
            const initRes = await axios.post(formatApiUrl('/api/auth/init-user'), {
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              displayName: firebaseUser.displayName || 'User',
              photoURL: firebaseUser.photoURL || '',
              referredBy: (refParam && refParam !== firebaseUser.uid) ? refParam : null,
              seoSource
            }, { timeout: 10000 });

            if (initRes.data?.success && initRes.data.user) {
              profile = initRes.data.user;
              if (profile.referredBy) {
                axios.post(formatApiUrl('/api/referral/register'), {
                  userId: firebaseUser.uid,
                  userEmail: firebaseUser.email || '',
                  referrerId: profile.referredBy
                }).catch(() => {});
              }
              if (initRes.data.bonusJustCredited) {
                const creditedAmt = Number(initRes.data.welcomeBonusAmount ?? profile.balance ?? 1);
                toast.success(`🎉 स्वागत है! पहले लॉगिन पर ₹${creditedAmt} का वेलकम बोनस मिला है।`);
              }
            }
          } catch (initErr) {
            console.warn("[AUTH-INIT-FALLBACK]", initErr);
          }

          if (!profile) {
            // Fallback: Fetch authoritative user profile from backend/database
            profile = await dbClient.getUserProfile(firebaseUser.uid);
          }

          // Fallback: If not found by uid, check if user exists by email in Turso database!
          if (!profile && firebaseUser.email) {
            try {
              const { clientTursoGetDoc } = await import("@/lib/tursoClient");
              const byEmail = await clientTursoGetDoc("users", firebaseUser.email);
              if (byEmail) {
                profile = { ...byEmail, uid: firebaseUser.uid, email: firebaseUser.email };
                dbClient.createUserProfile(firebaseUser.uid, profile).catch(() => {});
              }
            } catch (emErr) {}
          }

          if (!profile) {
            const newProfile: any = {
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              displayName: firebaseUser.displayName || 'User',
              photoURL: firebaseUser.photoURL || '',
              role: isAdminEmail ? 'admin' : 'student',
              balance: 0,
              referredBy: (refParam && refParam !== firebaseUser.uid) ? refParam : null,
              referralBalance: 0,
              totalReferrals: 0,
              referralEarningsTotal: 0,
              createdAt: new Date()
            };
            await dbClient.createUserProfile(firebaseUser.uid, newProfile).catch(() => {});
            profile = newProfile;
          }

          if (profile) {
            if (isAdminEmail) {
              profile.role = 'admin';
            } else {
              profile.role = 'student';
            }
            
            // Clean up any stale legacy test balance from previous development (except real admin balance)
            if (profile.balance === 17702.85 || profile.balance === 16751.25) {
              profile.balance = 2.90;
            }

            // Ensure email is always linked in profile if available from Firebase Auth
            if (!profile.email && firebaseUser.email) {
              profile.email = firebaseUser.email;
              profile.userEmail = firebaseUser.email;
              if (!profile.displayName || profile.displayName === "User") {
                profile.displayName = firebaseUser.displayName || firebaseUser.email.split("@")[0];
              }
            }

            setUserProfile(profile);
            try {
              localStorage.setItem(`user_profile_${firebaseUser.uid}`, JSON.stringify(profile));
            } catch (e) {}
          }
        } catch (error) {
          console.error("Error fetching user profile:", error);
          // Keep existing profile or cached profile if available, do not clobber with blank 0 balance
          setUserProfile(prev => prev || localCached || {
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            displayName: firebaseUser.displayName || 'User',
            photoURL: firebaseUser.photoURL || '',
            role: 'student',
            balance: 0,
            createdAt: new Date()
          });
        }
      } else {
        setUserProfile(null);
      }
      
      setLoading(false);
    });

    return () => {
      if (unsubSnapshot) {
        unsubSnapshot();
        unsubSnapshot = null;
      }
      unsubscribe();
      axios.interceptors.request.eject(interceptor);
    };
  }, []);

  // Refresh user wallet balance cleanly when returning to tab (without wiping cached services/settings)
  useEffect(() => {
    let isSyncing = false;
    let lastSyncAt = 0;
    const handleTabReturn = async () => {
      const now = Date.now();
      if (document.visibilityState === "visible" && !isSyncing && now - lastSyncAt > 5000) {
        isSyncing = true;
        lastSyncAt = now;

        // Notify pages gently (pages respect their 5-10 min TTL cache)
        window.dispatchEvent(new CustomEvent("tabRefreshed"));

        if (auth.currentUser) {
          try {
            const profile = await dbClient.getUserProfile(auth.currentUser.uid);
            if (profile) {
              profile.role = isAdminEmailAddress(auth.currentUser.email) ? 'admin' : 'student';
              setUserProfile(profile);
              localStorage.setItem(`user_profile_${auth.currentUser.uid}`, JSON.stringify(profile));
            }
          } catch (e) {}
        }
        setTimeout(() => { isSyncing = false; }, 1000);
      }
    };

    window.addEventListener("focus", handleTabReturn);
    document.addEventListener("visibilitychange", handleTabReturn);

    return () => {
      window.removeEventListener("focus", handleTabReturn);
      document.removeEventListener("visibilitychange", handleTabReturn);
    };
  }, []);

  const signOut = async () => {
    try {
      console.log("[AUTH_CONTEXT] Clearing local state and signing out...");
      if (user) {
        try { localStorage.removeItem(`user_profile_${user.uid}`); } catch (e) {}
      }
      setUserProfile(null);
      setUser(null);
      await firebaseSignOut(auth);
      console.log("[AUTH_CONTEXT] Sign out successful.");
    } catch (error) {
      console.error("Error signing out:", error);
      throw error;
    }
  };

  const updateUserProfileLocal = (updatedFields: Partial<UserProfile>) => {
    setUserProfile((prev) => {
      if (!prev) return null;
      const updated = {
        ...prev,
        ...updatedFields,
      };
      if (user) {
        try {
          localStorage.setItem(`user_profile_${user.uid}`, JSON.stringify(updated));
        } catch (e) {}
      }
      return updated;
    });
  };

  const hasAdminAccess = isAdminEmailAddress(user?.email);

  const value = {
    user,
    userProfile,
    loading,
    isAdmin: hasAdminAccess,
    isPaymentAdmin: hasAdminAccess,
    signOut,
    updateUserProfileLocal,
    refreshUserProfile
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
