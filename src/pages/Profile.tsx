import { motion } from "motion/react";
import { 
  User, 
  Settings, 
  Shield, 
  LogOut, 
  ChevronRight,
  LayoutDashboard,
  PlusCircle,
  Wallet,
  QrCode,
  Upload,
  History,
  Copy,
  Key,
  Check,
  Gift,
  RefreshCw,
  Zap,
  AlertCircle,
  Share2,
  Clock,
  CheckCircle2,
  XCircle,
  Download
} from "lucide-react";
import { usePWAInstall } from "@/hooks/usePWAInstall";

import axios from "axios";

const WhatsAppIcon = ({ className }: { className?: string }) => (
  <svg 
    viewBox="0 0 24 24" 
    className={className}
    fill="currentColor"
  >
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
  </svg>
);
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription,
  DialogFooter
} from "@/components/ui/dialog";
import { useAuth, isAdminEmailAddress } from "@/context/AuthContext";
import { dbClient } from "@/lib/dbClient";
import { formatApiUrl } from "@/lib/apiConfig";
import { useNavigate, Link } from "react-router-dom";
import { toast } from "sonner";
import { useState, useEffect } from "react";
import imageCompression from "browser-image-compression";
import { QRCodeSVG } from "qrcode.react";
import { InstantZeroUtrPayment } from "@/components/payment/InstantZeroUtrPayment";

