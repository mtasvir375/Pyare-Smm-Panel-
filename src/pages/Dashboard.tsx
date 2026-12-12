import { useEffect, useState, useRef } from "react";
import { motion } from "motion/react";
import { CheckCircle, Clock, History, ExternalLink, RefreshCw, AlertCircle } from "lucide-react";
import CategoryIcon from "@/components/CategoryIcon";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { dbClient } from "@/lib/dbClient";
import { useAuth } from "@/context/AuthContext";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatApiUrl } from "@/lib/apiConfig";
import axios from "axios";
import { toast } from "sonner";

const ORDERS_PAGE_SIZE = 25;

export default function Dashboard() {
  const { user, userProfile, loading: authLoading, refreshUserProfile, updateUserProfileLocal } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [hasMoreOrders, setHasMoreOrders] = useState(false);
  const [loadingMoreOrders, setLoadingMoreOrders] = useState(false);
  const statusIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const lastCheckedRef = useRef<number>(0);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [viewMode, setViewMode] = useState<'orders' | 'payments'>('orders');
  const [userDeposits, setUserDeposits] = useState<any[]>([]);
  const [loadingDeposits, setLoadingDeposits] = useState(false);
  const [customCategoryLogoMap, setCustomCategoryLogoMap] = useState<Record<string, string>>({});

  useEffect(() => {
    const loadCatLogos = async () => {
      try {
        const { getCachedSettings } = await import("@/lib/cache");
        const s = await getCachedSettings(false);
        const list = Array.isArray(s?.customCategories) ? s.customCategories : [];
        const map: Record<string, string> = {};
        list.forEach((cat: any) => {
          if (cat?.name && cat?.iconUrl) {
            map[String(cat.name).trim().toLowerCase()] = cat.iconUrl;
          }
        });
        setCustomCategoryLogoMap(map);
      } catch (e) {}
    };
    loadCatLogos();
  }, []);

  const fetchUserDeposits = async () => {
    if (!user) return;
    
    const uidKey = `deposits_${user.uid}`;
    const emailKey = user.email ? `deposits_${user.email.toLowerCase()}` : null;
    let initialList: any[] = [];

    // 1. Instant 0ms load from localStorage/sessionStorage
    try {
      const cachedData = localStorage.getItem(uidKey) || sessionStorage.getItem(uidKey) ||
        (emailKey ? (localStorage.getItem(emailKey) || sessionStorage.getItem(emailKey)) : null);
      if (cachedData) {
        const parsed = JSON.parse(cachedData);
        if (Array.isArray(parsed) && parsed.length > 0) {
          initialList = parsed;
          setUserDeposits(initialList);
          setLoadingDeposits(false);
        }
      }
    } catch (e) {}

    // 2. 0ms Backup from userProfile.latestDeposits
    if (initialList.length === 0 && userProfile && Array.isArray((userProfile as any).latestDeposits) && (userProfile as any).latestDeposits.length > 0) {
      initialList = (userProfile as any).latestDeposits;
      setUserDeposits(initialList);
      setLoadingDeposits(false);
    }

    if (initialList.length === 0) {
      setLoadingDeposits(true);
    }

    try {
      // 3. Fetch full permanent user deposit history from API / Turso DB
      const freshApiDeposits = await dbClient.getUserDeposits(user.uid, user.email || undefined, 100);
      
      // Combine local cache, profile latestDeposits, and API response
      const combined = [
        ...freshApiDeposits,
        ...initialList,
        ...(Array.isArray((userProfile as any)?.latestDeposits) ? (userProfile as any).latestDeposits : [])
      ];

      // Deduplicate by unique deposit key
      const mergedMap = new Map<string, any>();
      combined.forEach((dep: any) => {
        if (!dep) return;
        const key = String(dep.id || dep.utr || dep.orderRef || dep.createdAt || dep.created_at || "");
        if (key && !mergedMap.has(key)) {
          mergedMap.set(key, dep);
        }
      });

      const dedupedList = Array.from(mergedMap.values());

      // STRICT DESCENDING SORT: Newest deposit ALWAYS at the very top!
      dedupedList.sort((a, b) => {
        const timeA = getTimestampMs(a.createdAt || a.created_at || a.verifiedAt || a.timestamp);
        const timeB = getTimestampMs(b.createdAt || b.created_at || b.verifiedAt || b.timestamp);
        return timeB - timeA;
      });

      setUserDeposits(dedupedList);

      // Save complete list to localStorage & sessionStorage
      try {
        const jsonStr = JSON.stringify(dedupedList);
        [uidKey, emailKey].filter(Boolean).forEach(k => {
          localStorage.setItem(k!, jsonStr);
          sessionStorage.setItem(k!, jsonStr);
        });
      } catch (e) {}
    } catch (e) {
      console.error("Error loading payment history:", e);
    } finally {
      setLoadingDeposits(false);
    }
  };

  useEffect(() => {
    if (viewMode === "payments" && user) {
      fetchUserDeposits();
    }
  }, [viewMode, user?.uid]);

  // Helper to parse dates/timestamps robustly in both ISO, Epoch, and DD/MM/YYYY formats
  const getTimestampMs = (val: any): number => {
    if (!val) return 0;
    if (typeof val === "number") return val;
    if (val instanceof Date) return val.getTime();
    
    // Firestore Timestamp
    if (typeof val.toDate === "function") {
      try {
        return val.toDate().getTime();
      } catch (e) {}
    }
    // Serialized Timestamp object ({ seconds, nanoseconds } or { _seconds, _nanoseconds })
    if (typeof val.seconds === "number") {
      return val.seconds * 1000 + Math.floor((val.nanoseconds || 0) / 1000000);
    }
    if (typeof val._seconds === "number") {
      return val._seconds * 1000 + Math.floor((val._nanoseconds || 0) / 1000000);
    }

    const str = String(val).trim();
    
    // Try parsing directly (ISO string, UTC format etc.)
    let parsed = Date.parse(str);
    if (!isNaN(parsed)) return parsed;

    // Handle DD/MM/YYYY or DD-MM-YYYY formats (e.g., "13/07/2026, 01:54:52" or "13-07-2026")
    const dmyRegex = /^(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})(?:,\s*(\d{1,2}):(\d{2}):(\d{2}))?/;
    const match = str.match(dmyRegex);
    if (match) {
      const day = parseInt(match[1], 10);
      const month = parseInt(match[2], 10) - 1; // 0-indexed
      const year = parseInt(match[3], 10);
      const hour = match[4] ? parseInt(match[4], 10) : 0;
      const min = match[5] ? parseInt(match[5], 10) : 0;
      const sec = match[6] ? parseInt(match[6], 10) : 0;
      const date = new Date(year, month, day, hour, min, sec);
      if (!isNaN(date.getTime())) return date.getTime();
    }

    return 0;
  };

  useEffect(() => {
    if (!user) return;

    let isMounted = true;
    
    const fetchOrders = async () => {
      try {
        const uidKey = `orders_${user.uid}`;
        const emailKey = user.email ? `orders_${user.email.toLowerCase()}` : null;
        
        // 1. Check Chrome Cache (localStorage & sessionStorage) for instant 0ms rendering
        let cachedData = localStorage.getItem(uidKey) || sessionStorage.getItem(uidKey);
        let cachedTime = Number(localStorage.getItem(`${uidKey}_time`) || sessionStorage.getItem(`${uidKey}_time`) || 0);
        if (!cachedData && emailKey) {
          cachedData = localStorage.getItem(emailKey) || sessionStorage.getItem(emailKey);
          cachedTime = Number(localStorage.getItem(`${emailKey}_time`) || sessionStorage.getItem(`${emailKey}_time`) || 0);
        }

        const parseOrdersList = (dataList: any[]): any[] => {
          const mergedMap = new Map();
          const uUid = user.uid;
          const uEmail = (user.email || "").trim().toLowerCase();

          if (Array.isArray(dataList)) {
            dataList.forEach(order => {
              if (!order) return;
              const orderUid = order.userId || order.user_id;
              const orderEmail = String(order.userEmail || order.user_email || "").trim().toLowerCase();
              
              const matchesUser = (orderUid && orderUid === uUid) || (uEmail && orderEmail && orderEmail === uEmail);
              if (!matchesUser) return;

              const pId = order.providerOrderId || order.provider_order_id;
              const isFailedAborted = order.status?.toLowerCase() === 'failed' && (!pId || pId === 'N/A');
              if (!isFailedAborted) {
                const key = String(order.id || pId || order.createdAt || order.created_at || "");
                if (key) {
                  mergedMap.set(key, order);
                }
              }
            });
          }

          const result = Array.from(mergedMap.values());
          result.sort((a, b) => {
            const timeA = getTimestampMs(a.createdAt || a.created_at);
            const timeB = getTimestampMs(b.createdAt || b.created_at);
            return timeB - timeA;
          });
          return result;
        };

        let initialOrders: any[] = [];
        if (cachedData) {
          try {
            const parsed = JSON.parse(cachedData);
            if (Array.isArray(parsed) && parsed.length > 0) {
              initialOrders = parseOrdersList(parsed).slice(0, ORDERS_PAGE_SIZE);
              if (isMounted && initialOrders.length > 0) {
                setOrders(initialOrders);
                setLoading(false);
              }
            }
          } catch (e) {
            cachedData = null;
          }
        }

        // 2. If browser cache is cleared, load immediately from userProfile
        if (initialOrders.length === 0 && userProfile && Array.isArray((userProfile as any).latestOrders) && (userProfile as any).latestOrders.length > 0) {
          initialOrders = parseOrdersList((userProfile as any).latestOrders).slice(0, ORDERS_PAGE_SIZE);
          if (isMounted && initialOrders.length > 0) {
            setOrders(initialOrders);
            setLoading(false);
          }
        }

        // 3. Fetch only latest 25 (+1 probe to detect View More) from Turso DB so quota is preserved
        try {
          const fetched = await dbClient.getUserOrders(user.uid, ORDERS_PAGE_SIZE + 1, user.email || undefined, 0);
          if (Array.isArray(fetched) && isMounted) {
            const moreAvailable = fetched.length > ORDERS_PAGE_SIZE;
            setHasMoreOrders(moreAvailable);

            // Include newly placed local orders from initialOrders if any not yet in fetched, but cap to latest 25
            const mergedLatest = parseOrdersList([...initialOrders.slice(0, 5), ...fetched]).slice(0, ORDERS_PAGE_SIZE);

            setOrders(mergedLatest);
            setLoading(false);

            // Keep browser cache capped at latest 25 orders so subsequent opens stay fast and bounded
            const jsonStr = JSON.stringify(mergedLatest);
            const nowStr = Date.now().toString();
            const keysToSave = [uidKey];
            if (emailKey) keysToSave.push(emailKey);

            keysToSave.forEach(k => {
              try {
                localStorage.setItem(k, jsonStr);
                localStorage.setItem(`${k}_time`, nowStr);
                sessionStorage.setItem(k, jsonStr);
                sessionStorage.setItem(`${k}_time`, nowStr);
              } catch (storageErr) {}
            });
          }
        } catch (serverErr) {
          console.warn("[DASHBOARD] Notice while fetching orders:", serverErr);
        }

      } catch (err) {
        console.error("[DASHBOARD] Error loading orders:", err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchOrders();

    return () => { isMounted = false; };
  }, [user, refreshTrigger]);

  const handleLoadMoreOrders = async () => {
    if (!user || loadingMoreOrders || !hasMoreOrders) return;
    setLoadingMoreOrders(true);
    try {
      const nextChunk = await dbClient.getUserOrders(user.uid, ORDERS_PAGE_SIZE + 1, user.email || undefined, orders.length);
      if (Array.isArray(nextChunk)) {
        const moreAvailable = nextChunk.length > ORDERS_PAGE_SIZE;
        setHasMoreOrders(moreAvailable);
        const trimmedNext = nextChunk.slice(0, ORDERS_PAGE_SIZE);

        setOrders((prev) => {
          const map = new Map<string, any>();
          [...prev, ...trimmedNext].forEach((order) => {
            if (!order) return;
            const pId = order.providerOrderId || order.provider_order_id;
            const key = String(order.id || pId || order.createdAt || order.created_at || "");
            if (key) map.set(key, order);
          });
          const merged = Array.from(map.values());
          merged.sort((a, b) => getTimestampMs(b.createdAt || b.created_at) - getTimestampMs(a.createdAt || a.created_at));
          return merged;
        });
      }
    } catch (err) {
      toast.error("Could not load older orders right now.");
    } finally {
      setLoadingMoreOrders(false);
    }
  };

  const persistOrdersCache = (list: any[]) => {
    if (!user || !Array.isArray(list)) return;
    const uidKey = `orders_${user.uid}`;
    const emailKey = user.email ? `orders_${user.email.toLowerCase()}` : null;
    const jsonStr = JSON.stringify(list.slice(0, ORDERS_PAGE_SIZE));
    const nowStr = Date.now().toString();
    [uidKey, emailKey].filter(Boolean).forEach((k) => {
      try {
        localStorage.setItem(k!, jsonStr);
        localStorage.setItem(`${k!}_time`, nowStr);
        sessionStorage.setItem(k!, jsonStr);
        sessionStorage.setItem(`${k!}_time`, nowStr);
      } catch (e) {}
    });
  };

  const checkOrdersStatus = async (force = false, targetOrdersList?: any[]) => {
    const sourceList = targetOrdersList || orders;
    if (checkingStatus) return;

    const now = Date.now();
    if (!force && lastCheckedRef.current && (now - lastCheckedRef.current < 10 * 1000)) {
      return;
    }

    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
    const ordersToProcess = sourceList
      .filter((order: any) => {
        const currentStatus = (order?.status || "").toLowerCase();
        const pOrderId = String(order?.providerOrderId || order?.provider_order_id || "").trim();
        const needsStatusSync =
          pOrderId &&
          !["pending", "n/a", "success", "sent_no_id"].includes(pOrderId.toLowerCase()) &&
          !["completed", "complete", "canceled", "cancelled", "refunded", "partial", "failed"].includes(currentStatus);
        const needsRefundSync =
          ["canceled", "cancelled", "refunded", "partial"].includes(currentStatus) &&
          !order?.balanceRefunded &&
          !order?.refundChecked &&
          Number(order?.totalPrice || order?.total_price || 0) > 0 &&
          getTimestampMs(order?.createdAt || order?.created_at) > sevenDaysAgo;
        return needsStatusSync || needsRefundSync;
      })
      .slice(0, 25);

    if (ordersToProcess.length === 0) {
      if (force) {
        setRefreshTrigger((prev) => prev + 1);
      }
      return;
    }

    setCheckingStatus(true);
    lastCheckedRef.current = now;
    try {
      const updates: Record<string, string> = {};
      const refundedOrders: Record<string, number> = {};
      let refundedTotal = 0;

      let syncedNewBalance: number | undefined = undefined;
      try {
        const batchRes = await axios.post(
          formatApiUrl("/api/sync-orders"),
          { orders: ordersToProcess, force },
          { timeout: 25000 }
        );
        if (batchRes.data?.success && batchRes.data?.updates) {
          Object.assign(updates, batchRes.data.updates);
          if (batchRes.data.refundedOrders) {
            Object.assign(refundedOrders, batchRes.data.refundedOrders);
          }
          if (Number(batchRes.data.refundedTotal || 0) > 0) {
            refundedTotal = Number(batchRes.data.refundedTotal);
          }
          if (batchRes.data.newBalance !== undefined) {
            syncedNewBalance = Number(batchRes.data.newBalance);
          }
        }
      } catch (batchErr) {
        // Fallback to single order sync calls sequentially if batch endpoint unavailable
        for (const order of ordersToProcess) {
          try {
            const res = await axios.post(
              formatApiUrl("/api/sync-order-status"),
              { orderId: order.id },
              { timeout: 10000 }
            );
            if (res.data?.success && res.data?.status) {
              updates[order.id] = res.data.status;
              if (Number(res.data.refundedAmount || 0) > 0) {
                refundedOrders[order.id] = Number(res.data.refundedAmount);
                refundedTotal = Number((refundedTotal + Number(res.data.refundedAmount)).toFixed(2));
              }
              if (res.data.newBalance !== undefined) {
                syncedNewBalance = Number(res.data.newBalance);
              }
            }
          } catch (e) {}
        }
      }

      if (Object.keys(updates).length > 0) {
        setOrders((prev) => {
          const base = prev.length > 0 ? prev : sourceList;
          const nextList = base.map((o: any) =>
            updates[o.id]
              ? {
                  ...o,
                  status: updates[o.id],
                  ...(refundedOrders[o.id] ? { balanceRefunded: true, refundedAmount: refundedOrders[o.id] } : {}),
                  updatedAt: new Date().toISOString()
                }
              : o
          );
          persistOrdersCache(nextList);
          return nextList;
        });

        if (refundedTotal > 0) {
          if (syncedNewBalance !== undefined && updateUserProfileLocal) {
            updateUserProfileLocal({ balance: syncedNewBalance });
          }
          refreshUserProfile().catch(() => {});
          toast.success(`Order canceled/partial — ₹${refundedTotal.toFixed(2)} aapke wallet me wapas aa gaya!`);
        }
      } else if (force && user) {
        const fresh = await dbClient.getUserOrders(user.uid, ORDERS_PAGE_SIZE + 1, user.email || undefined, 0);
        if (Array.isArray(fresh) && fresh.length > 0) {
          setHasMoreOrders(fresh.length > ORDERS_PAGE_SIZE);
          const page = fresh.slice(0, ORDERS_PAGE_SIZE);
          setOrders(page);
          persistOrdersCache(page);
        }
      }
    } catch (error) {
      console.error("Error in checkOrdersStatus:", error);
    } finally {
      setCheckingStatus(false);
    }
  };

  // Poll ONLY active (non-terminal) orders every 30s while user is viewing Orders tab
  useEffect(() => {
    if (statusIntervalRef.current) {
      clearInterval(statusIntervalRef.current);
      statusIntervalRef.current = null;
    }
    if (!user || viewMode !== "orders") return;

    const hasActiveOrders = orders.some((o: any) => {
      const st = (o?.status || "").toLowerCase();
      const pId = String(o?.providerOrderId || o?.provider_order_id || "").trim();
      return (
        pId &&
        !["pending", "n/a", "success", "sent_no_id"].includes(pId.toLowerCase()) &&
        !["completed", "complete", "canceled", "cancelled", "refunded", "partial", "failed"].includes(st)
      );
    });

    if (!hasActiveOrders) return;

    statusIntervalRef.current = setInterval(() => {
      if (typeof document !== "undefined" && (document.hidden || document.visibilityState === "hidden")) return;
      checkOrdersStatus(false);
    }, 30000);

    return () => {
      if (statusIntervalRef.current) {
        clearInterval(statusIntervalRef.current);
        statusIntervalRef.current = null;
      }
    };
  }, [user, viewMode, orders]);

  if (authLoading) {
    return (
      <div className="w-full max-w-xl mx-auto py-20 flex flex-col items-center justify-center space-y-4">
        <RefreshCw className="w-10 h-10 text-primary animate-spin" />
        <p className="text-gray-500 font-medium">Loading your orders...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="text-center py-20">
        <p className="text-gray-500">Please log in to view your dashboard.</p>
      </div>
    );
  }

  const formatErrorMessage = (err: any): string => {
    if (!err) return "Unknown error";
    if (typeof err === "string") return err;
    if (typeof err === "object") {
      if (err.message && typeof err.message === "string") return err.message;
      if (err.error && typeof err.error === "string") return err.error;
      if (err.msg && typeof err.msg === "string") return err.msg;
      
      const keys = ["message", "error", "msg", "errors", "detail", "err"];
      for (const k of keys) {
        if (err[k]) {
          if (typeof err[k] === "string") return err[k];
        }
      }
      
      try {
        return JSON.stringify(err);
      } catch {
        return "[Object]";
      }
    }
    return String(err);
  };

  const getStatusBadge = (status: string) => {
    const norm = (status || "").trim().toLowerCase();
    switch (norm) {
      case 'completed':
      case 'complete':
      case 'approved':
        return <Badge className="bg-emerald-100 text-emerald-700 border-none font-bold text-[10px]">Completed</Badge>;
      case 'processing':
      case 'prosess':
        return <Badge className="bg-blue-100 text-blue-700 border-none font-bold text-[10px]">Processing</Badge>;
      case 'in progress':
      case 'inprogress':
      case 'in_progress':
      case 'active':
        return <Badge className="bg-indigo-100 text-indigo-700 border-none font-bold text-[10px]">In Progress</Badge>;
      case 'pending':
      case 'awaiting':
      case 'queued':
        return <Badge className="bg-amber-100 text-amber-700 border-none font-bold text-[10px]">Pending</Badge>;
      case 'partial':
        return <Badge className="bg-orange-100 text-orange-700 border-none font-bold text-[10px]">Partial</Badge>;
      case 'canceled':
      case 'cancelled':
        return <Badge className="bg-red-100 text-red-700 border-none font-bold text-[10px]">Canceled</Badge>;
      case 'failed':
      case 'error':
        return <Badge className="bg-red-600 text-white border-none font-bold text-[10px]">Failed</Badge>;
      case 'refunded':
      case 'refund':
        return <Badge className="bg-slate-100 text-slate-700 border-none font-bold text-[10px]">Refunded</Badge>;
      default:
        return (
          <Badge className="bg-amber-100 text-amber-700 border-none font-bold text-[10px]">
            {status ? status.trim() : 'Pending'}
          </Badge>
        );
    }
  };

  const renderContent = () => {
    if (viewMode === 'payments') {
      return (
        <div className="space-y-4">
          {loadingDeposits ? (
            [1, 2, 3].map((i) => (
              <Card key={i} className="overflow-hidden border-none shadow-sm">
                <CardContent className="p-4 space-y-4">
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </CardContent>
              </Card>
            ))
          ) : userDeposits.length > 0 ? (
            userDeposits.map((deposit) => {
              const amount = deposit.amount || 0;
              const status = (deposit.status || 'pending').toLowerCase();
              const utr = deposit.utr || deposit.orderRef || deposit.id || 'N/A';
              const dateStr = deposit.createdAt || deposit.verifiedAt || deposit.created_at || new Date().toISOString();
              
              return (
                <motion.div
                  key={deposit.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <Card className="overflow-hidden border-none shadow-sm bg-white">
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center shrink-0 font-bold text-lg">
                            ₹
                          </div>
                          <div className="min-w-0 py-0.5">
                            <h3 className="font-bold text-sm text-gray-900">Wallet Deposit: ₹{amount}</h3>
                            <p className="text-[11px] text-gray-500 font-mono mt-0.5">
                              UTR / ID: <span className="font-bold text-gray-800">{utr}</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {status === 'approved' || status === 'completed' ? (
                            <Badge className="bg-emerald-100 text-emerald-700 border-none font-bold text-[10px]">Success</Badge>
                          ) : status === 'cancelled' || status === 'rejected' ? (
                            <Badge className="bg-rose-100 text-rose-700 border-none font-bold text-[10px]">Cancelled</Badge>
                          ) : (
                            <Badge className="bg-amber-100 text-amber-700 border-none font-bold text-[10px]">Pending</Badge>
                          )}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-400">
                        <span>Date: {new Date(dateStr).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
                        <span className="capitalize font-medium text-gray-600">{deposit.provider || deposit.gateway || deposit.paymentMethod || 'UPI / Manual'}</span>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })
          ) : (
            <Card className="border-none shadow-sm bg-white p-8 text-center space-y-3">
              <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <History className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-gray-900 text-base">No Payment History Yet</h3>
              <p className="text-xs text-gray-500 max-w-sm mx-auto">
                When you add funds to your wallet via UPI, QR code, or gateway, your permanent payment history will appear here with 12-digit UTR IDs.
              </p>
            </Card>
          )}
        </div>
      );
    }

    if (loading) {
      return (
        <div className="space-y-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i} className="overflow-hidden border-none shadow-sm">
              <CardContent className="p-4 space-y-4">
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-2 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      );
    }

    if (orders.length === 0) {
      return (
        <div className="text-center py-20 bg-white rounded-3xl border-2 border-dashed border-gray-200">
          <History className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <h3 className="font-bold text-gray-900">No orders yet</h3>
          <p className="text-gray-500 text-sm max-w-xs mx-auto mt-2">
            Start growing your social media by placing your first order.
          </p>
          <Link to="/courses">
            <Button className="mt-6 rounded-full px-8">Browse Services</Button>
          </Link>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {orders.map((order) => (
          <motion.div
            key={order.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <Card className="overflow-hidden border-none shadow-sm bg-white">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-10 h-10 bg-gray-50 rounded-xl flex items-center justify-center shrink-0">
                      <CategoryIcon 
                        category={order.category} 
                        iconUrl={order.iconUrl || order.icon_url || customCategoryLogoMap[String(order.category || "").trim().toLowerCase()]}
                        className="w-5 h-5" 
                      />
                    </div>
                    <div className="min-w-0 py-1">
                      <h3 className="font-bold text-sm line-clamp-2 leading-tight">{order.title}</h3>
                      <p className="text-[10px] text-gray-400 font-medium">{order.category || 'Other'}</p>
                    </div>
                  </div>
                  
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {getStatusBadge(order.status)}
                    {order.balanceRefunded && Number(order.refundedAmount || 0) > 0 && (
                      <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-100">
                        +₹{Number(order.refundedAmount).toFixed(2)} Refunded
                      </span>
                    )}
                  </div>
                </div>
                
                <div className="grid grid-cols-3 gap-2 text-[10px]">
                  <div className="space-y-1">
                    <p className="text-gray-400 uppercase font-bold">Order ID</p>
                    <p className="font-mono font-bold text-gray-900 bg-gray-100/80 px-1.5 py-0.5 rounded border border-gray-150 inline-block">
                      {order.providerOrderId && order.providerOrderId !== 'PENDING' ? `#${order.providerOrderId}` : (order.provider_order_id && order.provider_order_id !== 'PENDING' ? `#${order.provider_order_id}` : (order.status?.toLowerCase() === 'failed' ? 'N/A' : 'Processing'))}
                    </p>
                  </div>
                  <div className="space-y-1 text-center">
                    <p className="text-gray-400 uppercase font-bold">Order Details</p>
                    <p className="font-medium">
                      Qty: {order.quantity} | ₹{(() => {
                        const stLower = String(order.status || "").toLowerCase();
                        const rawPrice = Number(order.totalPrice || order.total_price || 0);
                        if (["canceled", "cancelled", "refunded"].includes(stLower)) return 0;
                        if (stLower === "partial" && Number(order.refundedAmount || 0) > 0) {
                          return Math.max(0, Number((rawPrice - Number(order.refundedAmount)).toFixed(2)));
                        }
                        return rawPrice;
                      })()}
                    </p>
                  </div>
                  <div className="space-y-1 text-right">
                    <p className="text-gray-400 uppercase font-bold">Date & Time</p>
                    <p className="font-medium">{new Date(order.createdAt || order.created_at).toLocaleString()}</p>
                  </div>
                </div>

                <div className="p-2 bg-gray-50 rounded-lg border border-gray-100">
                  <p className="text-[9px] font-bold text-gray-400 uppercase mb-1">Target Link</p>
                  {(() => {
                    const linkVal = String(order.targetLink || order.target_link || "").trim();
                    const isUrl = linkVal.startsWith("http://") || linkVal.startsWith("https://");
                    if (isUrl) {
                      return (
                        <a href={linkVal} target="_blank" rel="noreferrer" className="text-[10px] text-primary hover:underline break-all flex items-center gap-1">
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          {linkVal}
                        </a>
                      );
                    }
                    return (
                      <p className="text-[10px] text-gray-800 font-medium break-all select-all">
                        {linkVal}
                      </p>
                    );
                  })()}
                </div>

                {order.status?.toLowerCase() === 'failed' && (
                  <div className="p-2 bg-red-50 text-red-600 rounded-lg text-[10px] font-bold border border-red-100 flex flex-col gap-1 animate-in fade-in">
                    <div className="flex items-center gap-1.5">
                      <AlertCircle className="w-3 h-3" />
                      ORDER REJECTED
                    </div>
                    <p className="text-[9px] opacity-80 pl-4">{formatErrorMessage(order.error) || "Check target link or contact support."}</p>
                  </div>
                )}

                {(order.status || "").toLowerCase() === 'pending' && !order.providerOrderId && !order.provider_order_id && (
                  <p className="text-[10px] text-orange-600 bg-orange-50 p-2 rounded-lg font-medium">
                    Order is pending. We are trying to connect to the provider. If it stays pending, please contact support.
                  </p>
                )}
              </CardContent>
            </Card>
          </motion.div>
        ))}

        {hasMoreOrders && (
          <div className="pt-2 flex justify-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleLoadMoreOrders}
              disabled={loadingMoreOrders}
              className="rounded-xl px-5 py-2 text-xs font-bold border-gray-200 bg-white hover:bg-gray-50 text-gray-700 shadow-sm"
            >
              {loadingMoreOrders ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  Loading...
                </>
              ) : (
                "View More"
              )}
            </Button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full max-w-xl mx-auto space-y-6">
      {/* Header with Title and Refresh Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            {viewMode === 'orders' ? 'My Service Orders' : 'Payment History'}
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            {viewMode === 'orders' ? `Showing latest ${orders.length} service orders` : `Permanent records of your wallet deposits & payments`}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="bg-gray-100 p-1 rounded-xl flex items-center gap-1">
            <button
              onClick={() => setViewMode('orders')}
              className={cn("px-3 py-1.5 rounded-lg text-xs font-bold transition-all", viewMode === 'orders' ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-900")}
            >
              Orders
            </button>
            <button
              onClick={() => setViewMode('payments')}
              className={cn("px-3 py-1.5 rounded-lg text-xs font-bold transition-all", viewMode === 'payments' ? "bg-white text-emerald-700 shadow-sm" : "text-gray-500 hover:text-gray-900")}
            >
              View Payment History
            </button>
          </div>

          <Button 
            variant="ghost" 
            size="sm" 
            className="text-xs font-bold text-gray-500 hover:text-primary rounded-xl"
            onClick={() => {
              if (viewMode === 'orders') checkOrdersStatus(true);
              else fetchUserDeposits();
            }}
            disabled={checkingStatus || loadingDeposits}
          >
            <RefreshCw className={cn("w-3 h-3 mr-1.5", (checkingStatus || loadingDeposits) && "animate-spin")} />
            {checkingStatus || loadingDeposits ? "Refreshing..." : "Refresh"}
          </Button>
        </div>
      </div>

      {/* MAIN CONTENT AREA */}
      <div className="space-y-4">
        {renderContent()}
      </div>
    </div>
  );
}

