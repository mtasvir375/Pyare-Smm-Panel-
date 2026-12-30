import axios from "axios";
import { DEFAULT_SERVICES, DEFAULT_SETTINGS } from "@/data/defaultServices";
import { formatApiUrl } from "./apiConfig";

let cachedCourses: any = null;
let lastCoursesFetch = 0;
const COURSES_CACHE_DURATION = 8 * 60 * 1000; // 8 minutes cache for services
const SETTINGS_CACHE_DURATION = 3 * 60 * 1000; // 3 minutes cache for global settings
const PROVIDERS_CACHE_DURATION = 10 * 60 * 1000; // 10 minutes cache for providers

let pendingCoursesPromise: Promise<any[]> | null = null;
let pendingSettingsPromise: Promise<any> | null = null;
let pendingProvidersPromise: Promise<any[]> | null = null;

// Clear cache (useful for admin when they update something)
export const clearCache = () => {
    cachedCourses = null;
    lastCoursesFetch = 0;
    cachedSettings = null;
    lastSettingsFetch = 0;
    cachedProviders = null;
    lastProvidersFetch = 0;
    
    // Clear browser persistent cache
    try {
      localStorage.removeItem("cached_courses");
      localStorage.removeItem("cached_courses_time");
      localStorage.removeItem("cached_settings");
      localStorage.removeItem("cached_settings_time");
      localStorage.removeItem("cached_providers");
      localStorage.removeItem("cached_providers_time");
    } catch(e) {}

    // Concurrently clear server-side cache
    axios.post(formatApiUrl("/api/clear-cache")).catch(() => {});
};

export const getServiceTimestamp = (item: any): number => {
  if (!item) return 0;
  const val = item.updatedAt || item.updated_at || item.createdAt || item.created_at;
  if (!val) return 0;
  if (typeof val.toDate === "function") return val.toDate().getTime();
  if (typeof val.seconds === "number") return val.seconds * 1000;
  if (val._seconds !== undefined) return val._seconds * 1000;
  const t = new Date(val).getTime();
  return isNaN(t) ? 0 : t;
};

export const sortServicesList = (list: any[]): any[] => {
  const categoryOrder = ["Instagram", "YouTube", "Facebook", "TikTok", "Telegram", "Twitter", "X", "Other"];
  return [...list].sort((a: any, b: any) => {
    const catA = a.category || "Other";
    const catB = b.category || "Other";

    if (catA.toLowerCase() === "instagram" && catB.toLowerCase() !== "instagram") return -1;
    if (catB.toLowerCase() === "instagram" && catA.toLowerCase() !== "instagram") return 1;

    const orderA = categoryOrder.findIndex(c => c.toLowerCase() === catA.toLowerCase());
    const orderB = categoryOrder.findIndex(c => c.toLowerCase() === catB.toLowerCase());
    const rankA = orderA === -1 ? 999 : orderA;
    const rankB = orderB === -1 ? 999 : orderB;
    if (rankA !== rankB) return rankA - rankB;

    // Within each category: Latest updated / added service on TOP
    const timeA = getServiceTimestamp(a);
    const timeB = getServiceTimestamp(b);
    return timeB - timeA;
  });
};