// Helper to pull youtube video ID
const getYoutubeEmbedUrl = (url: string) => {
  if (!url) return '';
  try {
    // Handle youtu.be, youtube.com/watch, m.youtube.com/watch, youtube.com/shorts, etc.
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=|shorts\/)([^#\&\?]*).*/;
    const match = url.match(regExp);

    if (match && match[2].length === 11) {
      return `https://www.youtube.com/embed/${match[2]}`;
    }
    
    // Fallback simple replacements if regex fails for some reason
    if (url.includes('watch?v=')) {
      return url.replace('m.youtube.com', 'www.youtube.com').replace('watch?v=', 'embed/');
    }
  } catch (e) {
    console.error("Error parsing youtube URL", e);
  }
  return url;
};

export default function Profile() {
  const { user, userProfile: profile, loading: authLoading, isAdmin, isPaymentAdmin, signOut, updateUserProfileLocal, refreshUserProfile } = useAuth() as any;
  const navigate = useNavigate();
  const [isAddFundsOpen, setIsAddFundsOpen] = useState(false);
  const [isSuccessPopupOpen, setIsSuccessPopupOpen] = useState(false);
  const [isReferralOpen, setIsReferralOpen] = useState(false);
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [successDetails, setSuccessDetails] = useState<{ amount: number; balance: number } | null>(null);
  const [paymentStep, setPaymentStep] = useState<"amount" | "payment">("amount");
  const [amount, setAmount] = useState("");
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [generatingApiKey, setGeneratingApiKey] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [upiTarget, setUpiTarget] = useState("");
  const [isSubmittingWd, setIsSubmittingWd] = useState(false);
  const [isTransferring, setIsTransferring] = useState(false);
  const [userWithdrawals, setUserWithdrawals] = useState<any[]>([]);
  const [loadingWithdrawals, setLoadingWithdrawals] = useState(false);
  const [referralCommissionPercent, setReferralCommissionPercent] = useState<number>(10);
  const [referralMinWithdrawal, setReferralMinWithdrawal] = useState<number>(50);

  const fetchReferralData = async () => {
    try {
      const settingsRes = await axios.get(`${formatApiUrl("/api/settings")}?fresh=1&_t=${Date.now()}`).catch(() => null);
      if (settingsRes?.data) {
        if (settingsRes.data.referralCommissionPercent !== undefined && !isNaN(Number(settingsRes.data.referralCommissionPercent))) {
          setReferralCommissionPercent(Number(settingsRes.data.referralCommissionPercent));
        }
        if (settingsRes.data.referralMinWithdrawal !== undefined && !isNaN(Number(settingsRes.data.referralMinWithdrawal))) {
          setReferralMinWithdrawal(Math.max(0, Number(settingsRes.data.referralMinWithdrawal)));
        }
      }
    } catch (e) {}

    if (!user?.uid) return;
    setLoadingWithdrawals(true);
    try {
      const res = await axios.get(
        `${formatApiUrl("/api/referral/withdrawals")}?userId=${encodeURIComponent(user.uid)}&_t=${Date.now()}`
      );
      if (res.data?.success) {
        setUserWithdrawals(Array.isArray(res.data.withdrawals) ? res.data.withdrawals : []);
        if (res.data.referralCommissionPercent !== undefined && !isNaN(Number(res.data.referralCommissionPercent))) {
          setReferralCommissionPercent(Number(res.data.referralCommissionPercent));
        }
        if (res.data.referralMinWithdrawal !== undefined && !isNaN(Number(res.data.referralMinWithdrawal))) {
          setReferralMinWithdrawal(Math.max(0, Number(res.data.referralMinWithdrawal)));
        }
        if (updateUserProfileLocal) {
          updateUserProfileLocal({
            referralBalance: Number(res.data.referralBalance ?? profile?.referralBalance ?? 0),
            totalReferrals: Number(res.data.totalReferrals ?? profile?.totalReferrals ?? 0),
            referralEarningsTotal: Number(res.data.referralEarningsTotal ?? profile?.referralEarningsTotal ?? 0)
          });
        }
      }
    } catch (e) {
      console.warn("Failed to fetch referral withdrawals:", e);
    } finally {
      setLoadingWithdrawals(false);
    }
  };

  useEffect(() => {
    if (isReferralOpen && user?.uid) {
      fetchReferralData();
    }
  }, [isReferralOpen, user?.uid]);

  const handleRequestWithdrawal = async () => {
    const amt = Number(withdrawAmount);
    const maxBal = Number(profile?.referralBalance || 0);
    if (!amt || amt <= 0) {
      toast.error("Please enter a valid withdrawal amount.");
      return;
    }
    if (referralMinWithdrawal > 0 && amt < referralMinWithdrawal) {
      toast.error(`Minimum UPI withdrawal limit is ₹${referralMinWithdrawal}.`);
      return;
    }
    if (amt > maxBal) {
      toast.error("Withdrawal amount cannot exceed your available referral balance.");
      return;
    }
    if (upiTarget.trim().length < 3) {
      toast.error("Please enter your valid UPI ID or Phone Number.");
      return;
    }

    setIsSubmittingWd(true);
    try {
      const res = await axios.post(formatApiUrl("/api/referral/withdraw"), {
        userId: user.uid,
        userEmail: user.email || profile?.email || "",
        amount: amt,
        upiTarget: upiTarget.trim()
      });

      if (res.data?.success) {
        const newRefBal = Number(res.data.referralBalance ?? Math.max(0, maxBal - amt));
        if (updateUserProfileLocal) {
          updateUserProfileLocal({ referralBalance: newRefBal });
        }
        if (res.data.withdrawal) {
          setUserWithdrawals((prev) => [res.data.withdrawal, ...prev]);
        }
        await refreshUserProfile?.();
        setWithdrawAmount("");
        setUpiTarget("");
        toast.success("Withdrawal request submitted! Admin will send payment to your UPI shortly.");
      } else {
        toast.error(res.data?.error || "Failed to submit withdrawal request");
      }
    } catch (e: any) {
      toast.error(e.response?.data?.error || e.message || "Failed to submit withdrawal request");
    } finally {
      setIsSubmittingWd(false);
    }
  };

  useEffect(() => {
    if (user) {
      axios.get(formatApiUrl("/api/user/api-key"))
        .then(res => {
          if (res.data?.success && res.data.apiKey) {
            setApiKey(res.data.apiKey);
          }
        })
        .catch(() => {});
    }
  }, [user]);

  const generateApiKey = async () => {
    if (!user) return;
    setGeneratingApiKey(true);
    try {
      const res = await axios.post(formatApiUrl("/api/user/api-key"), {});
      if (res.data?.success && res.data.apiKey) {
        setApiKey(res.data.apiKey);
        toast.success("New API Key generated successfully!");
      } else {
        toast.error(res.data?.error || "Failed to generate API Key");
      }
    } catch (e: any) {
      toast.error(e.response?.data?.error || e.message || "Failed to generate API Key");
    } finally {
      setGeneratingApiKey(false);
    }
  };
  const [utr, setUtr] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [isRazorpayLoading, setIsRazorpayLoading] = useState(false);
  const [isPhonePeLoading, setIsPhonePeLoading] = useState(false);
  const [isPaytmLoading, setIsPaytmLoading] = useState(false);
  const [qrAutoData, setQrAutoData] = useState<{ payment_url?: string; client_txn_id?: string } | null>(null);
  const [isQrAutoLoading, setIsQrAutoLoading] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"zero_utr" | "manual" | "auto">("zero_utr");
  const [paymentSettings, setPaymentSettings] = useState<{
    upiId: string;
    merchantName: string;
    paymentQrUrl: string;
    whatsappLink?: string;
    guideVideoUrl?: string;
    razorpayEnabled?: boolean;
    razorpayKeyId?: string;
    phonepeEnabled?: boolean;
    paytmEnabled?: boolean;
    qrAutoEnabled?: boolean;
    instantQrEnabled?: boolean;
    manualQrEnabled?: boolean;
    minDepositAmount?: number;
    maxDepositAmount?: number;
  } | null>(null);

  const minDeposit = Math.max(1, Number(paymentSettings?.minDepositAmount) || 1);
  const maxDeposit = Math.max(minDeposit, Number(paymentSettings?.maxDepositAmount) || 500000);
  const numericAmount = Number(amount);
  const isAmountInRange =
    !!amount &&
    Number.isFinite(numericAmount) &&
    numericAmount >= minDeposit &&
    numericAmount <= maxDeposit;

  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    document.body.appendChild(script);
    return () => {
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

  const handleRazorpayPayment = async () => {
    if (!amount || numericAmount < minDeposit) {
      toast.error(`Minimum deposit amount is ₹${minDeposit}.`);
      return;
    }
    if (numericAmount > maxDeposit) {
      toast.error(`Maximum deposit amount is ₹${maxDeposit.toLocaleString("en-IN")}.`);
      return;
    }

    setIsRazorpayLoading(true);
    try {
      const response = await axios.post("/api/razorpay/create-order", {
        amount: Number(amount),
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
            amount: Number(amount),
            userId: user?.uid,
            userEmail: user?.email,
          });

          if (verifyRes.data.success) {
            toast.success("Payment Received! Balance updated.");
            setIsAddFundsOpen(false);
            setAmount("");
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
    if (!amount || numericAmount < minDeposit) {
      toast.error(`Minimum deposit amount is ₹${minDeposit}.`);
      return;
    }
    if (numericAmount > maxDeposit) {
      toast.error(`Maximum deposit amount is ₹${maxDeposit.toLocaleString("en-IN")}.`);
      return;
    }

    setIsPhonePeLoading(true);
    try {
      const response = await axios.post("/api/phonepe/create-order", {
        amount: Number(amount),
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
    if (!amount || numericAmount < minDeposit) {
      toast.error(`Minimum deposit amount is ₹${minDeposit}.`);
      return;
    }
    if (numericAmount > maxDeposit) {
      toast.error(`Maximum deposit amount is ₹${maxDeposit.toLocaleString("en-IN")}.`);
      return;
    }

    setIsPaytmLoading(true);
    try {
      const response = await axios.post("/api/paytm/create-order", {
        amount: Number(amount),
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
        console.error("Error fetching settings:", error);
      }
    };
    fetchSettings();
  }, []);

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

  const handleLogout = async () => {
    try {
      console.log("[LOGOUT] Attempting sign out...");
      await signOut();
      toast.success("Logged out successfully");
      navigate("/login", { replace: true });
    } catch (error: any) {
      console.error("[LOGOUT] Error during sign out:", error);
      toast.error(`Failed to logout: ${error.message || 'Unknown error'}`);
      // Hard fallback if soft navigate fails
      if (error.message?.includes("navigate")) {
        window.location.href = "/login";
      }
    }
  };

  const resetAddFunds = () => {
    setIsAddFundsOpen(false);
    setPaymentStep("amount");
    setAmount("");
    setUtr("");
    setQrAutoData(null);
    const isInstant = paymentSettings?.instantQrEnabled !== false;
    const isManual = paymentSettings?.manualQrEnabled !== false;
    const hasAuto = !!(paymentSettings?.razorpayEnabled || paymentSettings?.phonepeEnabled || paymentSettings?.paytmEnabled);
    if (isInstant) setPaymentMethod("zero_utr");
    else if (isManual) setPaymentMethod("manual");
    else if (hasAuto) setPaymentMethod("auto");
  };

  const handleAmountSubmit = async () => {
    if (!user) {
      toast.error("Please login to add funds");
      return;
    }
    if (!amount || !Number.isFinite(numericAmount) || numericAmount < minDeposit) {
      toast.error(`Minimum deposit amount is ₹${minDeposit}.`);
      return;
    }
    if (numericAmount > maxDeposit) {
      toast.error(`Maximum deposit amount is ₹${maxDeposit.toLocaleString("en-IN")}.`);
      return;
    }

    if (paymentMethod === "manual" && paymentSettings?.qrAutoEnabled) {
      setIsQrAutoLoading(true);
      try {
        const res = await axios.post("/api/deposits/create-qr-auto-order", {
          userId: user?.uid || "",
          amount: Number(amount),
          userEmail: user?.email || ""
        });
        if (res.data.success && res.data.payment_url) {
          setQrAutoData({ 
            payment_url: res.data.payment_url, 
            client_txn_id: res.data.client_txn_id 
          });
          toast.success("Payment Gateway Initialized!");
        }
        setPaymentStep("payment");
      } catch (err: any) {
        console.error("Auto pre-order failed:", err);
        setPaymentStep("payment");
      } finally {
        setIsQrAutoLoading(false);
      }
    } else {
      setPaymentStep("payment");
    }
  };

  const handleAddFunds = async () => {
    if (isUploading) return;
    if (!amount || !user) {
      toast.error("Please enter an amount");
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount < minDeposit) {
      toast.error(`Minimum deposit amount is ₹${minDeposit}.`);
      return;
    }
    if (numericAmount > maxDeposit) {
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
      const numAmount = Number(amount);

      let response: any;
      try {
        response = await axios.post("/api/wallet/verify-utr", {
          amount: numAmount,
          utr: cleanUtr,
          userId: user.uid,
          userEmail: user.email
        });
      } catch (firstErr: any) {
        // If 400 with specific message (e.g. duplicate UTR or amount mismatch), rethrow
        if (firstErr.response?.status === 400 && firstErr.response?.data?.error) {
          throw firstErr;
        }
        // Otherwise fallback to QR Auto
        response = await axios.post("/api/deposits/verify-qr-auto", {
          amount: numAmount,
          utr: cleanUtr,
          userId: user.uid,
          userEmail: user.email,
          client_txn_id: qrAutoData?.client_txn_id
        });
      }

      if (response.data.success) {
        const credited = response.data.amount || numAmount;
        toast.success(`🎉 Payment verified automatically! ₹${credited} added to wallet.`);
        resetAddFunds();
        if (updateUserProfileLocal) {
          updateUserProfileLocal({ balance: response.data.newBalance || ((profile?.balance || 0) + Number(credited)) });
        }
      } else {
        toast.error(response.data.error || "Payment verification failed. Please check your UTR.");
      }
    } catch (error: any) {
      console.warn("[PAYMENT-VERIFY-FAILED]", error);
      const serverErrMsg = error.response?.data?.error || error.response?.data?.message || "Payment verification failed. Please ensure you completed the payment and entered the exact 12-digit UTR.";
      toast.error(serverErrMsg);
    } finally {
      setIsUploading(false);
    }
  };

  const upiLink = qrAutoData?.payment_url || (paymentSettings?.upiId 
    ? `upi://pay?pa=${paymentSettings.upiId}&pn=${encodeURIComponent(paymentSettings.merchantName || "SMM Panel")}&am=${amount}&cu=INR&tr=TXN_${user?.uid}_${Date.now()}`
    : "");

  const isQrAuto = !!paymentSettings?.qrAutoEnabled;

  const menuItems = [
    { 
      icon: Wallet, 
      label: "Add Funds", 
      color: "text-blue-600", 
      onClick: async () => {
        setIsAddFundsOpen(true);
        try {
          const { getCachedSettings } = await import("@/lib/cache");
          const settingsData = await getCachedSettings(false);
          if (settingsData) {
            setPaymentSettings(settingsData);
            const hasAuto = !!(settingsData.razorpayEnabled || settingsData.phonepeEnabled || settingsData.paytmEnabled || settingsData.qrAutoEnabled);
            setPaymentMethod(hasAuto ? "auto" : "manual");
          }
        } catch (error) {
          console.error("Error force refreshing settings on open:", error);
        }
      },
      value: `₹${Number(profile?.balance || 0).toFixed(2)}`
    },
    { 
      icon: WhatsAppIcon, 
      label: "Follow For Offer", 
      color: "text-green-500", 
      onClick: () => {
        if (paymentSettings?.whatsappLink) {
          window.open(paymentSettings.whatsappLink, "_blank");
        } else {
          toast.info("WhatsApp channel link not set by admin.");
        }
      } 
    },
    { 
      icon: Gift, 
      label: "Refer & Earn", 
      color: "text-pink-500", 
      onClick: () => setIsReferralOpen(true) 
    },
    ...(!isInstalled
      ? [
          {
            icon: Download,
            label: "Download App",
            color: "text-orange-500",
            value: isInstallable ? "Install" : undefined,
            onClick: async () => {
              const outcome = await install();
              if (outcome === "accepted") {
                toast.success("Pyare SMM App installed successfully!");
              } else if (outcome === "unavailable") {
                toast.info("Open pyaresmmpanel.com in Chrome to get the instant Install popup.");
              }
            }
          }
        ]
      : []),
  ];

  if (authLoading) {
    return (
      <div className="w-full max-w-xl mx-auto py-20 flex flex-col items-center justify-center space-y-4">
        <RefreshCw className="w-10 h-10 text-primary animate-spin" />
        <p className="text-gray-500 font-medium">Loading profile...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="w-full max-w-xl mx-auto py-20 text-center space-y-4">
        <div className="p-4 bg-gray-100 rounded-full w-20 h-20 mx-auto flex items-center justify-center">
          <User className="w-10 h-10 text-gray-400" />
        </div>
        <h2 className="text-xl font-bold">Not Logged In</h2>
        <p className="text-gray-500">Log in to manage your profile and orders.</p>
        <Button onClick={() => navigate("/login")} className="rounded-full px-8">
          Go to Login
        </Button>
      </div>
    );
  }

  const displayName = profile?.displayName || user.displayName || user.email?.split("@")[0] || "User";
  const photoURL = user.photoURL || "";

  return (
    <div className="w-full max-w-xl mx-auto space-y-3">
      <div className="flex items-center gap-4 bg-white p-4 rounded-3xl shadow-sm border border-gray-50">
        <div className="relative shrink-0">
          <Avatar className="w-16 h-16 border-2 border-white shadow-md">
            <AvatarImage src={photoURL} />
            <AvatarFallback>{displayName.charAt(0)}</AvatarFallback>
          </Avatar>
          <Button size="icon" variant="secondary" className="absolute -bottom-1 -right-1 rounded-full w-6 h-6 shadow-sm">
            <PlusCircle className="w-3 h-3" />
          </Button>
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold truncate">{displayName}</h1>
          <p className="text-sm text-gray-500 truncate">{user.email}</p>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-widest bg-primary/10 text-primary px-2 py-0.5 rounded-full">
              {profile?.role || "student"}
            </span>
            <button className="text-[10px] font-bold text-blue-600 hover:underline">Edit Profile</button>
          </div>
        </div>
      </div>

      {paymentSettings?.guideVideoUrl && (
        <Card className="border-none shadow-sm bg-white overflow-hidden rounded-3xl">
          <CardContent className="p-0">
            <div className="aspect-video w-full">
              <iframe
                className="w-full h-full"
                src={getYoutubeEmbedUrl(paymentSettings.guideVideoUrl)}
                title="Guide Video"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              ></iframe>
            </div>
            <div className="p-3 bg-gray-50/50">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest text-center">
                Guide: How to add funds & place order
              </p>
            </div>
          </CardContent>
        </Card>
      )}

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

      <div className="pt-0">
        <Dialog open={isAddFundsOpen} onOpenChange={(open) => {
          setIsAddFundsOpen(open);
          if (!open) resetAddFunds();
        }}>
        <DialogContent className="max-w-[90vw] sm:max-w-md rounded-3xl p-4 sm:p-6 overflow-y-auto max-h-[90vh]">
          <DialogHeader className="pb-2">
            <DialogTitle className="text-lg sm:text-xl font-bold">
              {paymentStep === "amount" ? "Add Funds to Wallet" : (paymentSettings?.qrAutoEnabled && paymentMethod === "manual" ? "Instant QR Verification" : "Complete Payment")}
            </DialogTitle>
            <DialogDescription className="text-xs font-medium text-gray-500">
              {paymentStep === "amount" 
                ? "Enter the amount you want to add to your wallet." 
                : "Scan the QR code to pay ₹" + amount + " instantly."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {paymentStep === "amount" ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">Enter Amount (₹)</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-gray-400">₹</span>
                    <Input 
                      type="number" 
                      min={minDeposit}
                      max={maxDeposit}
                      placeholder={`e.g. ${Math.max(minDeposit, 100)}`} 
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="rounded-2xl h-14 pl-8 text-xl font-bold border-gray-100 focus:border-primary transition-all"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-medium px-1">
                    <span className="text-gray-500">
                      Min: ₹{minDeposit.toLocaleString("en-IN")} • Max: ₹{maxDeposit.toLocaleString("en-IN")}
                    </span>
                    {!!amount && !isAmountInRange && (
                      <span className="text-red-600 font-semibold">
                        {numericAmount < minDeposit
                          ? `Min ₹${minDeposit}`
                          : `Max ₹${maxDeposit.toLocaleString("en-IN")}`}
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {[100, 200, 500, 1000].map((val) => (
                    <button
                      key={val}
                      onClick={() => setAmount(val.toString())}
                      className="py-2.5 rounded-xl border border-gray-100 text-xs font-bold hover:bg-primary/5 hover:border-primary/20 transition-all"
                    >
                      +₹{val}
                    </button>
                  ))}
                </div>

                <Button 
                  className="w-full h-14 rounded-2xl text-lg font-bold shadow-lg shadow-primary/20"
                  disabled={!isAmountInRange || isQrAutoLoading}
                  onClick={handleAmountSubmit}
                >
                  {isQrAutoLoading ? <RefreshCw className="w-5 h-5 animate-spin mr-2" /> : null}
                  {isQrAutoLoading ? "Initializing..." : "Pay Now"}
                  {!isQrAutoLoading && <ChevronRight className="w-5 h-5 ml-2" />}
                </Button>
              </div>
            ) : (
              <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
                {(() => {
                  const hasAutoGateways = !!(paymentSettings?.razorpayEnabled || paymentSettings?.phonepeEnabled || paymentSettings?.paytmEnabled);
                  const isInstantQrEnabled = paymentSettings?.instantQrEnabled !== false;
                  const isManualQrEnabled = paymentSettings?.manualQrEnabled !== false;

                  const availableMethods = [
                    ...(isInstantQrEnabled ? ["zero_utr"] : []),
                    ...(isManualQrEnabled ? ["manual"] : []),
                    ...(hasAutoGateways ? ["auto"] : [])
                  ];

                  let effectiveMethod = paymentMethod;
                  if (effectiveMethod === "zero_utr" && !isInstantQrEnabled) {
                    effectiveMethod = isManualQrEnabled ? "manual" : (hasAutoGateways ? "auto" : "manual");
                  } else if (effectiveMethod === "manual" && !isManualQrEnabled) {
                    effectiveMethod = isInstantQrEnabled ? "zero_utr" : (hasAutoGateways ? "auto" : "zero_utr");
                  } else if (effectiveMethod === "auto" && !hasAutoGateways) {
                    effectiveMethod = isInstantQrEnabled ? "zero_utr" : (isManualQrEnabled ? "manual" : "zero_utr");
                  }
                  
                  return (
                    <div className="space-y-4">
                      {/* Method Selector */}
                      {availableMethods.length > 1 && (
                        <div className="flex flex-wrap gap-2 mb-2">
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

                          {hasAutoGateways && (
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

                      {effectiveMethod === "zero_utr" && isInstantQrEnabled && user && Number(amount) > 0 && (
                        <InstantZeroUtrPayment
                          amount={Number(amount)}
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
                            resetAddFunds();
                          }}
                          onCancelOrSwitchManual={() => setPaymentMethod("manual")}
                        />
                      )}

                      {effectiveMethod === "auto" && hasAutoGateways && (
                        <div className="space-y-3">
                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest text-center">Payment Gateways</p>
                          <div className="flex flex-col gap-2">
                            {paymentSettings?.razorpayEnabled && (
                              <Button 
                                onClick={handleRazorpayPayment}
                                disabled={isRazorpayLoading}
                                className="w-full h-12 rounded-xl bg-[#3395FF] hover:bg-[#2085ee] text-white font-bold flex items-center justify-center gap-2"
                              >
                                {isRazorpayLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : "Pay with Razorpay"}
                              </Button>
                            )}
                            {paymentSettings?.phonepeEnabled && (
                              <Button 
                                onClick={handlePhonePePayment}
                                disabled={isPhonePeLoading}
                                className="w-full h-12 rounded-xl bg-[#5f259f] hover:bg-[#4d1d82] text-white font-bold flex items-center justify-center gap-2"
                              >
                                {isPhonePeLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : "Pay with PhonePe"}
                              </Button>
                            )}
                            {paymentSettings?.paytmEnabled && (
                              <Button 
                                onClick={handlePaytmPayment}
                                disabled={isPaytmLoading}
                                className="w-full h-12 rounded-xl bg-[#00b9f5] hover:bg-[#009cd0] text-white font-bold flex items-center justify-center gap-2"
                              >
                                {isPaytmLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : "Pay with Paytm"}
                              </Button>
                            )}
                          </div>
                        </div>
                      )}

                      {effectiveMethod === "manual" && isManualQrEnabled && paymentSettings?.upiId && (
                        <div className="space-y-4">
                          {paymentSettings?.qrAutoEnabled && (
                            <div className="flex flex-col items-center gap-2 p-3 bg-green-50 rounded-2xl border-2 border-green-100 mb-0 animate-in zoom-in duration-300">
                              <div className="flex items-center gap-2 text-green-700">
                                <Zap className="w-4 h-4 fill-green-500 text-green-500 animate-pulse" />
                                <span className="text-xs font-bold uppercase tracking-tight">Automatic Verification Active</span>
                              </div>
                              <p className="text-[9px] text-green-600 font-medium text-center">Our system will verify your UTR instantly!</p>
                            </div>
                          )}
                          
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
                                  size={150}
                                  level="H"
                                  includeMargin={true}
                                />
                              )}
                            </div>
                            
                            <div className="text-center relative z-10">
                              <p className="text-sm font-bold text-primary">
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

                          <div className="space-y-3">
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Enter 12-Digit UTR Number</label>
                              <Input 
                                placeholder="e.g. 418293021922" 
                                value={utr}
                                onChange={(e) => setUtr(e.target.value.replace(/\D/g, '').slice(0, 12))}
                                className="rounded-xl h-11 text-base font-mono font-bold tracking-widest text-center"
                                inputMode="numeric"
                              />
                            </div>

                            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100">
                              <p className="text-[10px] text-emerald-700 font-semibold text-center leading-tight">
                                ✨ Automatic Confirmation Active: Enter your 12-digit UTR from PhonePe, Paytm, GPay, or any UPI app. Funds are credited instantly!
                              </p>
                            </div>

                            <div className="pt-2 space-y-2">
                              <Button 
                                className="w-full h-12 rounded-xl text-base font-bold shadow-lg bg-emerald-600 hover:bg-emerald-700 text-white" 
                                onClick={handleAddFunds}
                                disabled={isUploading || !utr || utr.replace(/\D/g, '').length !== 12}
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
                              <button 
                                onClick={() => setPaymentStep("amount")}
                                className="w-full text-[10px] font-bold text-gray-400 uppercase hover:text-primary transition-colors py-1"
                              >
                                ← Go back and change amount
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
      </div>

      {(isAdmin || isPaymentAdmin || isAdminEmailAddress(user?.email)) && (
        <div className="space-y-2">
          <h2 className="text-sm font-bold text-gray-400 uppercase tracking-widest px-2">Admin Tools</h2>
          <Link to="/admin" className="block w-full">
            <Button 
              variant="ghost" 
              className="w-full justify-between h-14 rounded-2xl bg-white shadow-sm border-none px-4"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-100 rounded-xl">
                  <LayoutDashboard className="w-5 h-5 text-indigo-600" />
                </div>
                <span className="font-semibold">Admin Dashboard</span>
              </div>
              <ChevronRight className="w-5 h-5 text-gray-400" />
            </Button>
          </Link>
        </div>
      )}

      <div className="space-y-2">

        <h2 className="text-sm font-bold text-gray-400 uppercase tracking-widest px-2">Settings</h2>
        <div className="bg-white rounded-3xl shadow-sm overflow-hidden">
          {menuItems.map((item, index) => (
            <button
              key={item.label}
              onClick={item.onClick}
              className={`w-full flex items-center justify-between p-4 hover:bg-gray-50 transition-colors ${
                index !== menuItems.length - 1 ? "border-b border-gray-100" : ""
              }`}
            >
              <div className="flex items-center gap-3">
                <item.icon className={`w-6 h-6 ${item.color}`} />
                <span className="text-base font-semibold">{item.label}</span>
              </div>
              <div className="flex items-center gap-2">
                {item.value && <span className="text-base font-bold text-primary">{item.value}</span>}
                <ChevronRight className="w-6 h-6 text-gray-400" />
              </div>
            </button>
          ))}
        </div>
      </div>

      <Button 
        variant="ghost" 
        className="w-full text-red-500 hover:text-red-600 hover:bg-red-50 rounded-2xl h-14"
        onClick={handleLogout}
      >
        <LogOut className="w-5 h-5 mr-2" />
        Log Out
      </Button>

      <Dialog open={isReferralOpen} onOpenChange={setIsReferralOpen}>
        <DialogContent className="rounded-3xl max-w-md w-[95vw] max-h-[90vh] overflow-y-auto p-6 space-y-5">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold flex items-center gap-2">
              <Gift className="w-6 h-6 text-pink-500" />
              Refer & Earn
            </DialogTitle>
            <DialogDescription className="text-xs text-gray-600 leading-relaxed">
              Share your unique referral link with friends. When they sign up and make deposits, you earn{" "}
              <span className="inline-block whitespace-nowrap font-extrabold text-pink-600 bg-pink-50 px-1.5 py-0.5 rounded-md border border-pink-100">
                {referralCommissionPercent}% commission
              </span>{" "}
              instantly on every deposit!
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Your Referral Link</label>
              <div className="flex items-center gap-2">
                <Input 
                  readOnly 
                  value={`${window.location.origin}/?ref=${user?.uid || ''}`}
                  className="rounded-2xl bg-gray-50 text-xs font-mono select-all h-11"
                />
                <Button 
                  onClick={() => {
                    navigator.clipboard.writeText(`${window.location.origin}/?ref=${user?.uid || ''}`);
                    toast.success("Referral link copied to clipboard!");
                  }}
                  className="rounded-2xl shrink-0 h-11 px-4 bg-pink-500 hover:bg-pink-600 text-white font-bold"
                >
                  <Copy className="w-4 h-4 mr-1.5" />
                  Copy
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button 
                variant="outline"
                onClick={() => {
                  const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(`🚀 Join Pyare SMM Panel using my referral link and get started with best social media services: ${window.location.origin}/?ref=${user?.uid || ''}`)}`;
                  window.open(url, "_blank");
                }}
                className="rounded-2xl h-11 border-green-200 text-green-700 bg-green-50 hover:bg-green-100 font-bold text-xs"
              >
                <WhatsAppIcon className="w-4 h-4 mr-2" />
                WhatsApp
              </Button>
              <Button 
                variant="outline"
                onClick={() => {
                  const url = `https://t.me/share/url?url=${encodeURIComponent(`${window.location.origin}/?ref=${user?.uid || ''}`)}&text=${encodeURIComponent(`🚀 Join Pyare SMM Panel using my referral link and get started!`)}`;
                  window.open(url, "_blank");
                }}
                className="rounded-2xl h-11 border-blue-200 text-blue-700 bg-blue-50 hover:bg-blue-100 font-bold text-xs"
              >
                <Share2 className="w-4 h-4 mr-2" />
                Telegram
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="bg-pink-50 p-3 rounded-2xl border border-pink-100 text-center">
                <p className="text-[10px] text-pink-600 font-bold uppercase">Referrals</p>
                <p className="text-lg font-black text-pink-700 mt-0.5">{profile?.totalReferrals || 0}</p>
              </div>
              <div className="bg-purple-50 p-3 rounded-2xl border border-purple-100 text-center">
                <p className="text-[10px] text-purple-600 font-bold uppercase">Lifetime</p>
                <p className="text-lg font-black text-purple-700 mt-0.5">₹{Number(profile?.referralEarningsTotal || 0).toFixed(2)}</p>
              </div>
              <div className="bg-emerald-50 p-3 rounded-2xl border border-emerald-100 text-center">
                <p className="text-[10px] text-emerald-600 font-bold uppercase">Balance</p>
                <p className="text-lg font-black text-emerald-700 mt-0.5">₹{Number(profile?.referralBalance || 0).toFixed(2)}</p>
              </div>
            </div>

            <div className="pt-1">
              <Button 
                disabled={isTransferring || !profile?.referralBalance || profile?.referralBalance <= 0}
                onClick={async () => {
                  const amt = Number(profile?.referralBalance || 0);
                  if (amt <= 0 || !user?.uid) return;
                  setIsTransferring(true);
                  try {
                    const res = await axios.post(formatApiUrl("/api/referral/transfer"), {
                      userId: user.uid
                    });
                    if (res.data?.success) {
                      if (updateUserProfileLocal) {
                        updateUserProfileLocal({
                          balance: Number(res.data.balance ?? (Number(profile?.balance || 0) + amt)),
                          referralBalance: 0
                        });
                      }
                      await refreshUserProfile?.();
                      toast.success(`Transferred ₹${Number(res.data.transferredAmount ?? amt).toFixed(2)} to your main wallet balance!`);
                    } else {
                      toast.error(res.data?.error || "Failed to transfer balance");
                    }
                  } catch (e: any) {
                    toast.error(e.response?.data?.error || e.message || "Failed to transfer balance");
                  } finally {
                    setIsTransferring(false);
                  }
                }}
                className="w-full h-12 rounded-2xl bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white font-bold shadow-md shadow-pink-500/20"
              >
                {isTransferring ? "Transferring..." : `Transfer ₹${Number(profile?.referralBalance || 0).toFixed(2)} to Wallet`}
              </Button>
            </div>

            <div className="border-t border-gray-100 pt-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-pink-500" />
                  Withdraw to UPI ID / Phone Number
                </h4>
                <div className="flex items-center gap-1.5">
                  {referralMinWithdrawal > 0 && (
                    <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-100 px-2 py-0.5 rounded-lg">
                      Min ₹{referralMinWithdrawal}
                    </span>
                  )}
                  {Number(profile?.referralBalance || 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => setWithdrawAmount(String(Number(profile?.referralBalance || 0)))}
                      className="text-[11px] font-bold text-pink-600 hover:text-pink-700 bg-pink-50 px-2 py-0.5 rounded-lg"
                    >
                      Use Max (₹{Number(profile?.referralBalance || 0).toFixed(2)})
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Input 
                  type="number"
                  placeholder={referralMinWithdrawal > 0 ? `Amount (Min ₹${referralMinWithdrawal})` : "Amount (₹)"} 
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  className="rounded-2xl bg-gray-50 text-xs h-11"
                />
                <Input 
                  placeholder="UPI ID (name@upi) or Phone No." 
                  value={upiTarget}
                  onChange={(e) => setUpiTarget(e.target.value)}
                  className="rounded-2xl bg-gray-50 text-xs h-11"
                />
              </div>
              <Button 
                disabled={isSubmittingWd || !withdrawAmount || !upiTarget.trim()}
                onClick={handleRequestWithdrawal}
                className="w-full h-11 rounded-2xl bg-gray-900 hover:bg-black text-white font-bold text-xs shadow-sm"
              >
                {isSubmittingWd ? "Submitting Request..." : "Request UPI Withdrawal"}
              </Button>
            </div>

            <div className="border-t border-gray-100 pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                  <History className="w-4 h-4 text-purple-500" />
                  My Withdrawal History
                </h4>
                <button
                  type="button"
                  onClick={fetchReferralData}
                  disabled={loadingWithdrawals}
                  className="text-[11px] font-bold text-gray-500 hover:text-gray-800 flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingWithdrawals ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              </div>
              {loadingWithdrawals && userWithdrawals.length === 0 ? (
                <div className="text-center py-4 text-xs text-gray-400">Loading history...</div>
              ) : userWithdrawals.length === 0 ? (
                <div className="text-center py-4 text-xs text-gray-400 bg-gray-50 rounded-2xl border border-gray-100">
                  No withdrawal requests yet.
                </div>
              ) : (
                <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                  {userWithdrawals.map((wd: any) => {
                    const st = String(wd.status || "pending").toLowerCase();
                    return (
                      <div key={wd.id} className="p-3 rounded-2xl bg-gray-50 border border-gray-100 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-gray-900">₹{Number(wd.amount || 0).toFixed(2)}</span>
                            <span className="text-[11px] font-mono text-gray-600 truncate">{wd.upiTarget}</span>
                          </div>
                          <p className="text-[10px] text-gray-400 mt-0.5">
                            {new Date(wd.createdAt || Date.now()).toLocaleString()}
                          </p>
                        </div>
                        <span className={`shrink-0 inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase ${
                          st === "approved"
                            ? "bg-emerald-100 text-emerald-700"
                            : st === "rejected"
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-700"
                        }`}>
                          {st === "approved" ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              Success
                            </>
                          ) : st === "rejected" ? (
                            <>
                              <XCircle className="w-3 h-3" />
                              Rejected
                            </>
                          ) : (
                            <>
                              <Clock className="w-3 h-3" />
                              Pending
                            </>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

