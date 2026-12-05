const MAX_HOMEPAGE_CONFIG_BYTES = 100 * 1024;

const DEFAULT_HOMEPAGE_CONFIG = {
  version: 1,
  sections: {
    hero: true, stats: true, marquee: true, accountTypes: true, howItWorks: true,
    guide: true, useCases: true, paymentLinks: true, paymentMethods: true,
    features: true, team: true, integrations: true, app: true, comparison: true,
    pricing: true, faq: true, cta: true, footer: true
  },
  nav: { demoLabel: "ডেমো", loginLabel: "লগইন", signupLabel: "শুরু করুন" },
  hero: {
    eyebrow: "৭৫০+ ব্যবসা ব্যবহার করছে",
    title: "আপনার নিজের bKash, Nagad নাম্বারেই টাকা আসুক — ভেরিফিকেশন আমরা করি।",
    description: "কাস্টমার personal, agent বা merchant যেকোনো নাম্বারে পাঠাক, OLPAY amount, session আর duplicate TrxID মিলিয়ে অর্ডার অটো কনফার্ম করে। Screenshot দেখে ম্যানুয়াল চেক করার দরকার নেই।",
    note: "কার্ড লাগবে না · সেটআপ সহায়তা ফ্রি · Per-transaction ফি নেই",
    primaryLabel: "ফ্রি অ্যাকাউন্ট খুলুন", primaryLink: "/auth.html#register",
    secondaryLabel: "লাইভ ডেমো দেখুন", secondaryLink: "/pay/?demo=1"
  },
  stats: [
    { value: "১,৮৪,০০০+", label: "ভেরিফাইড পেমেন্ট", liveKey: "total_transactions" },
    { value: "৳৭.২কোটি+", label: "লেনদেনের পরিমাণ", liveKey: "total_revenue" },
    { value: "৭৫০+", label: "সক্রিয় ব্যবসা", liveKey: "total_merchants" },
    { value: "৯৯.৫%+", label: "আপটাইম টার্গেট" }
  ],
  paymentMethods: [
    { name: "bKash", text: "গাইডেড চেকআউট ফ্লো দিয়ে bKash পেমেন্ট নিন, অর্ডার আপডেট হওয়ার আগে ট্রানজেকশন ভেরিফাই হয়।" },
    { name: "Nagad", text: "কাস্টমারের পরিচিত Nagad অপশন দিন, ব্যাকএন্ডে কনফার্মেশন ফ্লো স্ট্রাকচার্ড রাখুন।" },
    { name: "Rocket", text: "একটা মাত্র ওয়ালেটের উপর নির্ভর না করে আরও স্থানীয় পেমেন্ট অপশন দিন।" },
    { name: "Upay", text: "Personal, agent ও merchant — তিন ধরনের নাম্বারেই Upay পেমেন্ট ভেরিফাই করা যায়।" }
  ],
  integrations: ["WordPress / WooCommerce", "Laravel SDK", "PHP Library", "WHMCS Module", "Perfex CRM Plugin", "SMM Panel Module", "REST API", "Webhook"],
  faq: [
    { question: "Personal, agent, merchant — কোন নাম্বার সাপোর্ট করে?", answer: "তিনটাই সাপোর্ট করে। কাস্টমার আপনার bKash, Nagad, Rocket বা Upay-এর personal, agent অথবা merchant নাম্বারে টাকা পাঠাতে পারে — OLPAY amount ও session মিলিয়ে ভেরিফাই করে।" },
    { question: "Merchant account ছাড়া কি পেমেন্ট নেওয়া যায়?", answer: "হ্যাঁ। অফিসিয়াল merchant account না থাকলেও personal বা agent নাম্বারে অটোমেশন চালানো যায়।" },
    { question: "OLPAY কি SSLCommerz বা aamarPay-এর মতো payment gateway?", answer: "না। OLPAY আপনার নিজের নাম্বারে আসা পেমেন্ট ভেরিফাই করে ওয়ার্কফ্লো এগিয়ে দেয়।" },
    { question: "কোন প্ল্যাটফর্মে ইন্টিগ্রেট করা যায়?", answer: "REST API, WordPress/WooCommerce, Laravel, PHP, WHMCS, Perfex CRM, SMM panel মডিউল এবং webhook দিয়ে যেকোনো কাস্টম সিস্টেমে।" },
    { question: "টিম কি একসাথে ড্যাশবোর্ড ব্যবহার করতে পারে?", answer: "হ্যাঁ, একাধিক ইউজার অ্যাক্সেস এবং একাধিক ডিভাইস থেকে ট্রানজেকশন মনিটর করা যায়।" },
    { question: "প্রাইসিং কোথায় দেখব?", answer: "এই পেজের প্রাইসিং সেকশনে মাসিক প্ল্যান দেখা যাবে। সেটআপ সাহায্য ফ্রি।" }
  ],
  footer: {
    description: "Personal, agent ও merchant নাম্বার পেমেন্ট অটোমেশন — বাংলাদেশের জন্য।",
    email: "hello@olpay.example",
    copyright: "© ২০২৬ OLPAY। সর্বস্বত্ব সংরক্ষিত।",
    links: [
      { label: "কীভাবে কাজ করে", href: "#how" }, { label: "পেমেন্ট মেথড", href: "#methods" },
      { label: "প্রাইসিং", href: "#pricing" }, { label: "FAQ", href: "#faq" },
      { label: "API ডকুমেন্টেশন", href: "/docs.html" }, { label: "যোগাযোগ", href: "/contact.html" }
    ]
  },
  app: {
    title: "OLPAY SMS Verifier — মোবাইল থেকেই স্বয়ংক্রিয় পেমেন্ট ভেরিফিকেশন",
    description: "আপনার ফোনে আসা bKash, Nagad, Rocket, Upay ও Pocket-এর পেমেন্ট SMS নিজে নিজেই পড়ে সার্ভারে ম্যাচ করায়।"
  },
  content: {
    accountTypes: { eyebrow: "অ্যাকাউন্ট টাইপ", heading: "Personal, Agent ও Merchant — তিন ধরনের নাম্বারেই", body: "প্রচলিত payment gateway কাস্টমারের checkout প্রসেস করে এবং merchant settlement আর্কিটেকচার লাগে। OLPAY আলাদাভাবে কাজ করে — কাস্টমার সরাসরি আপনার bKash, Nagad, Rocket বা Upay-এর personal, agent অথবা merchant নাম্বারে টাকা পাঠায়, আর সিস্টেম amount ও session মিলিয়ে অর্ডার ভেরিফাই করে।" },
    howItWorks: { eyebrow: "কীভাবে কাজ করে", heading: "কাস্টমারের পেমেন্ট থেকে অর্ডার কনফার্ম — ৫ ধাপে" },
    guide: { eyebrow: "টুল বাছাইয়ের সময় যা দেখবেন", heading: "শুধু মেথড লিস্ট নয় — এই ৮টা বিষয়ও মেলান" },
    useCases: { eyebrow: "কাদের জন্য", heading: "যারা personal বা agent নাম্বারে টাকা নেন, কিন্তু ম্যানুয়াল চেকিং চালাতে চান না" },
    paymentLinks: { eyebrow: "Custom Payment Link", heading: "ওয়েবসাইট ছাড়াই যেকোনো প্রোডাক্টের জন্য পেমেন্ট নিন" },
    paymentMethods: { eyebrow: "পেমেন্ট মেথড", heading: "এক ওয়ার্কফ্লোতে bKash থেকে Upay", body: "Personal, agent বা merchant নাম্বারে টাকা নিন — ভেরিফিকেশন থাকে একই জায়গায়।" },
    features: { eyebrow: "ফিচার", heading: "ফ্রড আটকাতে যা যা লাগে, সবই আছে" },
    team: { eyebrow: "টিম ও ডিভাইস ম্যানেজমেন্ট", heading: "একটা ড্যাশবোর্ড থেকেই পুরো টিমের ট্রানজেকশন মনিটর করুন" },
    integrations: { eyebrow: "ইন্টিগ্রেশন", heading: "প্লাগইন, মডিউল ও API দিয়ে দ্রুত সেটআপ", body: "রেডিমেড টুল দিয়ে প্রচলিত প্ল্যাটফর্মে বসিয়ে নিন, অথবা সরাসরি API দিয়ে কাস্টম ইন্টিগ্রেশন করুন।" },
    comparison: { eyebrow: "পেমেন্ট গাইড", heading: "Gateway ও Automation — আলাদা জিনিস" },
    pricing: { eyebrow: "প্রাইসিং", heading: "সহজ, স্বচ্ছ প্রাইসিং" },
    faq: { eyebrow: "প্রশ্নোত্তর", heading: "প্রায় জিজ্ঞাসিত প্রশ্ন" },
    cta: { heading: "আজই OLPAY দিয়ে ম্যানুয়াল চেকিং বন্ধ করুন", body: "৫ মিনিটে অ্যাকাউন্ট সেটআপ করে প্রথম পেমেন্ট লিংক তৈরি করুন।", label: "ফ্রি শুরু করুন", link: "/auth.html#register" }
  }
};

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function merge(base, value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return clone(base);
  const result = clone(base);
  for (const [key, val] of Object.entries(value)) {
    if (val && typeof val === "object" && !Array.isArray(val) && result[key] && typeof result[key] === "object" && !Array.isArray(result[key])) result[key] = merge(result[key], val);
    else if (typeof val === "string" || typeof val === "boolean" || Array.isArray(val)) result[key] = val;
  }
  return result;
}
function validateHomepageConfig(value) {
  if (typeof value === "string") {
    if (Buffer.byteLength(value, "utf8") > MAX_HOMEPAGE_CONFIG_BYTES) throw new Error("Homepage configuration is too large.");
    value = JSON.parse(value);
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Homepage configuration must be an object.");
  const normalized = merge(DEFAULT_HOMEPAGE_CONFIG, value);
  if (!Array.isArray(normalized.faq) || normalized.faq.length > 50 || !Array.isArray(normalized.paymentMethods) || normalized.paymentMethods.length > 20) throw new Error("Homepage lists are invalid.");
  if (JSON.stringify(normalized).length > MAX_HOMEPAGE_CONFIG_BYTES) throw new Error("Homepage configuration is too large.");
  return normalized;
}
module.exports = { DEFAULT_HOMEPAGE_CONFIG, MAX_HOMEPAGE_CONFIG_BYTES, validateHomepageConfig };
