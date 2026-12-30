import { useEffect, useState, useMemo } from "react";
import { motion } from "motion/react";
import { Search, Filter, Star, Users, BookOpen, QrCode, Upload, Share2, CheckCircle2, Image as ImageIcon, Wallet, AlertCircle, Copy, Check, Instagram, Youtube, Facebook, Music2, Send, Zap, RefreshCw, ChevronDown, Volume2, VolumeX } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { dbClient } from "@/lib/dbClient";
import { getFestivalConfig } from "@/lib/festivalConfig";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import axios from "axios";
import { formatApiUrl } from "@/lib/apiConfig";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import CategoryIcon from "@/components/CategoryIcon";
import { cn } from "@/lib/utils";
import imageCompression from "browser-image-compression";
import { QRCodeSVG } from "qrcode.react";
import { InstantZeroUtrPayment } from "@/components/payment/InstantZeroUtrPayment";
import { playVoiceGuide, stopVoiceGuide, preloadVoiceGuide, isVoiceGuideRunningFor } from "@/lib/voiceGuide";

const CATEGORIES = ["All", "Instagram", "YouTube", "Facebook", "TikTok", "Telegram", "Other"];

// Priority category order: Instagram is ALWAYS #1 at the top
const PRIORITY_CATEGORIES = ["Instagram", "YouTube", "Facebook", "Telegram", "Twitter", "TikTok", "Other"];

// Helper to extract timestamp (updatedAt takes priority over createdAt so latest edit/add is at top)
const getServiceTimestamp = (item: any): number => {
  if (!item) return 0;
  const val = item.updatedAt || item.updated_at || item.createdAt || item.created_at;
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val.toDate === "function") return val.toDate().getTime();
  if (typeof val.seconds === "number") return val.seconds * 1000;
  if (val._seconds !== undefined) return val._seconds * 1000;
  const parsed = new Date(val).getTime();
  return isNaN(parsed) ? 0 : parsed;
};

const sortCategoriesWithInstagramFirst = (cats: any[]): string[] => {
  return [...cats].map(c => String(c || "")).filter(Boolean).sort((a, b) => {
    const isAInsta = a.toLowerCase().includes("instagram");
    const isBInsta = b.toLowerCase().includes("instagram");
    if (isAInsta && !isBInsta) return -1;
    if (!isAInsta && isBInsta) return 1;

    const idxA = PRIORITY_CATEGORIES.findIndex(p => p.toLowerCase() === a.toLowerCase());
    const idxB = PRIORITY_CATEGORIES.findIndex(p => p.toLowerCase() === b.toLowerCase());
    const orderA = idxA === -1 ? 99 : idxA;
    const orderB = idxB === -1 ? 99 : idxB;
    if (orderA !== orderB) return orderA - orderB;
    return a.localeCompare(b);
  });
};