export const getCachedCourses = async (forceRefresh = false) => {
  const now = Date.now();
  const LOCAL_TTL = COURSES_CACHE_DURATION;
  
  if (forceRefresh) {
    cachedCourses = null;
    lastCoursesFetch = 0;
    try {
      localStorage.removeItem("cached_courses");
      localStorage.removeItem("cached_courses_time");
    } catch(e) {}
  } else {
    // 1. Check in-memory first (fastest)
    if (cachedCourses && (now - lastCoursesFetch < COURSES_CACHE_DURATION)) {
      return cachedCourses;
    }

    // 2. Check localStorage TTL (8 minutes)
    try {
      const lsData = localStorage.getItem("cached_courses");
      const lsTime = localStorage.getItem("cached_courses_time");
      if (lsData && lsTime) {
        const timePassed = now - parseInt(lsTime);
        if (timePassed < LOCAL_TTL) {
          const parsed = JSON.parse(lsData);
          if (Array.isArray(parsed) && parsed.length > 0) {
            cachedCourses = sortServicesList(parsed);
            lastCoursesFetch = parseInt(lsTime) || now;
            return cachedCourses;
          }
        }
      }
    } catch (e) {}
  }

  if (!forceRefresh && pendingCoursesPromise) {
    return pendingCoursesPromise;
  }

  // Helper mapper
  const mapServiceList = (list: any[]) => {
    return list.map((data: any) => ({
      id: data.id,
      ...data,
      price: data.pricePerThousand !== undefined ? Number(data.pricePerThousand) : (data.price !== undefined ? Number(data.price) : 0),
      pricePerThousand: data.pricePerThousand !== undefined ? Number(data.pricePerThousand) : (data.price !== undefined ? Number(data.price) : 0),
      minLimit: data.minLimit !== undefined ? Number(data.minLimit) : (data.min_limit !== undefined ? Number(data.min_limit) : 1000),
      min_limit: data.minLimit !== undefined ? Number(data.minLimit) : (data.min_limit !== undefined ? Number(data.min_limit) : 1000),
      providerServiceId: data.providerServiceId !== undefined ? String(data.providerServiceId) : (data.provider_service_id !== undefined ? String(data.provider_service_id) : "0"),
      provider_service_id: data.providerServiceId !== undefined ? String(data.providerServiceId) : (data.provider_service_id !== undefined ? String(data.provider_service_id) : "0"),
      isPackage: data.isPackage !== undefined ? !!data.isPackage : !!data.is_package,
      is_package: data.isPackage !== undefined ? !!data.isPackage : !!data.is_package,
      packagePrice: data.packagePrice !== undefined ? Number(data.packagePrice) : (data.package_price !== undefined ? Number(data.package_price) : 0),
      package_price: data.packagePrice !== undefined ? Number(data.packagePrice) : (data.package_price !== undefined ? Number(data.packagePrice) : 0),
      packageQuantity: data.packageQuantity !== undefined ? Number(data.packageQuantity) : (data.package_quantity !== undefined ? Number(data.packageQuantity) : 1000),
      package_quantity: data.packageQuantity !== undefined ? Number(data.packageQuantity) : (data.package_quantity !== undefined ? Number(data.packageQuantity) : 1000),
      iconUrl: data.iconUrl || data.icon_url || null,
      icon_url: data.iconUrl || data.icon_url || null,
    }));
  };

  const runFetch = async () => {
    try {
      // 1. Primary path: Fetch from API Gateway
      try {
        const res = await axios.get(formatApiUrl(`/api/courses${forceRefresh ? `?force=true&t=${now}` : ""}`), { timeout: 5000 });
        if (Array.isArray(res.data) && res.data.length > 0) {
          cachedCourses = sortServicesList(mapServiceList(res.data));
          lastCoursesFetch = Date.now();
          try {
            localStorage.setItem("cached_courses_time", lastCoursesFetch.toString());
            localStorage.setItem("cached_courses", JSON.stringify(cachedCourses));
          } catch(e) {}
          return cachedCourses;
        }
      } catch (apiErr) {
        console.warn("[CACHE] API /api/courses call failed:", apiErr);
      }

      // 2. Direct Turso Database fallback
      try {
        const { clientTursoGetDocs } = await import("./tursoClient");
        const tursoList = await clientTursoGetDocs("courses", 200, { fresh: forceRefresh });
        if (Array.isArray(tursoList) && tursoList.length > 0) {
          cachedCourses = sortServicesList(mapServiceList(tursoList));
          lastCoursesFetch = Date.now();
          try {
            localStorage.setItem("cached_courses_time", lastCoursesFetch.toString());
            localStorage.setItem("cached_courses", JSON.stringify(cachedCourses));
          } catch(e) {}
          return cachedCourses;
        }
      } catch (tursoErr) {
        console.warn("[CACHE] Direct Turso courses query error:", tursoErr);
      }

      // 3. Fallback to existing localStorage safety net
      try {
        const lsData = localStorage.getItem("cached_courses");
        if (lsData) {
          const parsed = JSON.parse(lsData);
          if (Array.isArray(parsed) && parsed.length > 0) {
            cachedCourses = sortServicesList(parsed);
            return cachedCourses;
          }
        }
      } catch(e) {}

      return cachedCourses && Array.isArray(cachedCourses) ? sortServicesList(mapServiceList(cachedCourses)) : [];
    } finally {
      pendingCoursesPromise = null;
    }
  };

  pendingCoursesPromise = runFetch();
  return pendingCoursesPromise;
};

