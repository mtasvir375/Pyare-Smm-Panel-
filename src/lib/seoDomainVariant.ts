export function isDotComOrigin(origin?: string): boolean {
  return String(origin || "").toLowerCase().includes("pyaresmmpanel.com");
}

function hashSlug(slug: string): number {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const COM_TITLE_SUFFIXES = [
  "Wholesale Reseller Rates",
  "Direct Creator Portal",
  "Instant UPI Panel India",
  "Bulk Agency Pricing",
  "Fast Safe Growth Hub"
];

const COM_H1_ANGLES = [
  (kw: string) => `${kw} — Direct Wholesale Order Guide (PyareSMMPanel.com)`,
  (kw: string) => `Order ${kw} Fast at Reseller Rates on PyareSMMPanel.com`,
  (kw: string) => `${kw} for Indian Creators & Agencies | PyareSMMPanel.com`,
  (kw: string) => `Safe & Automated ${kw} with Instant UPI — PyareSMMPanel.com`,
  (kw: string) => `Affordable ${kw} Package Details | PyareSMMPanel.com`
];

const COM_DESC_TEMPLATES = [
  (kw: string, cat: string) =>
    `${kw} on PyareSMMPanel.com. Direct reseller ${cat} rates, password-free public link orders, and instant UPI QR top-ups.`,
  (kw: string, cat: string) =>
    `Order ${kw} on PyareSMMPanel.com. Transparent INR ${cat} pricing, live tracking, refill support, and auto-refund protection.`,
  (kw: string, cat: string) =>
    `Compare ${kw} plans on PyareSMMPanel.com for Indian ${cat} creators — fast start times, refill options, and instant UPI.`,
  (kw: string, cat: string) =>
    `Start ${kw} in under a minute on PyareSMMPanel.com. No password needed, wholesale ${cat} rates, and auto QR verification.`
];

function truncateClean(text: string, maxLen: number): string {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(" ");
  const cut = lastSpace > Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced;
  return cut
    .replace(/[\s,|–—\-:;(]+$/, "")
    .replace(/\s+\b(at|and|for|with|on|to|of|in|by|or|the|a|an)$/i, "")
    .trim();
}

export function applyDomainSeoVariant<T extends Record<string, any>>(page: T, origin?: string): T {
  if (!page || !isDotComOrigin(origin) || page.category === "Road Roller" || page.preserveTitle) {
    return page;
  }

  const slug = String(page.slug || "");
  const h = hashSlug(slug);
  const kw = String(page.mainKeyword || "SMM Services").trim();
  const secKw = String(page.secondaryKeyword || `${page.category || "Social Media"} growth`).trim();
  const cat = String(page.category || "Social Media").trim();

  const suffix = COM_TITLE_SUFFIXES[h % COM_TITLE_SUFFIXES.length];
  const kwHasBrand = kw.toLowerCase().includes("pyaresmmpanel");
  const title = kwHasBrand
    ? `${truncateClean(kw, 48)} | ${suffix}`
    : `${truncateClean(kw, 36)} | ${suffix} – PyareSMMPanel.com`.length <= 68
      ? `${truncateClean(kw, 36)} | ${suffix} – PyareSMMPanel.com`
      : `${truncateClean(kw, 44)} | PyareSMMPanel.com`;

  const metaDesc = truncateClean(
    COM_DESC_TEMPLATES[h % COM_DESC_TEMPLATES.length](kw, cat),
    158
  );
  const h1 = COM_H1_ANGLES[h % COM_H1_ANGLES.length](kw);

  const introVariations = [
    `PyareSMMPanel.com par ${kw} ab seedha wholesale creator aur reseller rate par uplabdh hai. Chahe aap ${cat} influencer hon ya agency client handle karte hon, bina password diye sirf public link se turant order lagayein.`,
    `Looking to manage ${kw} with predictable INR pricing? PyareSMMPanel.com connects ${cat} marketers, brands, and resellers directly to automated fulfillment with live order tracking and instant UPI QR balance loading.`,
    `Agar aap ${secKw} ke liye bharosemand .com portal dhoondh rahe hain, to PyareSMMPanel.com par ${kw} fastest start window, transparent minimum limits aur auto-refund safety ke saath milta hai.`
  ];

  const section1Variations = [
    {
      title: `How ${kw} Works on PyareSMMPanel.com`,
      text: `Sabse pehle ${cat} category select karein, apna exact package choose karein, aur public profile ya post link paste karein. Quantity enter karte hi live INR charge dikh jata hai, aur order submit hote hi processing automatically queue ho jati hai.`
    },
    {
      title: `Why Resellers & Creators Choose ${kw} Here`,
      text: `PyareSMMPanel.com focuses on clean bulk workflows for ${secKw}: clear service descriptions, real-time status updates, automatic margin-aligned rates, and zero account password requests for every ${cat} order.`
    },
    {
      title: `Pricing & Safety Checklist for ${kw}`,
      text: `Order se pehle hamesha confirm karein ki aapka ${cat} account public mode mein ho. PyareSMMPanel.com par ${kw} ke saath cancellation auto-refund aur eligible services par refill button milta hai.`
    }
  ];

  const section2Variations = [
    {
      title: `Instant UPI QR Deposits & Order Tracking`,
      text: `Wallet top-up ke liye PhonePe, Paytm, Google Pay ya FamPay QR scan karein. Payment verify hote hi INR balance update ho jata hai aur aap Orders dashboard se har ${kw} order ki live progress track kar sakte hain.`
    },
    {
      title: `Fast Fulfillment Tips for ${cat} Campaigns`,
      text: `Best results ke liye ${kw} ko regular content posting ke saath pair karein aur duplicate pending orders avoid karein. PyareSMMPanel.com har ${cat} link ko securely process karta hai bina private credentials maange.`
    }
  ];

  const s1 = section1Variations[h % section1Variations.length];
  const s2 = section2Variations[(h >> 2) % section2Variations.length];

  const faq = [
    {
      q: `PyareSMMPanel.com par ${kw} ka order kaise lagayein?`,
      a: `Free login karein, UPI QR se INR balance add karein, ${cat} service chunein, apna public link aur quantity dalein, aur Place Order dabayein.`
    },
    {
      q: `Kya ${kw} ke liye ${cat} password zaroori hai?`,
      a: `Bilkul nahi. PyareSMMPanel.com sirf public link par kaam karta hai — kabhi bhi password ya OTP nahi manga jata.`
    },
    {
      q: `Kya ${kw} order cancel hone par paisa wapas milta hai?`,
      a: `Haan. Agar koi order server se cancel ya partial hota hai, to remaining amount automatically aapke wallet mein refund ho jata hai.`
    },
    {
      q: `PyareSMMPanel.com ka kaunsa payment option sabse tez hai?`,
      a: `24/7 UPI QR (PhonePe, Paytm, Google Pay aur FamPay) sabse fast hai — verify hote hi wallet balance turant update ho jata hai.`
    }
  ];

  return {
    ...page,
    title,
    metaDesc,
    h1,
    introText: introVariations[h % introVariations.length],
    section1_title: s1.title,
    section1_text: s1.text,
    section2_title: s2.title,
    section2_text: s2.text,
    faq
  };
}