export default function Courses({ preserveDocumentTitle = false }: { preserveDocumentTitle?: boolean } = {}) {
  const { user, userProfile: profile, updateUserProfileLocal, refreshUserProfile } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // New Order Form State: Default category is always Instagram
  const [selectedCategory, setSelectedCategory] = useState("Instagram");
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [targetLink, setTargetLink] = useState("");
  const [quantity, setQuantity] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  // Add Funds State
  const [isAddFundsOpen, setIsAddFundsOpen] = useState(false);
  const [isSuccessPopupOpen, setIsSuccessPopupOpen] = useState(false);
  const [successDetails, setSuccessDetails] = useState<{ amount: number; balance: number } | null>(null);
  const [depositAmount, setDepositAmount] = useState("");
  const [qrTriggeredAmount, setQrTriggeredAmount] = useState("");
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [utr, setUtr] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [isOrderSuccessOpen, setIsOrderSuccessOpen] = useState(false);
  const [lastOrder, setLastOrder] = useState<any>(null);
  const [paymentSettings, setPaymentSettings] = useState<any>(null);
  const [paymentMethod, setPaymentMethod] = useState<"zero_utr" | "manual" | "auto">("zero_utr");
  const [isRazorpayLoading, setIsRazorpayLoading] = useState(false);
  const [isPhonePeLoading, setIsPhonePeLoading] = useState(false);
  const [isPaytmLoading, setIsPaytmLoading] = useState(false);
  const [qrAutoData, setQrAutoData] = useState<{ payment_url?: string; client_txn_id?: string } | null>(null);
  const [isQrAutoLoading, setIsQrAutoLoading] = useState(false);

  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const [isServiceOpen, setIsServiceOpen] = useState(false);

  useEffect(() => {
    if (!preserveDocumentTitle) {
      document.title = "Pyare SMM Panel - #1 Cheapest SMM Panel for Instagram, YouTube, Facebook & Telegram";
    }
  }, [preserveDocumentTitle]);

  // Category logo lookup from Admin custom categories
  const customCategoryLogoMap = useMemo(() => {
    const map: Record<string, string> = {};
    const list = Array.isArray(paymentSettings?.customCategories) ? paymentSettings.customCategories : [];
    list.forEach((cat: any) => {
      if (cat?.name && cat?.iconUrl) {
        map[String(cat.name).trim().toLowerCase()] = cat.iconUrl;
      }
    });
    return map;
  }, [paymentSettings]);

  const getCategoryLogo = (catName: string) => {
    const key = String(catName || "").trim().toLowerCase();
    if (customCategoryLogoMap[key]) return customCategoryLogoMap[key];
    const matched = courses.find(c => String(c.category || "").trim().toLowerCase() === key && (c.iconUrl || c.icon_url));
    return matched?.iconUrl || matched?.icon_url;
  };

  // Category list sorted with Instagram strictly at top
  const categories = useMemo(() => {
    const unique = Array.from(new Set(courses.map(c => String(c.category || "Other")))) as string[];
    return sortCategoriesWithInstagramFirst(unique);
  }, [courses]);

  // Services inside selected category: sorted with latest edited (updated) or added service on top
  const filteredServices = useMemo(() => {
    return courses
      .filter(c => (c.category || "Other").toLowerCase() === (selectedCategory || "").toLowerCase())
      .sort((a, b) => {
        const timeA = getServiceTimestamp(a);
        const timeB = getServiceTimestamp(b);
        return timeB - timeA; // Descending: latest first!
      });
  }, [courses, selectedCategory]);

  const selectedCourse = courses.find(c => c.id === selectedCourseId);

  const fetchCourses = async (forceRefresh = false) => {
    try {
      setLoading(true);
      if (forceRefresh) {
        localStorage.removeItem("cached_courses");
        localStorage.removeItem("cached_courses_time");
      }
      
      const { getCachedCourses } = await import("@/lib/cache");
      const activeServices = await getCachedCourses(forceRefresh);
      
      setCourses(activeServices);
      setLoading(false);
      
      if (activeServices.length > 0) {
        // Priority to query param, then Instagram, then first category
        const queryCategory = searchParams.get("category")?.toLowerCase();
        
        if (queryCategory) {
          const match = activeServices.find(c => c.category && c.category.toLowerCase() === queryCategory);
          if (match) {
            setSelectedCategory(match.category);
            return;
          }
        }
        
        const unique = Array.from(new Set(activeServices.map(c => String(c.category || "Other")))) as string[];
        const sortedCats = sortCategoriesWithInstagramFirst(unique);

        // Always prioritize Instagram when user visits the site
        const instaCat = sortedCats.find(c => c.toLowerCase().includes("instagram"));
        if (instaCat) {
          setSelectedCategory(instaCat);
        } else if (!selectedCategory || !sortedCats.includes(selectedCategory)) {
          setSelectedCategory(sortedCats[0] || "");
        }
      }
    } catch (error) {
      console.error(error);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCourses(false);

    const handleTabRefresh = () => {
      fetchCourses(false);
    };

    window.addEventListener("tabRefreshed", handleTabRefresh);

    return () => {
      window.removeEventListener("tabRefreshed", handleTabRefresh);
    };
  }, [searchParams]);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const { getCachedSettings } = await import("@/lib/cache");
        const settingsData = await getCachedSettings();
        if (settingsData) {
          setPaymentSettings(settingsData);
          const isInstant = settingsData.instantQrEnabled !== false;
          const isManual = settingsData.manualQrEnabled !== false;
          const hasAuto = !!(settingsData.razorpayEnabled || settingsData.phonepeEnabled || settingsData.paytmEnabled);
          if (isInstant) setPaymentMethod("zero_utr");
          else if (isManual) setPaymentMethod("manual");
          else if (hasAuto) setPaymentMethod("auto");
        }
      } catch (error) {
        console.error(error);
      }
    };
    fetchSettings();

    const handleCustomCatUpdate = (e: any) => {
      const nextCats = e?.detail;
      if (Array.isArray(nextCats)) {
        setPaymentSettings((prev: any) => ({ ...(prev || {}), customCategories: nextCats }));
      } else {
        fetchSettings();
      }
    };
    window.addEventListener("customCategoriesUpdated", handleCustomCatUpdate);

    // Dynamically load Razorpay SDK
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    document.body.appendChild(script);
    return () => {
      window.removeEventListener("customCategoriesUpdated", handleCustomCatUpdate);
      if (document.body.contains(script)) {
        document.body.removeChild(script);
      }
    };
  }, []);

  useEffect(() => {
    if (isSuccessPopupOpen) {
      const timer = setTimeout(() => setIsSuccessPopupOpen(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [isSuccessPopupOpen]);

  useEffect(() => {
    if (isAddFundsOpen) {
      import("@/lib/cache").then(mod => mod.getCachedSettings(false)).then(settings => {
        if (settings) {
          setPaymentSettings(settings);
          const isInstant = settings.instantQrEnabled !== false;
          const isManual = settings.manualQrEnabled !== false;
          const hasAuto = !!(settings.razorpayEnabled || settings.phonepeEnabled || settings.paytmEnabled);
          if (isInstant) setPaymentMethod("zero_utr");
          else if (isManual) setPaymentMethod("manual");
          else if (hasAuto) setPaymentMethod("auto");
        }
      }).catch(console.error);
    }
  }, [isAddFundsOpen]);

  const minDeposit = Math.max(1, Number(paymentSettings?.minDepositAmount) || 1);
  const maxDeposit = Math.max(minDeposit, Number(paymentSettings?.maxDepositAmount) || 500000);
  const numericDepositAmount = Number(depositAmount);
  const isDepositInRange =
    !!depositAmount &&
    Number.isFinite(numericDepositAmount) &&
    numericDepositAmount >= minDeposit &&
    numericDepositAmount <= maxDeposit;

  // Preload active Hindi voice clips as soon as voice guide is enabled so playback starts synchronously on tap
  const isVoiceGuideOn = !!paymentSettings?.voiceGuideEnabled;
  const activeVoiceId = paymentSettings?.voiceGuideId || "voice-1";
  const isQrVoiceScreen =
    isAddFundsOpen &&
    isDepositInRange &&
    (paymentSettings?.qrGenerateMode !== "button" || qrTriggeredAmount === depositAmount.trim());

  useEffect(() => {
    if (isVoiceGuideOn) {
      preloadVoiceGuide(activeVoiceId);
    }
  }, [isVoiceGuideOn, activeVoiceId]);

  useEffect(() => {
    if (!isAddFundsOpen || !isVoiceGuideOn || voiceMuted) {
      stopVoiceGuide();
      return;
    }
    const screen = isQrVoiceScreen ? "qr" : "amount";
    if (!isVoiceGuideRunningFor(activeVoiceId, screen)) {
      playVoiceGuide(activeVoiceId, screen, { maxPlays: 2, repeatDelayMs: 5000 });
    }
  }, [isAddFundsOpen, isVoiceGuideOn, voiceMuted, isQrVoiceScreen, activeVoiceId]);

  useEffect(() => {
    return () => {
      stopVoiceGuide();
    };
  }, []);

  useEffect(() => {
    if (filteredServices.length > 0) {
      if (!selectedCourseId || !filteredServices.find(s => s.id === selectedCourseId)) {
        // Automatically select the topmost service (the latest edited or added by admin)
        setSelectedCourseId(filteredServices[0].id);
      }
    } else {
      setSelectedCourseId("");
    }
  }, [selectedCategory, filteredServices, selectedCourseId]);

  useEffect(() => {
    if (selectedCourse) {
      const isPkg = selectedCourse.isPackage || selectedCourse.is_package;
      if (isPkg) {
        setQuantity(String(selectedCourse.packageQuantity || selectedCourse.package_quantity || 1000));
      } else {
        setQuantity(String(selectedCourse.minLimit || selectedCourse.min_limit || 1000));
      }
    }
  }, [selectedCourseId]);

  const totalPriceNum = selectedCourse 
    ? ((selectedCourse.isPackage || selectedCourse.is_package)
        ? Number(selectedCourse.packagePrice || selectedCourse.package_price || 0) 
        : (Number(quantity || 0) * (selectedCourse.pricePerThousand || selectedCourse.price || 0)) / 1000) 
    : 0;
  const totalPrice = isNaN(totalPriceNum) ? 0 : Number(totalPriceNum.toFixed(2));

  const formatErrorMessage = (err: any): string => {
    if (!err) return "Unknown error";
    if (typeof err === "string") return err;
    if (typeof err === "object") {
      if (err.message && typeof err.message === "string") return err.message;
      if (err.error && typeof err.error === "string") return err.error;
      if (err.msg && typeof err.msg === "string") return err.msg;
      
      if (err.error && typeof err.error === "object") return formatErrorMessage(err.error);
      if (err.message && typeof err.message === "object") return formatErrorMessage(err.message);
      
      const keys = ["message", "error", "msg", "errors", "detail", "err"];
      for (const k of keys) {
        if (err[k]) {
          if (typeof err[k] === "string") return err[k];
          if (typeof err[k] === "object") return formatErrorMessage(err[k]);
        }
      }
      
      if (Array.isArray(err) && err.length > 0) {
        return formatErrorMessage(err[0]);
      }
      
      try {
        return JSON.stringify(err);
      } catch {
        return "[Object]";
      }
    }
    return String(err);
  };

  const normalizeTargetLink = (rawLink: string, _category: string = ""): string => {
    // Preserve user's input exactly as entered without altering or converting
    return (rawLink || "").trim();
  };

  const handleSubmitOrder = async () => {
    if (!selectedCourse || !user) {
      toast.error("Please login to place an order");
      return;
    }

    const rawLink = targetLink ? targetLink.trim() : "";
    if (!rawLink || rawLink.length < 1) {
      toast.error("Please enter a link");
      return;
    }

    const formattedLink = normalizeTargetLink(rawLink, selectedCourse.category || "");

    const qtyNum = Number(quantity);
    const minLimit = Number(selectedCourse.minLimit || selectedCourse.min_limit || 0);
    if (!quantity || isNaN(qtyNum) || qtyNum < minLimit) {
      toast.error(`Minimum quantity is ${minLimit}`);
      return;
    }
    if (isNaN(totalPrice) || totalPrice <= 0) {
      toast.error("Invalid total price. Please check quantity.");
      return;
    }
    if (Number(profile?.balance || 0) + 0.0001 < Number(totalPrice)) {
      toast.error("Insufficient balance! Please add funds to your wallet.");
      return;
    }

    setSubmitting(true);
    setLastOrder(null);
    const orderId = "ord_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7);

    try {
      // Check for duplicate link if required
      if (selectedCourse.prevent_duplicate_link || selectedCourse.preventDuplicateLink) {
        const isDuplicate = await dbClient.checkDuplicateOrder(user.uid, selectedCourse.id, formattedLink);
        if (isDuplicate) {
          toast.error("Current link already in work! Please wait for the previous order on this link to finish, or use a different post link.", { duration: 6000 });
          setSubmitting(false);
          return;
        }
      }

      // 1. Prepare random order ID on demand

      // 2. Create the order data object with status "Pending"
      const comboItems = Array.isArray(selectedCourse.comboItems) ? selectedCourse.comboItems : 
                         Array.isArray(selectedCourse.combo_items) ? selectedCourse.combo_items : [];
      const isComboService = comboItems.length > 0;
      const pServiceId = selectedCourse.providerServiceId || selectedCourse.provider_service_id || selectedCourse.id || "1";
      const pId = selectedCourse.providerId || selectedCourse.provider_id || "";

      const orderData = {
        userId: user.uid,
        userEmail: user.email || "",
        serviceId: selectedCourse.id,
        courseId: selectedCourse.id, // For duplicate checker backwards compatibility
        title: selectedCourse.title,
        category: selectedCourse.category || "Other",
        quantity: Math.floor(Number(quantity)),
        targetLink: formattedLink,
        totalPrice: Number(totalPrice),
        isCombo: isComboService,
        comboItems: comboItems,
        status: "Pending",
        providerOrderId: "PENDING", 
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      // 3. Transmit order directly via backend proxy (/api/proxy-provider)
      const orderPayload = {
        orderId,
        orderData,
        userId: user.uid,
        user_id: user.uid,
        userEmail: user.email || "",
        user_email: user.email || "",
        serviceId: selectedCourse.id,
        courseId: selectedCourse.id,
        service: pServiceId,
        providerServiceId: pServiceId,
        providerId: pId,
        title: selectedCourse.title,
        courseTitle: selectedCourse.title,
        category: selectedCourse.category || "Other",
        quantity: Math.floor(Number(quantity)),
        targetLink: formattedLink,
        target_link: formattedLink,
        link: formattedLink,
        totalPrice: Number(totalPrice),
        total_price: Number(totalPrice),
        isCombo: isComboService,
        comboItems: comboItems,
        customFields: {
          userId: user.uid,
          userEmail: user.email || "",
          courseId: selectedCourse.id,
          totalPrice: Number(totalPrice),
          quantity: Math.floor(Number(quantity))
        }
      };

      let finalProviderOrderId = "";
      let userToken = "";
      try {
        if (user && typeof user.getIdToken === "function") {
          userToken = await user.getIdToken(false);
        }
      } catch (tokErr) {
        console.warn("[ORDER] Token retrieval warning:", tokErr);
      }

      const headers: any = { "Content-Type": "application/json" };
      if (userToken) headers["Authorization"] = `Bearer ${userToken}`;

      let resData: any = null;
      const targetApiUrl = formatApiUrl("/api/proxy-provider");

      try {
        let res: any = null;
        try {
          res = await axios.post(targetApiUrl, orderPayload, { headers, timeout: 20000 });
        } catch (initialErr: any) {
          // If initial request failed with server error or redirect, attempt retry with absolute URL
          let retryUrl = targetApiUrl;
          if (typeof window !== "undefined") {
            const origin = window.location.origin;
            if (!retryUrl.startsWith("http")) {
              retryUrl = `${origin}${retryUrl.startsWith("/") ? retryUrl : `/${retryUrl}`}`;
            }
          }
          res = await axios.post(retryUrl, orderPayload, { headers, timeout: 20000 });
        }
        resData = res?.data;
      } catch (apiErr: any) {
        const primaryData = apiErr.response?.data;
        const status = apiErr.response?.status;
        let cleanErrStr = "Failed to place order with provider. Please try again or check your link.";

        if (status === 400 && primaryData) {
          const rawErr = primaryData.error || primaryData.message;
          if (rawErr && typeof rawErr !== "string") {
            cleanErrStr = typeof rawErr === "object" ? (rawErr.message || JSON.stringify(rawErr)) : String(rawErr);
          } else if (typeof rawErr === "string") {
            cleanErrStr = rawErr;
          }
          if (primaryData.currentBalance !== undefined && updateUserProfileLocal) {
            updateUserProfileLocal({ balance: primaryData.currentBalance });
          }
          throw new Error(cleanErrStr);
        }

        if (primaryData) {
          if (typeof primaryData.error === "string") cleanErrStr = primaryData.error;
          else if (typeof primaryData.message === "string" && !primaryData.message.includes("A server error has occurred")) cleanErrStr = primaryData.message;
          else if (typeof primaryData === "string" && !primaryData.includes("A server error has occurred")) cleanErrStr = primaryData;
          else if (primaryData.error && typeof primaryData.error === "object") cleanErrStr = primaryData.error.message || JSON.stringify(primaryData.error);
        } else if (apiErr.message) {
          cleanErrStr = apiErr.message;
        }

        if (primaryData?.currentBalance !== undefined && updateUserProfileLocal) {
          updateUserProfileLocal({ balance: primaryData.currentBalance });
        }

        throw new Error(cleanErrStr);
      }

      if (!resData || resData.success !== true || !resData.providerOrderId || String(resData.providerOrderId).trim() === "PENDING" || String(resData.providerOrderId).trim() === "" || String(resData.providerOrderId).trim() === "PENDING_DISPATCH") {
        const errReason = resData?.error || "Provider did not accept the order. Please verify service ID and link.";
        throw new Error(typeof errReason === "string" ? errReason : JSON.stringify(errReason));
      }

      finalProviderOrderId = String(resData.providerOrderId).trim();

      // Deduct user balance in local state immediately so UI updates instantly
      const currentBal = Number(profile?.balance || 0);
      const calculatedBal = Math.max(0, Number((currentBal - totalPrice).toFixed(2)));
      const finalBal = (resData && typeof resData.newBalance === "number") ? resData.newBalance : calculatedBal;
      
      if (updateUserProfileLocal) {
        updateUserProfileLocal({ balance: finalBal });
      }

      // Show success popup instantly to the user (0ms delay!)
      setLastOrder({ ...orderData, status: "Pending", providerOrderId: finalProviderOrderId });
      setIsOrderSuccessOpen(true);
      toast.success(`Order Placed Successfully! Order ID: ${finalProviderOrderId}`);

      setTargetLink("");
      setQuantity(String(selectedCourse.minLimit || 1000));

      // Update local storage order cache (Chrome cache memory - 0 Firebase reads)
      try {
        const cacheKeys = [`orders_${user.uid}`];
        if (user.email) {
          cacheKeys.push(`orders_${user.email.toLowerCase()}`);
        }

        let existingOrders: any[] = [];
        for (const key of cacheKeys) {
          const cachedData = localStorage.getItem(key) || sessionStorage.getItem(key);
          if (cachedData) {
            try {
              const parsed = JSON.parse(cachedData);
              if (Array.isArray(parsed) && parsed.length > 0) {
                existingOrders = parsed;
                break;
              }
            } catch (e) {}
          }
        }

        const newOrderObj = {
          id: orderId,
          userId: user.uid,
          userEmail: user.email || "",
          courseId: selectedCourse.id,
          serviceId: selectedCourse.id,
          providerId: pId,
          providerServiceId: pServiceId,
          title: selectedCourse.title,
          courseTitle: selectedCourse.title,
          category: selectedCourse.category || "Other",
          quantity: Math.floor(Number(quantity)),
          targetLink: formattedLink,
          totalPrice: Number(totalPrice),
          status: "Pending",
          providerOrderId: finalProviderOrderId,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        const updatedOrders = [
          newOrderObj,
          ...existingOrders.filter((o: any) => o && o.id !== orderId && o.providerOrderId !== finalProviderOrderId)
        ].slice(0, 50);

        const nowStr = Date.now().toString();
        const jsonStr = JSON.stringify(updatedOrders);

        cacheKeys.forEach(key => {
          try {
            localStorage.setItem(key, jsonStr);
            localStorage.setItem(`${key}_time`, nowStr);
            sessionStorage.setItem(key, jsonStr);
            sessionStorage.setItem(`${key}_time`, nowStr);
          } catch (storageErr) {
            console.warn("Storage quota or restriction for key:", key, storageErr);
          }
        });
      } catch (cacheErr) {
        console.warn("Failed to update orders local cache:", cacheErr);
      }

    } catch (err: any) {
      let rawError = err.response?.data?.error || err.message || "Provider error";
      let transmissionError = "Order placement failed";
      if (typeof rawError === "string") {
        transmissionError = rawError;
      } else if (typeof rawError === "object" && rawError !== null) {
        transmissionError = rawError.message || rawError.error || JSON.stringify(rawError);
      } else {
        transmissionError = String(rawError);
      }
      if (transmissionError.includes("[object Object]")) {
        transmissionError = "Failed to place order. Please check your link format or try another service.";
      }
      
      const lowerErr = transmissionError.toLowerCase();
      if (lowerErr.includes("current link already in work") || lowerErr.includes("link already in work") || lowerErr.includes("link is already in work") || lowerErr.includes("link is already in progress")) {
        transmissionError = "Current link already in work! Please wait for the previous order on this link to finish, or use a different post link.";
      } else if (lowerErr.includes("provider panel has low balance") || lowerErr.includes("provider low balance") || lowerErr.includes("not enough balance on your account")) {
        transmissionError = "Provider panel has low balance. Please contact admin to recharge SMM panel.";
      } else if (lowerErr.includes("insufficient balance")) {
        transmissionError = "Insufficient balance! Please add funds to your wallet.";
      }

      console.warn("Order transmission rejected/failed:", transmissionError);

      // Toast exact message to user without any confusing prefix
      toast.error(transmissionError, { duration: 6000 });
    }

    setSubmitting(false);
  };

  const handleAddFunds = async () => {
    if (isUploading) return;
    if (!depositAmount || !user) {
      toast.error("Please enter an amount");
      return;
    }
    if (!Number.isFinite(numericDepositAmount) || numericDepositAmount < minDeposit) {
      toast.error(`Minimum deposit amount is ₹${minDeposit}.`);
      return;
    }
    if (numericDepositAmount > maxDeposit) {
      toast.error(`Maximum deposit amount is ₹${maxDeposit.toLocaleString("en-IN")}.`);
      return;
    }

    const cleanUtr = utr.replace(/\D/g, "");
    if (cleanUtr.length !== 12) {
      toast.error("Please provide a valid 12-digit UTR number");
      return;
    }

    setIsUploading(true);
    try {
      let response: any;
      try {
        response = await axios.post("/api/wallet/verify-utr", {
          amount: Number(depositAmount),
          utr: cleanUtr,
          userId: user.uid,
          userEmail: user.email
        });
      } catch (firstErr: any) {
        // If 400 with specific message (e.g. duplicate UTR or amount mismatch), stop and throw immediately
        if (firstErr.response?.status === 400 && firstErr.response?.data?.error) {
          throw firstErr;
        }
        // Fallback to QR Auto endpoint
        response = await axios.post("/api/deposits/verify-qr-auto", {
          amount: Number(depositAmount),
          utr: cleanUtr,
          userId: user.uid,
          userEmail: user.email,
          client_txn_id: qrAutoData?.client_txn_id
        });
      }

      if (response && response.data && response.data.success) {
        const credited = response.data.amount || Number(depositAmount);
        toast.success(`🎉 Payment verified! ₹${credited} added to wallet.`);
        setIsAddFundsOpen(false);
        setDepositAmount("");
        setUtr("");
        setQrAutoData(null);
        if (updateUserProfileLocal) {
          updateUserProfileLocal({ balance: response.data.newBalance || ((profile?.balance || 0) + Number(credited)) });
        }
      } else {
        const errMsg = response?.data?.error || response?.data?.message || `Payment verification pending: No confirmed transaction received yet for UTR ${cleanUtr}. If you just completed the payment, please wait 15–30 seconds for the Bank/UPI SMS to arrive, then click Confirm again.`;
        toast.error(errMsg);
      }
    } catch (error: any) {
      console.warn("Payment verification error:", error);
      const serverErrMsg = error.response?.data?.error || error.response?.data?.message || "Payment verification failed: No confirmed payment found for this UTR. Please ensure you completed the transaction and entered the correct 12-digit UTR.";
      toast.error(serverErrMsg);
    } finally {
      setIsUploading(false);
    }
  };

  const handleRazorpayPayment = async () => {
    if (!depositAmount || numericDepositAmount < minDeposit) {
      toast.error(`Minimum deposit amount is ₹${minDeposit}.`);
      return;
    }
    if (numericDepositAmount > maxDeposit) {
      toast.error(`Maximum deposit amount is ₹${maxDeposit.toLocaleString("en-IN")}.`);
      return;
    }

    setIsRazorpayLoading(true);
    try {
      const response = await axios.post("/api/razorpay/create-order", {
        amount: Number(depositAmount),
        userId: user?.uid,
      });

      const { order } = response.data;
      
      const options = {
        key: paymentSettings?.razorpayKeyId,
        amount: order.amount,
        currency: "INR",
        name: paymentSettings?.merchantName || "SMM Panel",
        description: "Wallet Refill",
        order_id: order.id,
        handler: async (response: any) => {
          const verifyRes = await axios.post("/api/razorpay/verify", {
            ...response,
            amount: Number(depositAmount),
            userId: user?.uid,
            userEmail: user?.email,
          });

          if (verifyRes.data.success) {
            toast.success("Payment Received! Balance updated.");
            setIsAddFundsOpen(false);
            setDepositAmount("");
          }
        },
        prefill: {
          email: user?.email,
        },
        theme: {
          color: "#000000",
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.open();
    } catch (error: any) {
      toast.error("Payment failed to initialize");
    } finally {
      setIsRazorpayLoading(false);
    }
  };

  const handlePhonePePayment = async () => {
    if (!depositAmount || numericDepositAmount < minDeposit) {
      toast.error(`Minimum deposit amount is ₹${minDeposit}.`);
      return;
    }
    if (numericDepositAmount > maxDeposit) {
      toast.error(`Maximum deposit amount is ₹${maxDeposit.toLocaleString("en-IN")}.`);
      return;
    }

    setIsPhonePeLoading(true);
    try {
      const response = await axios.post("/api/phonepe/create-order", {
        amount: Number(depositAmount),
        userId: user?.uid,
        userEmail: user?.email,
      });

      if (response.data.success && response.data.redirectUrl) {
        toast.loading("Redirecting to PhonePe Gateway...");
        window.location.href = response.data.redirectUrl;
      } else {
        throw new Error(response.data.error || "Failed to initiate payment");
      }
    } catch (error: any) {
      console.error("[PHONEPE-CLIENT-ERROR]", error);
      toast.error(error.response?.data?.error || error.message || "Failed to initiate PhonePe payment");
    } finally {
      setIsPhonePeLoading(false);
    }
  };

  const handlePaytmPayment = async () => {
    if (!depositAmount || numericDepositAmount < minDeposit) {
      toast.error(`Minimum deposit amount is ₹${minDeposit}.`);
      return;
    }
    if (numericDepositAmount > maxDeposit) {
      toast.error(`Maximum deposit amount is ₹${maxDeposit.toLocaleString("en-IN")}.`);
      return;
    }

    setIsPaytmLoading(true);
    try {
      const response = await axios.post("/api/paytm/create-order", {
        amount: Number(depositAmount),
        userId: user?.uid,
        userEmail: user?.email,
      });

      if (response.data.success && response.data.txnToken) {
        toast.loading("Redirecting to Paytm Gateway...");
        const form = document.createElement("form");
        form.method = "POST";
        form.action = response.data.checkoutPageUrl;
        form.name = "paytmForm";

        const midInput = document.createElement("input");
        midInput.type = "hidden";
        midInput.name = "mid";
        midInput.value = response.data.mid;
        form.appendChild(midInput);

        const orderIdInput = document.createElement("input");
        orderIdInput.type = "hidden";
        orderIdInput.name = "orderId";
        orderIdInput.value = response.data.orderId;
        form.appendChild(orderIdInput);

        const txnTokenInput = document.createElement("input");
        txnTokenInput.type = "hidden";
        txnTokenInput.name = "txnToken";
        txnTokenInput.value = response.data.txnToken;
        form.appendChild(txnTokenInput);

        document.body.appendChild(form);
        form.submit();
      } else {
        throw new Error(response.data.error || "Failed to initiate payment");
      }
    } catch (error: any) {
      console.error("[PAYTM-CLIENT-ERROR]", error);
      toast.error(error.response?.data?.error || error.message || "Failed to initiate Paytm payment");
    } finally {
      setIsPaytmLoading(false);
    }
  };

  const upiLink = qrAutoData?.payment_url || (paymentSettings?.upiId 
    ? `upi://pay?pa=${paymentSettings.upiId}&pn=${encodeURIComponent(paymentSettings.merchantName || "SMM Panel")}&am=${depositAmount}&cu=INR`
    : "");

  const isQrAuto = !!paymentSettings?.qrAutoEnabled;

  const renderLights = () => {
    const dots = [];
    const totalDots = 40;
    const colors = ['text-red-500 bg-red-500', 'text-blue-500 bg-blue-500', 'text-yellow-500 bg-yellow-500', 'text-green-500 bg-green-500', 'text-pink-500 bg-pink-500', 'text-purple-500 bg-purple-500', 'text-cyan-500 bg-cyan-500', 'text-orange-500 bg-orange-500'];
    
    for (let i = 0; i < totalDots; i++) {
      let style = {};
      const delay = `${(i / totalDots) * 2}s`;
      const color = colors[i % colors.length];
      
      if (i < 10) { // Top
        style = { top: 0, left: `${i * 10}%` };
      } else if (i < 20) { // Right
        style = { top: `${(i - 10) * 10}%`, right: 0 };
      } else if (i < 30) { // Bottom
        style = { bottom: 0, right: `${(i - 20) * 10}%` };
      } else { // Left
        style = { bottom: `${(i - 30) * 10}%`, left: 0 };
      }
      
      dots.push(
        <div 
          key={i} 
          className={`light-dot ${color} animate-chase`} 
          style={{ ...style, animationDelay: delay }} 
        />
      );
    }
    return dots;
  };

  const festivalTheme = paymentSettings?.selectedFestivalTheme || "none";
  const festivalConfig = getFestivalConfig(festivalTheme);

  return (
    <div className={cn("w-full max-w-xl mx-auto", preserveDocumentTitle ? "space-y-2 pb-2" : "space-y-2.5 pb-12")}>
      {/* Balance Card */}
      <Card className={cn("border border-white/10 shadow-xl overflow-hidden relative group text-white rounded-2xl", festivalConfig ? festivalConfig.cardBgClass : "bg-gradient-to-r from-[#0a0d14] via-[#111622] to-[#0a0d14] shadow-black/40")}>
        {!festivalConfig && (
          <div className="absolute inset-0 pointer-events-none">
            {renderLights()}
          </div>
        )}
        
        {festivalConfig && festivalConfig.cardDecorations}

        {!festivalConfig && (
          <div className={cn("absolute top-0 right-0 opacity-10", preserveDocumentTitle ? "p-4" : "p-5")}>
            <Wallet className={cn("text-white", preserveDocumentTitle ? "w-12 h-12" : "w-14 h-14")} />
          </div>
        )}

        <CardContent className={cn("relative z-20 h-full flex flex-col justify-center", preserveDocumentTitle ? "px-4 py-3" : "px-4 py-3")}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-300">AVAILABLE BALANCE</p>
          <div className={cn("flex items-center gap-3", preserveDocumentTitle ? "mt-1" : "mt-1")}>
            <h2 className={cn("font-extrabold text-white tracking-tight tabular-nums", preserveDocumentTitle ? "text-2xl" : "text-3xl")}>₹{Number(profile?.balance || 0).toFixed(2)}</h2>
            <Button 
              size="sm" 
              className="rounded-full h-7 text-[10px] font-extrabold uppercase px-4 shadow-md bg-primary hover:brightness-110 text-primary-foreground border-none transition-all duration-200 active:scale-95 shadow-primary/25 cursor-pointer"
              onClick={async () => {
                setVoiceMuted(false);
                setIsAddFundsOpen(true);
                if (paymentSettings?.voiceGuideEnabled) {
                  playVoiceGuide(paymentSettings?.voiceGuideId || "voice-1", "amount", {
                    maxPlays: 2,
                    repeatDelayMs: 5000
                  });
                }
                try {
                  const { getCachedSettings } = await import("@/lib/cache");
                  const settingsData = await getCachedSettings(false);
                  if (settingsData) {
                    setPaymentSettings(settingsData);
                    const hasAuto = !!(settingsData.razorpayEnabled || settingsData.phonepeEnabled || settingsData.paytmEnabled);
                    setPaymentMethod(hasAuto ? "auto" : "manual");
                  }
                } catch (e) {
                  console.error("Failed to load settings on modal open:", e);
                }
              }}
            >
              Add Funds
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border border-border bg-card shadow-sm rounded-[1.5rem] overflow-visible transition-all duration-300">
        <CardContent className={cn(preserveDocumentTitle ? "p-3.5 space-y-3" : "p-3.5 space-y-2.5")}>
          <div className={preserveDocumentTitle ? "space-y-1" : "space-y-1.5"}>
            <Label className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Category</Label>
            <div className="relative">
              <button
                onClick={() => {
                  setIsServiceOpen(false);
                  setIsCategoryOpen(!isCategoryOpen);
                }}
                className={cn("w-full pl-11 pr-10 rounded-xl border border-border bg-muted/40 flex items-center text-sm transition-all hover:bg-muted/70 text-left transition-colors duration-300", preserveDocumentTitle ? "h-10" : "h-12")}
              >
                <div className="absolute left-3.5 top-1/2 -translate-y-1/2">
                  <CategoryIcon 
                    category={selectedCategory} 
                    iconUrl={getCategoryLogo(selectedCategory)}
                    className="w-5 h-5" 
                  />
                </div>
                <span className="font-medium flex-1 leading-tight break-words py-1">{selectedCategory || "Select Category"}</span>
                <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400">
                  <Filter className={cn("w-4 h-4 transition-transform", isCategoryOpen && "rotate-180")} />
                </div>
              </button>

              {isCategoryOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setIsCategoryOpen(false)} />
                  <motion.div 
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="absolute z-50 w-full mt-2 bg-card border border-border rounded-2xl shadow-xl max-h-[370px] sm:max-h-[420px] overflow-y-auto p-1.5 transition-all duration-300"
                  >
                    {categories.length === 0 ? (
                      <div className="p-4 text-center text-xs text-gray-400">
                        No services added yet. Please add services from Admin Panel.
                      </div>
                    ) : (
                      <>
                        <div className="space-y-1.5">
                          {categories.map((cat) => (
                            <button
                              key={cat}
                              onClick={() => {
                                setSelectedCategory(cat);
                                setIsCategoryOpen(false);
                              }}
                              className={cn(
                                "w-full flex items-center gap-3 px-3 py-2 rounded-xl border text-sm transition-all",
                                selectedCategory === cat
                                  ? "bg-primary/10 text-primary font-bold border-primary/50 shadow-xs"
                                  : "bg-white text-gray-700 border-orange-200/80 hover:border-orange-300 hover:bg-orange-50/40"
                              )}
                            >
                              <CategoryIcon 
                                category={cat} 
                                iconUrl={getCategoryLogo(cat)}
                                className="w-4 h-4 shrink-0" 
                              />
                              <span className="truncate">{cat}</span>
                            </button>
                          ))}
                        </div>
                        {categories.length > 7 && (
                          <div className="sticky bottom-0 left-0 right-0 bg-card/95 backdrop-blur-sm border-t border-border/60 px-3 py-1.5 mt-1.5 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-gray-500 pointer-events-none">
                            <ChevronDown className="w-3.5 h-3.5 text-primary" />
                            <span>Scroll for more ({categories.length} categories)</span>
                          </div>
                        )}
                      </>
                    )}
                  </motion.div>
                </>
              )}
            </div>
          </div>

          <div className={preserveDocumentTitle ? "space-y-1" : "space-y-1.5"}>
            <Label className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Service</Label>
            <div className="relative">
              <button
                onClick={() => {
                  setIsCategoryOpen(false);
                  setIsServiceOpen(!isServiceOpen);
                }}
                className={cn("w-full pl-11 pr-10 rounded-xl border border-border bg-muted/40 flex items-center text-sm transition-all hover:bg-muted/70 text-left transition-colors duration-300", preserveDocumentTitle ? "min-h-10 py-1" : "min-h-12 py-2")}
                disabled={!selectedCategory}
              >
                <div className="absolute left-3.5 top-1/2 -translate-y-1/2">
                  <CategoryIcon 
                    category={selectedCategory} 
                    iconUrl={selectedCourse?.iconUrl || selectedCourse?.icon_url || getCategoryLogo(selectedCategory)}
                    className="w-5 h-5" 
                  />
                </div>
                <span className="font-semibold flex-1 leading-tight whitespace-normal break-words py-1 pr-1 flex items-center gap-1.5 flex-wrap">
                  {selectedCourse ? (
                    <>
                      {(selectedCourse.isPackage || selectedCourse.is_package) && (
                        <Badge className="bg-primary/20 text-primary border-none text-[8px] h-3.5 px-1.5 font-bold uppercase shrink-0">
                          Package
                        </Badge>
                      )}
                      {(selectedCourse.isPackage || selectedCourse.is_package)
                        ? selectedCourse.title 
                        : `${selectedCourse.title} - ₹${selectedCourse.pricePerThousand || selectedCourse.price || 0}/1k`
                      }
                    </>
                  ) : (
                    "Select Service"
                  )}
                </span>
                <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400">
                  <Share2 className={cn("w-4 h-4 transition-transform", isServiceOpen && "rotate-180")} />
                </div>
              </button>

              {isServiceOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setIsServiceOpen(false)} />
                  <motion.div 
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="absolute z-50 w-full mt-2 bg-card border border-border rounded-2xl shadow-xl max-h-[360px] sm:max-h-[420px] overflow-y-auto p-1.5 transition-all duration-300"
                  >
                    <div className="space-y-1.5">
                      {filteredServices.map((service) => (
                        <button
                          key={service.id}
                          onClick={() => {
                            setSelectedCourseId(service.id);
                            setIsServiceOpen(false);
                          }}
                          className={cn(
                            "w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border text-sm transition-all text-left",
                            selectedCourseId === service.id
                              ? "bg-primary/10 text-primary font-bold border-primary/50 shadow-xs"
                              : "bg-white text-gray-700 border-orange-200/80 hover:border-orange-300 hover:bg-orange-50/40"
                          )}
                        >
                          <CategoryIcon 
                            category={selectedCategory} 
                            iconUrl={service.iconUrl || service.icon_url || getCategoryLogo(selectedCategory)}
                            className="w-4 h-4 shrink-0" 
                          />
                          <div className="min-w-0 pr-2 flex-1">
                            <p className="whitespace-normal leading-snug break-words flex items-center gap-1.5 flex-wrap">
                              {service.title}
                              {(service.isPackage || service.is_package) && (
                                <Badge className="bg-primary/15 text-primary border-none text-[8px] h-3.5 px-1 font-bold shrink-0">
                                  PKG
                                </Badge>
                              )}
                            </p>
                            {!(service.isPackage || service.is_package) ? (
                              <p className="text-[10px] text-gray-500 font-bold leading-tight mt-0.5 tabular-nums">
                                ₹{service.pricePerThousand || service.price || 0} per 1000
                              </p>
                            ) : (
                              <p className="text-[10px] text-primary font-bold leading-tight mt-0.5 tabular-nums">
                                ₹{service.packagePrice || service.package_price || 0} (Package Price)
                              </p>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                    {filteredServices.length > 6 && (
                      <div className="sticky bottom-0 left-0 right-0 bg-card/95 backdrop-blur-sm border-t border-border/60 px-3 py-1.5 mt-1.5 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-gray-500 pointer-events-none">
                        <ChevronDown className="w-3.5 h-3.5 text-primary" />
                        <span>Scroll for more ({filteredServices.length} services)</span>
                      </div>
                    )}
                  </motion.div>
                </>
              )}
            </div>
          </div>

          <div className={preserveDocumentTitle ? "space-y-1" : "space-y-1.5"}>
            <Label className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Link</Label>
            <Input 
              placeholder="https://..." 
              className={cn("rounded-xl bg-muted/20 border-border text-sm focus-visible:bg-card transition-all duration-300", preserveDocumentTitle ? "h-9" : "h-10")}
              value={targetLink}
              onChange={(e) => setTargetLink(e.target.value)}
            />
            <p className="text-[9px] text-gray-500 font-medium px-1">
              Ensure profile/post is <strong className="text-primary">PUBLIC</strong>. Private links will be rejected.
            </p>
          </div>

          <div className={preserveDocumentTitle ? "space-y-1" : "space-y-1.5"}>
            <Label className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
              {selectedCourse?.isPackage ? "Package Quantity (Fixed)" : `Quantity (Min: ${selectedCourse?.minLimit || 0})`}
            </Label>
            <Input 
              type="number"
              placeholder={selectedCourse?.isPackage ? "Fixed quantity" : "Enter quantity"} 
              className={cn("rounded-xl bg-muted/20 border-border text-sm focus-visible:bg-card transition-all duration-300", preserveDocumentTitle ? "h-9" : "h-10")}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              disabled={selectedCourse?.isPackage}
            />
          </div>

          {selectedCourse && (
            <div className={cn("rounded-xl border flex items-center justify-between transition-all", preserveDocumentTitle ? "px-3 py-2" : "px-3.5 py-2", festivalConfig ? "bg-white border-gray-100 shadow-sm" : "bg-primary/5 border-primary/10")}>
              <div className="flex items-center gap-3">
                 {festivalConfig?.totalChargeImg && <img src={festivalConfig.totalChargeImg} alt="" className="w-7 h-7 object-contain drop-shadow-sm" />}
                 <span className="text-sm font-bold text-gray-700">Total Charge</span>
              </div>
              <div className="flex flex-col items-end">
                <span className={cn("font-bold tabular-nums", preserveDocumentTitle ? "text-lg" : "text-lg", festivalConfig ? "text-[#ff5722]" : "text-primary")}>₹{totalPrice}</span>
                {(profile?.balance || 0) < totalPrice && (
                  <p className="text-[9px] text-red-500 flex items-center gap-1 font-bold mt-0.5">
                    <AlertCircle className="w-2.5 h-2.5" /> Low balance!
                  </p>
                )}
              </div>
            </div>
          )}

          <Button 
            className={cn("w-full rounded-xl font-bold text-base shadow-lg relative overflow-hidden flex items-center justify-center transition-all duration-300", preserveDocumentTitle ? "h-13" : "h-12", festivalConfig ? "bg-[#ff5722] hover:bg-[#e64a19] text-white border-none" : "shadow-primary/20 bg-primary text-primary-foreground")}
            onClick={handleSubmitOrder}
            disabled={submitting || !selectedCourse || (profile?.balance || 0) < totalPrice}
          >
            {festivalConfig?.btnImgLeft && <img src={festivalConfig.btnImgLeft} className="w-10 h-10 absolute left-2 bottom-0 drop-shadow-md object-contain" alt="" />}
            <span className="z-10 relative drop-shadow-sm">{submitting ? "Placing Order..." : "Place Order"}</span>
            {festivalConfig?.btnImgRight && <img src={festivalConfig.btnImgRight} className="w-8 h-8 absolute right-4 drop-shadow-md object-contain" alt="" />}
          </Button>
        </CardContent>
      </Card>

      {!preserveDocumentTitle && (
        <div className="space-y-3 pt-2">
          <h2 className="text-base font-bold">Service Details</h2>
          {selectedCourse ? (
            <Card className="border-none shadow-sm rounded-2xl overflow-hidden bg-white">
              <div className="bg-primary/5 p-4 flex items-center gap-4 border-b">
                <div className="w-12 h-12 bg-white rounded-2xl shadow-sm flex items-center justify-center overflow-hidden">
                  <CategoryIcon 
                    category={selectedCourse.category} 
                    iconUrl={selectedCourse.iconUrl || selectedCourse.icon_url || getCategoryLogo(selectedCourse.category)}
                    className="w-6 h-6" 
                  />
                </div>
                <div>
                  <h3 className="font-bold text-sm leading-tight">{selectedCourse.title}</h3>
                  <Badge variant="outline" className="mt-1 text-[10px] font-bold uppercase bg-white border-primary/20 text-primary">
                    {selectedCourse.category}
                  </Badge>
                </div>
              </div>
              <CardContent className="p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-500">Service ID</span>
                  <span className="text-xs font-bold">#{String(selectedCourse?.id || "").slice(0, 8) || "SMM"}</span>
                </div>
                {(selectedCourse.isPackage || selectedCourse.is_package) ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-gray-500">Package Quantity</span>
                      <span className="text-xs font-bold text-primary">{selectedCourse.packageQuantity || selectedCourse.package_quantity}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-gray-500">Package Offer Price</span>
                      <span className="text-xs font-bold text-primary">₹{selectedCourse.packagePrice || selectedCourse.package_price}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-gray-500">Rate per 1000</span>
                      <span className="text-xs font-bold text-primary">₹{selectedCourse.price}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-gray-500">Minimum Order</span>
                      <span className="text-xs font-bold">{selectedCourse.minLimit || selectedCourse.min_limit}</span>
                    </div>
                  </>
                )}
                <div className="border-t pt-2 mt-2">
                  <p className="text-[10px] text-gray-400 font-bold uppercase mb-0.5">Description</p>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    {selectedCourse.description || "High quality social media service with instant start and fast delivery."}
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : (
            <p className="text-center text-gray-400 italic py-8">Select a service to see details</p>
          )}
          <div className="pt-1 text-center">
            <Link to="/services" className="text-xs font-semibold text-primary hover:underline">
              Explore All Services &amp; Guides →
            </Link>
          </div>
        </div>
      )}

      <Dialog open={isAddFundsOpen} onOpenChange={(open) => {
        setIsAddFundsOpen(open);
        if (!open) {
          stopVoiceGuide();
          setVoiceMuted(false);
          setDepositAmount("");
          setQrTriggeredAmount("");
          setUtr("");
          setQrAutoData(null);
        }
      }}>
        <DialogContent className="max-w-[90vw] sm:max-w-md rounded-3xl p-4 sm:p-6 overflow-y-auto max-h-[90vh]">
          <DialogHeader className="pb-2">
            <div className="flex items-center justify-between gap-2 pr-6">
              <DialogTitle className="text-lg sm:text-xl font-bold">Add Funds to Wallet</DialogTitle>
              {isVoiceGuideOn && (
                <button
                  type="button"
                  onClick={() => {
                    if (voiceMuted) {
                      setVoiceMuted(false);
                      playVoiceGuide(activeVoiceId, isQrVoiceScreen ? "qr" : "amount", {
                        maxPlays: 2,
                        repeatDelayMs: 5000
                      });
                    } else {
                      setVoiceMuted(true);
                      stopVoiceGuide();
                    }
                  }}
                  title={voiceMuted ? "Turn on Hindi Voice Guide" : "Mute Hindi Voice Guide"}
                  className={cn(
                    "h-7 px-2.5 rounded-full text-[11px] font-bold flex items-center gap-1 border transition-colors shrink-0",
                    voiceMuted
                      ? "bg-gray-100 text-gray-500 border-gray-200"
                      : "bg-orange-50 text-orange-600 border-orange-200"
                  )}
                >
                  {voiceMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{voiceMuted ? "Muted" : "Voice"}</span>
                </button>
              )}
            </div>
            <DialogDescription className="text-xs font-medium text-gray-500">
              Enter amount, scan QR, and to verify payment instantly
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-700">1. Enter Amount (₹)</label>
              <Input 
                type="number" 
                min={minDeposit}
                max={maxDeposit}
                placeholder={`e.g. ${Math.max(minDeposit, 100)}`} 
                value={depositAmount}
                onChange={(e) => {
                  const val = e.target.value;
                  setDepositAmount(val);
                  if (val.trim() !== qrTriggeredAmount) {
                    setQrTriggeredAmount("");
                  }
                }}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    paymentSettings?.qrGenerateMode === "button" &&
                    depositAmount
                  ) {
                    e.preventDefault();
                    if (!Number.isFinite(numericDepositAmount) || numericDepositAmount < minDeposit) {
                      toast.error(`Minimum deposit amount is ₹${minDeposit}.`);
                      return;
                    }
                    if (numericDepositAmount > maxDeposit) {
                      toast.error(`Maximum deposit amount is ₹${maxDeposit.toLocaleString("en-IN")}.`);
                      return;
                    }
                    setQrTriggeredAmount(depositAmount.trim());
                    if (isVoiceGuideOn && !voiceMuted) {
                      playVoiceGuide(activeVoiceId, "qr", { maxPlays: 2, repeatDelayMs: 5000 });
                    }
                  }
                }}
                className="rounded-xl h-9 text-base font-bold"
              />
              <div className="flex items-center justify-between text-[11px] font-medium px-0.5">
                <span className="text-gray-500">
                  Min: ₹{minDeposit.toLocaleString("en-IN")} • Max: ₹{maxDeposit.toLocaleString("en-IN")}
                </span>
                {!!depositAmount && !isDepositInRange && (
                  <span className="text-red-600 font-semibold">
                    {numericDepositAmount < minDeposit
                      ? `Min ₹${minDeposit}`
                      : `Max ₹${maxDeposit.toLocaleString("en-IN")}`}
                  </span>
                )}
              </div>
            </div>

            {(() => {
              const hasTraditionalAuto = !!(paymentSettings?.razorpayEnabled || paymentSettings?.phonepeEnabled || paymentSettings?.paytmEnabled);
              const isInstantQrEnabled = paymentSettings?.instantQrEnabled !== false;
              const isManualQrEnabled = paymentSettings?.manualQrEnabled !== false;
              const isButtonQrMode = paymentSettings?.qrGenerateMode === "button";
              const hasValidAmount = isDepositInRange;
              const isQrReady = hasValidAmount && (!isButtonQrMode || qrTriggeredAmount === depositAmount.trim());
              
              // Count available methods
              const availableMethods = [
                ...(isInstantQrEnabled ? ["zero_utr"] : []),
                ...(isManualQrEnabled ? ["manual"] : []),
                ...(hasTraditionalAuto ? ["auto"] : [])
              ];

              // Ensure active paymentMethod is valid
              let effectiveMethod = paymentMethod;
              if (effectiveMethod === "zero_utr" && !isInstantQrEnabled) {
                effectiveMethod = isManualQrEnabled ? "manual" : (hasTraditionalAuto ? "auto" : "manual");
              } else if (effectiveMethod === "manual" && !isManualQrEnabled) {
                effectiveMethod = isInstantQrEnabled ? "zero_utr" : (hasTraditionalAuto ? "auto" : "zero_utr");
              } else if (effectiveMethod === "auto" && !hasTraditionalAuto) {
                effectiveMethod = isInstantQrEnabled ? "zero_utr" : (isManualQrEnabled ? "manual" : "zero_utr");
              }
              
              return (
                <>
                  {isButtonQrMode && !isQrReady && availableMethods.length > 0 && (
                    <Button
                      type="button"
                      onClick={() => {
                        if (!depositAmount || !Number.isFinite(numericDepositAmount) || numericDepositAmount <= 0) {
                          toast.error("Please enter a valid amount first.");
                          return;
                        }
                        if (numericDepositAmount < minDeposit) {
                          toast.error(`Minimum deposit amount is ₹${minDeposit}.`);
                          return;
                        }
                        if (numericDepositAmount > maxDeposit) {
                          toast.error(`Maximum deposit amount is ₹${maxDeposit.toLocaleString("en-IN")}.`);
                          return;
                        }
                        setQrTriggeredAmount(depositAmount.trim());
                        if (isVoiceGuideOn && !voiceMuted) {
                          playVoiceGuide(activeVoiceId, "qr", { maxPlays: 2, repeatDelayMs: 5000 });
                        }
                      }}
                      disabled={!hasValidAmount}
                      className="w-full h-11 rounded-xl text-sm font-bold shadow-md bg-primary hover:brightness-110 text-primary-foreground flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
                    >
                      <QrCode className="w-4 h-4" />
                      Generate QR
                    </Button>
                  )}

                  {isQrReady && availableMethods.length > 1 && (
                    <div className="flex flex-wrap gap-2 mb-3 mt-1">
                      {isInstantQrEnabled && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("zero_utr")}
                          className={`flex-1 min-w-[120px] flex flex-col items-center justify-center p-3 rounded-2xl border-2 text-center transition-all ${
                            effectiveMethod === "zero_utr" 
                              ? "border-emerald-500 bg-emerald-50 text-emerald-700 shadow-sm" 
                              : "border-gray-100 hover:border-gray-200 text-gray-600"
                          }`}
                        >
                          <Zap className="w-5 h-5 mb-1 text-emerald-600 fill-emerald-600 animate-pulse" />
                          <span className="text-xs font-bold">Instant Auto QR</span>
                          <span className="text-[9px] opacity-80 text-emerald-600 font-semibold">Zero-UTR (2s Credit)</span>
                        </button>
                      )}

                      {isManualQrEnabled && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("manual")}
                          className={`flex-1 min-w-[120px] flex flex-col items-center justify-center p-3 rounded-2xl border-2 text-center transition-all ${
                            effectiveMethod === "manual" 
                              ? "border-primary bg-primary/5 text-primary" 
                              : "border-gray-100 hover:border-gray-200 text-gray-600"
                          }`}
                        >
                          <QrCode className="w-5 h-5 mb-1 text-blue-500" />
                          <span className="text-xs font-bold">Manual UPI QR</span>
                          <span className="text-[9px] opacity-80">Enter 12-digit UTR</span>
                        </button>
                      )}

                      {hasTraditionalAuto && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("auto")}
                          className={`flex-1 min-w-[120px] flex flex-col items-center justify-center p-3 rounded-2xl border-2 text-center transition-all ${
                            effectiveMethod === "auto" 
                              ? "border-primary bg-primary/5 text-primary" 
                              : "border-gray-100 hover:border-gray-200 text-gray-600"
                          }`}
                        >
                          <Wallet className="w-5 h-5 mb-1 text-yellow-500" />
                          <span className="text-xs font-bold">Auto Gateways</span>
                          <span className="text-[9px] opacity-80">Razorpay/PhonePe</span>
                        </button>
                      )}
                    </div>
                  )}

                  {effectiveMethod === "zero_utr" && isInstantQrEnabled && isQrReady && user && (
                    <InstantZeroUtrPayment
                      amount={Number(depositAmount)}
                      userId={user.uid}
                      userEmail={user.email || undefined}
                      onSuccess={(credited, newBal) => {
                        const finalBal = newBal !== undefined ? newBal : (profile?.balance || 0) + credited;
                        if (updateUserProfileLocal) {
                          updateUserProfileLocal({ balance: finalBal });
                        }
                        if (refreshUserProfile) {
                          refreshUserProfile();
                        }
                        setIsAddFundsOpen(false); // Close payment screen immediately
                        setSuccessDetails({ amount: credited, balance: finalBal });
                        setIsSuccessPopupOpen(true); // Open success popup!
                      }}
                      onCancelOrSwitchManual={() => setPaymentMethod("manual")}
                    />
                  )}

                  {effectiveMethod === "auto" && hasTraditionalAuto && isQrReady && (
                    <div className="space-y-2 pt-2 animate-in fade-in slide-in-from-top-2">
                      <div className="relative flex items-center py-2">
                        <div className="flex-grow border-t border-gray-100"></div>
                        <span className="flex-shrink mx-4 text-[10px] font-bold text-gray-400 uppercase tracking-widest">Choose Gateway</span>
                        <div className="flex-grow border-t border-gray-100"></div>
                      </div>

                      {paymentSettings?.razorpayEnabled && (
                        <Button 
                          onClick={handleRazorpayPayment}
                          disabled={isRazorpayLoading}
                          className="w-full h-12 rounded-2xl bg-[#3395FF] hover:bg-[#2085ee] text-white font-bold flex items-center justify-center gap-2 mb-2"
                        >
                          {isRazorpayLoading ? (
                            <RefreshCw className="w-5 h-5 animate-spin" />
                          ) : (
                            <>
                              <Wallet className="w-5 h-5" />
                              Pay with Razorpay (Instant)
                            </>
                          )}
                        </Button>
                      )}

                      {paymentSettings?.phonepeEnabled && (
                        <Button 
                          onClick={handlePhonePePayment}
                          disabled={isPhonePeLoading}
                          className="w-full h-12 rounded-2xl bg-[#5f259f] hover:bg-[#4d1d82] text-white font-bold flex items-center justify-center gap-2 mb-2"
                        >
                          {isPhonePeLoading ? (
                            <RefreshCw className="w-5 h-5 animate-spin" />
                          ) : (
                            <>
                              <Wallet className="w-5 h-5" />
                              Pay with PhonePe (Instant)
                            </>
                          )}
                        </Button>
                      )}

                      {paymentSettings?.paytmEnabled && (
                        <Button 
                          onClick={handlePaytmPayment}
                          disabled={isPaytmLoading}
                          className="w-full h-12 rounded-2xl bg-[#00b9f5] hover:bg-[#009cd0] text-white font-bold flex items-center justify-center gap-2 mb-2"
                        >
                          {isPaytmLoading ? (
                            <RefreshCw className="w-5 h-5 animate-spin" />
                          ) : (
                            <>
                              <Wallet className="w-5 h-5" />
                              Pay with Paytm (Instant)
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  )}

                  {effectiveMethod === "manual" && isManualQrEnabled && isQrReady && paymentSettings?.upiId && (
                    <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
                      <div className="flex flex-col items-center gap-2 p-4 bg-primary/5 rounded-3xl border-2 border-primary/10 relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-2 opacity-5">
                          <QrCode className="w-20 h-20" />
                        </div>
                        
                        <div className="bg-white p-2 rounded-2xl shadow-sm relative z-10 min-h-[140px] flex items-center justify-center">
                          {isQrAutoLoading ? (
                            <div className="flex flex-col items-center justify-center w-[120px] h-[120px]">
                              <RefreshCw className="w-8 h-8 animate-spin text-primary mb-2" />
                              <p className="text-[10px] font-bold text-gray-400">Securing...</p>
                            </div>
                          ) : (
                            <QRCodeSVG 
                              value={upiLink} 
                              size={120}
                              level="H"
                              includeMargin={true}
                            />
                          )}
                        </div>
                        
                        <div className="text-center relative z-10">
                          <p className="text-xs font-bold text-primary">
                            {isQrAuto && qrAutoData?.payment_url ? "Auto-Verify QR" : paymentSettings.merchantName}
                          </p>
                          <div className="flex items-center justify-center gap-2 mt-1">
                            <code className="text-[10px] bg-white px-2 py-0.5 rounded-full border border-gray-100 font-mono text-gray-500">
                              {isQrAuto && qrAutoData?.payment_url ? "Dynamic Gateway" : paymentSettings.upiId}
                            </code>
                            {!isQrAuto && (
                              <button 
                                onClick={() => {
                                  navigator.clipboard.writeText(paymentSettings.upiId);
                                  toast.success("UPI ID copied!");
                                }}
                                className="text-primary hover:scale-110 transition-transform"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="space-y-1">
                          <label className="text-xs font-bold text-gray-700">2. 12-Digit Transaction UTR</label>
                          <Input 
                            placeholder="Enter 12-digit UTR number" 
                            value={utr}
                            onChange={(e) => setUtr(e.target.value.replace(/\D/g, '').slice(0, 12))}
                            className="rounded-xl h-10 text-base font-mono font-bold tracking-widest text-center"
                            inputMode="numeric"
                          />
                        </div>

                        <div className="flex flex-col items-center gap-1.5 p-3 bg-emerald-50 rounded-2xl border-2 border-emerald-100 my-2">
                          <div className="flex items-center gap-2 text-emerald-700">
                            <Zap className="w-4 h-4 fill-emerald-500 text-emerald-500" />
                            <span className="text-xs font-bold uppercase">Automatic Payment Confirmation</span>
                          </div>
                          <p className="text-[10px] text-emerald-600 font-medium text-center">
                            Transferred via Paytm, PhonePe, GPay, or UPI? Enter your 12-digit UTR and click confirm for instant wallet balance!
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {effectiveMethod === "manual" && isManualQrEnabled && !paymentSettings?.upiId && (
                    <div className="p-4 bg-orange-50 text-orange-700 rounded-2xl text-xs border border-orange-100">
                      Payment system is currently being set up by admin. Please try again later.
                    </div>
                  )}

                  {availableMethods.length === 0 && (
                    <div className="p-4 bg-gray-50 text-gray-600 rounded-2xl text-xs border border-gray-200 text-center">
                      Payment options are temporarily unavailable. Please contact support.
                    </div>
                  )}
                </>
              );
            })()}
          </div>

          {paymentMethod === "manual" && paymentSettings?.manualQrEnabled !== false && isDepositInRange && (paymentSettings?.qrGenerateMode !== "button" || qrTriggeredAmount === depositAmount.trim()) && (
            <DialogFooter>
              <Button 
                className="w-full h-12 rounded-xl text-base font-bold shadow-lg bg-emerald-600 hover:bg-emerald-700 text-white" 
                onClick={handleAddFunds}
                disabled={isUploading || !isDepositInRange || !utr || utr.replace(/\D/g, '').length !== 12}
              >
                {isUploading ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Verifying Payment...
                  </>
                ) : (
                  "Confirm Payment & Add Balance"
                )}
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* Dedicated Payment Success Celebration Popup */}
      <Dialog open={isSuccessPopupOpen} onOpenChange={setIsSuccessPopupOpen}>
        <DialogContent className="max-w-[90vw] sm:max-w-md rounded-3xl p-6 text-center space-y-5 animate-in zoom-in-95 duration-300">
          <div className="w-20 h-20 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-lg shadow-emerald-600/20 animate-bounce">
            <Check className="w-12 h-12 stroke-[3]" />
          </div>
          <div className="space-y-2">
            <h3 className="text-2xl font-black text-gray-900">
              Payment Successful! 🎉
            </h3>
            <p className="text-sm font-medium text-gray-500">
              ₹{Number(successDetails?.amount || 0).toFixed(2)} credited to your wallet.
            </p>
          </div>
          <div className="pt-2">
            <Button
              onClick={() => setIsSuccessPopupOpen(false)}
              className="w-full h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md shadow-emerald-600/20"
            >
              Done / Continue
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Order Success Dialog */}
      <Dialog open={isOrderSuccessOpen} onOpenChange={setIsOrderSuccessOpen}>
        <DialogContent className="max-w-[90vw] sm:max-w-md rounded-3xl p-6 text-center">
          <div className="flex flex-col items-center space-y-4">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
              <CheckCircle2 className="w-10 h-10 text-green-600" />
            </div>
            <DialogHeader>
              <DialogTitle className="text-2xl font-bold text-gray-900">Order Placed!</DialogTitle>
              <DialogDescription className="text-gray-500">
                Your order has been successfully Placed ✅
              </DialogDescription>
            </DialogHeader>

            {lastOrder && (
              <div className="w-full bg-gray-50 rounded-2xl p-4 space-y-2 text-left border border-gray-100">
                <div className="flex flex-col gap-1 text-xs">
                  <span className="text-gray-400 font-bold uppercase">Service</span>
                  <span className="font-bold text-gray-700 line-clamp-2 leading-tight">{lastOrder.title}</span>
                </div>
                {lastOrder.providerOrderId && (
                  <div className="flex justify-between text-xs items-center">
                    <span className="text-gray-400 font-bold uppercase">Order ID</span>
                    <span className="font-mono font-bold text-gray-900 bg-gray-200/50 px-2 py-0.5 rounded-md text-[11px]">
                      #{lastOrder.providerOrderId}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-xs">
                  <span className="text-gray-400 font-bold uppercase">Quantity</span>
                  <span className="font-bold text-gray-700">{lastOrder.quantity}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-400 font-bold uppercase">Amount</span>
                  <span className="font-bold text-primary">₹{lastOrder.totalPrice ?? lastOrder.total_price}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-400 font-bold uppercase">Status</span>
                  <Badge className={cn(
                    "border-none text-[10px] h-5",
                    lastOrder.status?.toLowerCase() === 'completed' ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"
                  )}>
                    {lastOrder.status}
                  </Badge>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 w-full pt-2">
              <Button 
                variant="outline" 
                className="rounded-xl h-12 font-bold"
                onClick={() => setIsOrderSuccessOpen(false)}
              >
                Close
              </Button>
              <Button 
                className="rounded-xl h-12 font-bold shadow-lg shadow-primary/20"
                onClick={() => navigate('/dashboard')}
              >
                View Orders
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