let cachedSettings: any = null;
let lastSettingsFetch = 0;

export const getCachedSettings = async (forceRefresh = false) => {
  const now = Date.now();
  
  if (forceRefresh) {
    cachedSettings = null;
    lastSettingsFetch = 0;
    try {
      localStorage.removeItem("cached_settings");
      localStorage.removeItem("cached_settings_time");
    } catch(e) {}
  } else {
    if (cachedSettings && (now - lastSettingsFetch < SETTINGS_CACHE_DURATION)) {
      return cachedSettings;
    }
    try {
      const lsData = localStorage.getItem("cached_settings");
      const lsTime = localStorage.getItem("cached_settings_time");
      if (lsData && lsTime && (now - parseInt(lsTime) < SETTINGS_CACHE_DURATION)) {
        const parsed = JSON.parse(lsData);
        if (parsed && typeof parsed === "object") {
          cachedSettings = parsed;
          lastSettingsFetch = parseInt(lsTime) || now;
          return cachedSettings;
        }
      }
    } catch(e) {}
  }

  if (!forceRefresh && pendingSettingsPromise) {
    return pendingSettingsPromise;
  }

  const runSettingsFetch = async () => {
    try {
      // 1. Primary path: Fetch from API proxy
      try {
        const url = formatApiUrl(forceRefresh ? `/api/settings?fresh=1&t=${now}` : `/api/settings`);
        const res = await axios.get(url, { timeout: 5000 });
        if (res.data && typeof res.data === "object" && Object.keys(res.data).length > 0) {
          const settingsData = {
            ...DEFAULT_SETTINGS,
            ...res.data,
            upiId: (res.data.upiId && String(res.data.upiId).trim()) ? String(res.data.upiId).trim() : DEFAULT_SETTINGS.upiId,
            paymentQrUrl: res.data.paymentQrUrl || "",
            merchantName: res.data.merchantName !== undefined ? res.data.merchantName : DEFAULT_SETTINGS.merchantName,
            razorpayEnabled: !!res.data.razorpayEnabled,
            razorpayKeyId: res.data.razorpayKeyId || "",
            razorpayKeySecret: res.data.razorpayKeySecret || "",
            phonepeEnabled: !!res.data.phonepeEnabled,
            phonepeMerchantId: res.data.phonepeMerchantId || "",
            phonepeSaltKey: res.data.phonepeSaltKey || "",
            phonepeSaltIndex: res.data.phonepeSaltIndex || "1",
            phonepeEnv: res.data.phonepeEnv || "sandbox",
            paytmEnabled: !!res.data.paytmEnabled,
            paytmMid: res.data.paytmMid || "",
            paytmMerchantKey: res.data.paytmMerchantKey || "",
            paytmEnv: res.data.paytmEnv || "sandbox",
            whatsappLink: res.data.whatsappLink || DEFAULT_SETTINGS.whatsappLink,
            whatsappChatNumber: res.data.whatsappChatNumber || DEFAULT_SETTINGS.whatsappChatNumber,
            backendApiUrl: res.data.backendApiUrl || "",
            qrAutoEnabled: !!res.data.qrAutoEnabled,
            instantQrEnabled: res.data.instantQrEnabled !== undefined ? !!res.data.instantQrEnabled : true,
            manualQrEnabled: res.data.manualQrEnabled !== undefined ? !!res.data.manualQrEnabled : true,
            qrGenerateMode: res.data.qrGenerateMode === "button" ? "button" : "auto",
            voiceGuideEnabled: !!res.data.voiceGuideEnabled,
            voiceGuideId: ["voice-1", "voice-2", "voice-3", "voice-4"].includes(res.data.voiceGuideId) ? res.data.voiceGuideId : "voice-1",
            minDepositAmount: Math.max(1, Number(res.data.minDepositAmount) || DEFAULT_SETTINGS.minDepositAmount),
            maxDepositAmount: Math.max(
              Math.max(1, Number(res.data.minDepositAmount) || DEFAULT_SETTINGS.minDepositAmount),
              Number(res.data.maxDepositAmount) || DEFAULT_SETTINGS.maxDepositAmount
            ),
            selectedTheme: (res.data.selectedTheme === "charcoal" || !res.data.selectedTheme) ? "amber" : res.data.selectedTheme,
            selectedFestivalTheme: res.data.selectedFestivalTheme || "none",
            mobileOnlyMode: res.data.mobileOnlyMode !== undefined ? !!res.data.mobileOnlyMode : false,
            customCategories: Array.isArray(res.data.customCategories) ? res.data.customCategories : [],
          };

          cachedSettings = settingsData;
          lastSettingsFetch = Date.now();
          try {
            localStorage.setItem("cached_settings_time", lastSettingsFetch.toString());
            localStorage.setItem("cached_settings", JSON.stringify(cachedSettings));
            if (settingsData.selectedTheme) {
              localStorage.setItem("cached_theme", settingsData.selectedTheme);
              document.documentElement.setAttribute("data-theme", settingsData.selectedTheme);
            }
          } catch(e) {}
          return cachedSettings;
        }
      } catch (apiErr) {
        console.warn("[CACHE] API /api/settings call failed:", apiErr);
      }

      // 2. Direct Turso Database fallback
      try {
        const { clientTursoGetDoc } = await import("./tursoClient");
        const tursoSettings = await clientTursoGetDoc("settings", "payment", { fresh: forceRefresh });
        if (tursoSettings && typeof tursoSettings === "object" && Object.keys(tursoSettings).length > 0) {
          const settingsData = {
            ...DEFAULT_SETTINGS,
            ...tursoSettings,
            upiId: (tursoSettings.upiId && String(tursoSettings.upiId).trim()) ? String(tursoSettings.upiId).trim() : DEFAULT_SETTINGS.upiId,
            merchantName: tursoSettings.merchantName !== undefined ? tursoSettings.merchantName : DEFAULT_SETTINGS.merchantName,
            minDepositAmount: Math.max(1, Number(tursoSettings.minDepositAmount) || DEFAULT_SETTINGS.minDepositAmount),
            maxDepositAmount: Math.max(
              Math.max(1, Number(tursoSettings.minDepositAmount) || DEFAULT_SETTINGS.minDepositAmount),
              Number(tursoSettings.maxDepositAmount) || DEFAULT_SETTINGS.maxDepositAmount
            ),
            selectedTheme: (tursoSettings.selectedTheme === "charcoal" || !tursoSettings.selectedTheme) ? "amber" : tursoSettings.selectedTheme,
            selectedFestivalTheme: tursoSettings.selectedFestivalTheme || "none",
            customCategories: Array.isArray(tursoSettings.customCategories) ? tursoSettings.customCategories : [],
          };
          cachedSettings = settingsData;
          lastSettingsFetch = Date.now();
          try {
            localStorage.setItem("cached_settings_time", lastSettingsFetch.toString());
            localStorage.setItem("cached_settings", JSON.stringify(cachedSettings));
            if (settingsData.selectedTheme) {
              localStorage.setItem("cached_theme", settingsData.selectedTheme);
              document.documentElement.setAttribute("data-theme", settingsData.selectedTheme);
            }
          } catch(e) {}
          return cachedSettings;
        }
      } catch (tursoErr) {}

      // Use localStorage cache if API proxy failed temporarily
      try {
        const lsData = localStorage.getItem("cached_settings");
        if (lsData) {
          const parsed = JSON.parse(lsData);
          if (parsed && typeof parsed === "object") {
            cachedSettings = parsed;
            if (parsed.selectedTheme) {
              localStorage.setItem("cached_theme", parsed.selectedTheme);
              document.documentElement.setAttribute("data-theme", parsed.selectedTheme);
            }
            return cachedSettings;
          }
        }
      } catch(e) {}

      const existingTheme = typeof window !== "undefined" ? localStorage.getItem("cached_theme") : null;
      return {
        ...DEFAULT_SETTINGS,
        selectedTheme: (existingTheme === "charcoal" || !existingTheme) ? "amber" : existingTheme
      };
    } finally {
      pendingSettingsPromise = null;
    }
  };

  pendingSettingsPromise = runSettingsFetch();
  return pendingSettingsPromise;
};

let cachedProviders: any = null;
let lastProvidersFetch = 0;

export const getCachedProviders = async (forceRefresh = false) => {
  const now = Date.now();
  
  if (!forceRefresh && cachedProviders && (now - lastProvidersFetch < PROVIDERS_CACHE_DURATION)) {
    return cachedProviders;
  }

  // Check localStorage with TTL
  let localBackup: any[] = [];
  try {
    const lsData = localStorage.getItem("cached_providers");
    const lsTime = localStorage.getItem("cached_providers_time");
    if (lsData) {
      const parsed = JSON.parse(lsData);
      if (Array.isArray(parsed) && parsed.length > 0) {
        localBackup = parsed;
        if (!forceRefresh && lsTime && (now - parseInt(lsTime) < PROVIDERS_CACHE_DURATION)) {
          cachedProviders = parsed;
          lastProvidersFetch = parseInt(lsTime) || now;
          return cachedProviders;
        }
      }
    }
  } catch(e) {}

  if (!forceRefresh && pendingProvidersPromise) {
    return pendingProvidersPromise;
  }

  const runProvidersFetch = async () => {
    try {
      // 1. Primary path: Fetch from API Gateway
      try {
        const res = await axios.get(formatApiUrl(`/api/providers${forceRefresh ? `?force=true&t=${now}` : ""}`), { timeout: 5000 });
        if (Array.isArray(res.data) && res.data.length > 0) {
          cachedProviders = res.data;
          lastProvidersFetch = Date.now();
          try {
            localStorage.setItem("cached_providers_time", lastProvidersFetch.toString());
            localStorage.setItem("cached_providers", JSON.stringify(cachedProviders));
          } catch(e) {}
          return cachedProviders;
        }
      } catch (apiErr: any) {
        if (apiErr?.response?.status === 401 || apiErr?.response?.status === 403) {
          return localBackup.length > 0 ? localBackup : [];
        }
        console.warn("[CACHE] Failed to load providers from /api/providers:", apiErr);
      }

      // 2. Direct Turso Database fallback
      try {
        const { clientTursoGetDocs } = await import("./tursoClient");
        const tursoProviders = await clientTursoGetDocs("providers", 100, { fresh: forceRefresh });
        if (Array.isArray(tursoProviders) && tursoProviders.length > 0) {
          cachedProviders = tursoProviders;
          lastProvidersFetch = Date.now();
          try {
            localStorage.setItem("cached_providers_time", lastProvidersFetch.toString());
            localStorage.setItem("cached_providers", JSON.stringify(cachedProviders));
          } catch(e) {}
          return cachedProviders;
        }
      } catch (tursoErr) {}

      // 3. Fallback to local backup
      if (localBackup.length > 0) {
        cachedProviders = localBackup;
        return cachedProviders;
      }

      return cachedProviders || [];
    } finally {
      pendingProvidersPromise = null;
    }
  };

  pendingProvidersPromise = runProvidersFetch();
  return pendingProvidersPromise;
};
