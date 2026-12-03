import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, Route, Routes, useNavigate } from "react-router-dom";
import {
  Menu, BriefcaseBusiness, CarFront, Search, MapPin, Clock3,
  LogOut, Trash2, FileText,
  Phone, CalendarClock, Camera, UserX,
  Home as HomeIcon, LayoutDashboard, User, Bell,
  Globe, Moon, Sun, HelpCircle, Mail, MessageCircle, X, ShieldCheck,
  AlertTriangle, Ban, CheckCircle2, Flag, Users
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "./supabase";

const ADMIN_EMAIL = "juwelkhan1314@gmail.com";
const SUPABASE_PROJECT_REF = "mqgyfjxzmurrmxkpakbb";
const SEND_PUSH_URL = `https://${SUPABASE_PROJECT_REF}.supabase.co/functions/v1/send-push`;
const BAN_CONTACT_MESSAGE =
  "আপনার আইডি রিপোর্ট এর কারনে সাময়িক ব্যান্ড করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন, WhatsApp নম্বর: 01537280273।";

const VAPID_PUBLIC_KEY = "BIsOqdIJQP4gyt4wzPX8YEpTB81BF7S4mLhPlMZlhnEB-c0ERG1e7q90qhtGkxLvdWwA230nVNMvup5YEpxqNd0";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function ensureServiceWorkerReady() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    throw new Error("এই ব্রাউজারে Service Worker সাপোর্ট করে না।");
  }
  const existingReg = await navigator.serviceWorker.getRegistration();
  if (existingReg) {
    return await navigator.serviceWorker.ready;
  }
  const swPath = `${import.meta.env.BASE_URL || "/"}sw.js`.replace(/\/{2,}/g, "/");
  await navigator.serviceWorker.register(swPath);
  return await navigator.serviceWorker.ready;
}

async function invokeSendPush(payload) {
  try {
    if (!isSupabaseConfigured || !payload) return;
    const { data, error } = await supabase.functions.invoke("send-push", {
      body: payload,
    });
    if (error) {
      await fetch(SEND_PUSH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    }
    return data;
  } catch (err) {
    console.warn("send-push invoke skipped/failed:", err);
  }
}

async function subscribeUserToPush(userId, options = {}) {
  const silent = !!options.silent;
  if (!userId) {
    if (!silent) alert("আগে লগইন করুন।");
    return false;
  }

  if (!VAPID_PUBLIC_KEY || VAPID_PUBLIC_KEY.trim().length < 65) {
    if (!silent) {
      alert("VAPID_PUBLIC_KEY সঠিক নয়।");
    }
    return false;
  }

  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    if (!silent) {
      alert("এই ব্রাউজারে পুশ নোটিফিকেশন সাপোর্ট করে না। Chrome বা Edge ব্রাউজার ব্যবহার করুন।");
    }
    return false;
  }

  if (Notification.permission === "denied") {
    if (!silent) {
      alert("এই সাইটের নোটিফিকেশন ব্রাউজারে Block করা আছে। ব্রাউজারের Site Settings থেকে Notification Allow করুন।");
    }
    return false;
  }

  try {
    let permission = Notification.permission;
    if (permission === "default") {
      permission = await Notification.requestPermission();
    }

    if (permission !== "granted") {
      if (!silent) {
        alert("পুশ নোটিফিকেশন চালু করতে হলে ব্রাউজারে Allow (অনুমতি) দিতে হবে।");
      }
      return false;
    }

    const registration = await ensureServiceWorkerReady();
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY.trim()),
      });
    }

    const subJson = subscription.toJSON();
    const endpoint = subJson.endpoint;
    const p256dh = subJson.keys?.p256dh;
    const auth = subJson.keys?.auth;

    if (!endpoint || !p256dh || !auth) {
      if (!silent) alert("পুশ সাবস্ক্রিপশন তথ্য পাওয়া যায়নি।");
      return false;
    }

    const { error } = await supabase.rpc("save_push_subscription", {
      p_endpoint: endpoint,
      p_p256dh: p256dh,
      p_auth: auth,
    });

    if (error) {
      console.error("Push subscription save error:", error);
      if (!silent) alert(`পুশ নোটিফিকেশন সংরক্ষণ করা যায়নি: ${error.message}`);
      return false;
    }

    if (!silent) {
      alert("নোটিফিকেশন সফলভাবে চালু হয়েছে!");
    }
    return true;
  } catch (err) {
    console.error("Push subscribe error:", err);
    if (!silent) {
      alert(`নোটিফিকেশন চালু করা যায়নি: ${err?.message || "আবার চেষ্টা করুন।"}`);
    }
    return false;
  }
}

function PushPromptBanner({ userId, darkMode, onEnabled }) {
  const [visible, setVisible] = useState(false);
  const [enabling, setEnabling] = useState(false);

  useEffect(() => {
    let active = true;
    if (!userId || typeof window === "undefined") return;

    (async () => {
      if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
        return;
      }

      if (Notification.permission === "denied") {
        if (active) setVisible(true);
        return;
      }

      try {
        const reg = await navigator.serviceWorker.getRegistration();
        const existingSub = reg ? await reg.pushManager.getSubscription() : null;
        if (active && (!existingSub || Notification.permission !== "granted")) {
          setVisible(true);
        }
      } catch {
        if (active) setVisible(true);
      }
    })();

    return () => {
      active = false;
    };
  }, [userId]);

  if (!visible || !userId) return null;

  const handleEnableClick = async () => {
    setEnabling(true);
    const ok = await subscribeUserToPush(userId, { silent: false });
    setEnabling(false);
    if (ok) {
      setVisible(false);
      if (onEnabled) onEnabled();
    }
  };

  return (
    <div style={{
      background: darkMode ? "#112240" : "#E8F4FF",
      border: `1px solid ${darkMode ? "#233554" : "#9EC9F2"}`,
      borderRadius: 13,
      padding: "12px 14px",
      marginBottom: 14,
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 12,
      flexWrap: "wrap"
    }}>
      <div style={{ flex: 1, minWidth: 220 }}>
        <div style={{ fontWeight: 800, color: darkMode ? "#E6F1FF" : C.navy, fontSize: 15 }}>
          🔔 পুশ নোটিফিকেশন চালু করুন
        </div>
        <div style={{ color: darkMode ? "#B8C7D9" : C.muted, fontSize: 13, marginTop: 3, lineHeight: 1.5 }}>
          অ্যাপ ব্যাকগ্রাউন্ডে বা বন্ধ থাকলেও নতুন চাকরি, বদলি ডিউটি, অফার বা আবেদনের খবর সাথে সাথে ফোনে পেতে নোটিফিকেশন চালু রাখুন।
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <Btn tone="green" disabled={enabling} onClick={handleEnableClick}>
          <Bell size={15} /> {enabling ? "চালু হচ্ছে..." : "নোটিফিকেশন চালু করুন"}
        </Btn>
        <button
          type="button"
          onClick={() => setVisible(false)}
          style={{
            border: 0, background: "transparent", color: darkMode ? "#B8C7D9" : C.muted,
            fontWeight: 700, fontSize: 12, cursor: "pointer", padding: "6px 8px"
          }}
        >
          পরে করব
        </button>
      </div>
    </div>
  );
}

const C = {
  navy: "#082F61", navy2: "#0755A0", pale: "#E8F4FF",
  border: "#D5E6F5", muted: "#647B91", red: "#B42318",
  white: "#FFFFFF", bg: "#F3F8FE", green: "#087B4B", amber: "#B45309"
};

const SKILL_OPTIONS = [
  "চট্টগ্রাম সিটি",
  "চট্টগ্রাম–ঢাকা হাইওয়ে",
  "সিটি, হাইওয়ে ও হিল ট্র্যাক"
];

const WORK_TYPE_OPTIONS = ["স্থায়ী", "বিকল্প", "পার্ট-টাইম", "দৈনিক", "সাপ্তাহিক", "মাসিক"];

const JOB_POSITION_OPTIONS = [
  { value: "ড্রাইভার", label: "ড্রাইভার" },
  { value: "হেলপার", label: "হেলপার" }
];

const VEHICLE_TYPE_OPTIONS = [
  { value: "কার", label: "কার" },
  { value: "মাইক্রো", label: "মাইক্রো" },
  { value: "পিকাপ", label: "পিকাপ" },
  { value: "হেভি গাড়ি", label: "হেভি গাড়ি" }
];

const MEAL_OPTIONS = [
  { value: "দুপুর লাঞ্চ", label: "দুপুর লাঞ্চ" },
  { value: "রাতে ডিনার", label: "রাতে ডিনার" },
  { value: "দুপুর+রাত", label: "দুপুর+রাত" },
  { value: "শুধু নাস্তা", label: "শুধু নাস্তা" },
  { value: "কিছুই নাই", label: "কিছুই নাই" }
];

const DESTINATION_OPTIONS = [
  { value: "চট্টগ্রাম সিটি", label: "চট্টগ্রাম সিটি" },
  { value: "সিটি বাহিরে", label: "সিটি বাহিরে" }
];

const DUTY_HOUR_OPTIONS = [
  { value: "", label: "ঘণ্টা নির্বাচন করুন" },
  { value: "2", label: "২" },
  { value: "4", label: "৪" },
  { value: "6", label: "৬" },
  { value: "8", label: "৮" },
  { value: "10", label: "১০" },
  { value: "12", label: "১২" }
];

const HOURS_12 = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

function format12HourTime(raw) {
  if (!raw) return "";
  const str = String(raw).trim();
  if (!str) return "";

  const ampmMatch = str.match(/^(\d{1,2}):(\d{2})\s*(AM|PM|am|pm)$/);
  if (ampmMatch) {
    const h = String(Math.min(12, Math.max(1, Number(ampmMatch[1])))).padStart(2, "0");
    const m = String(Math.min(59, Math.max(0, Number(ampmMatch[2])))).padStart(2, "0");
    return `${h}:${m} ${ampmMatch[3].toUpperCase()}`;
  }

  const h24Match = str.match(/^(\d{1,2}):(\d{2})/);
  if (h24Match) {
    const hour24 = Number(h24Match[1]);
    const min = String(Math.min(59, Math.max(0, Number(h24Match[2])))).padStart(2, "0");
    if (hour24 >= 0 && hour24 <= 23) {
      const period = hour24 >= 12 ? "PM" : "AM";
      const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
      return `${String(hour12).padStart(2, "0")}:${min} ${period}`;
    }
  }

  return str;
}

function parse12HourParts(raw) {
  const formatted = format12HourTime(raw);
  const m = formatted.match(/^(\d{2}):(\d{2})\s+(AM|PM)$/);
  if (m) {
    return { hour: m[1], minute: m[2], period: m[3] };
  }
  return { hour: "08", minute: "00", period: "AM" };
}

function Clock12Picker({ label, value, onChange }) {
  const parts = parse12HourParts(value);
  const hasValue = !!String(value || "").trim();

  const updateParts = (nextHour, nextMin, nextPeriod) => {
    onChange(`${nextHour}:${nextMin} ${nextPeriod}`);
  };

  return <div style={{ display: "grid", gap: 5 }}>
    {label && <span style={{ fontSize: 14, fontWeight: 600, color: C.navy }}>{label}</span>}
    <div style={{
      display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap",
      padding: "7px 9px", border: `1px solid ${C.border}`, borderRadius: 9,
      background: "#fff"
    }}>
      <select
        aria-label={`${label || "সময়"} ঘণ্টা`}
        value={hasValue ? parts.hour : ""}
        onChange={e => updateParts(e.target.value || "08", parts.minute, parts.period)}
        style={{
          padding: "6px 8px", border: `1px solid ${C.border}`, borderRadius: 7,
          font: "inherit", background: "#fff", fontWeight: 700, color: C.navy
        }}
      >
        <option value="">ঘণ্টা</option>
        {HOURS_12.map(h => <option key={h} value={h}>{h}</option>)}
      </select>

      <span style={{ fontWeight: 800, color: C.navy }}>:</span>

      <select
        aria-label={`${label || "সময়"} মিনিট`}
        value={hasValue ? parts.minute : ""}
        onChange={e => updateParts(parts.hour, e.target.value, parts.period)}
        style={{
          padding: "6px 8px", border: `1px solid ${C.border}`, borderRadius: 7,
          font: "inherit", background: "#fff", fontWeight: 700, color: C.navy
        }}
      >
        <option value="">মিনিট</option>
        {MINUTES_60.map(m => <option key={m} value={m}>{m}</option>)}
      </select>

      <select
        aria-label={`${label || "সময়"} AM/PM`}
        value={parts.period}
        onChange={e => updateParts(parts.hour, parts.minute, e.target.value)}
        style={{
          padding: "6px 8px", border: `1px solid ${C.border}`, borderRadius: 7,
          font: "inherit", background: C.pale, fontWeight: 800, color: C.navy
        }}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>

      {hasValue && (
        <button
          type="button"
          onClick={() => onChange("")}
          style={{
            border: 0, background: "transparent", color: C.muted,
            fontSize: 12, fontWeight: 700, cursor: "pointer", padding: "2px 6px"
          }}
        >মুছুন</button>
      )}
    </div>
    {hasValue && (
      <small style={{ color: C.muted, fontSize: 12 }}>
        নির্বাচিত সময়: <b>{format12HourTime(value)}</b>
      </small>
    )}
  </div>;
}

async function verifyAdminSecretKey(email, secretKey) {
  const cleanEmail = (email || "").trim().toLowerCase();
  const cleanKey = (secretKey || "").trim();
  if (cleanEmail !== ADMIN_EMAIL || !cleanKey) return false;

  const { data, error } = await supabase.rpc("verify_admin_secret", {
    p_email: cleanEmail,
    p_secret_key: cleanKey
  });

  return !error && !!data;
}

function hasVerifiedAdminSession(user, profile, secretVerified) {
  return isAdminUser(user, profile) && !!secretVerified;
}

function isAdminUser(user, profile = null) {
  const emailMatch = (user?.email || "").trim().toLowerCase() === ADMIN_EMAIL;
  const roleMatch = String(profile?.role || "").trim().toLowerCase() === "admin";
  return emailMatch || roleMatch;
}

function isAccountBanned(profile) {
  const st = String(profile?.verification_status || profile?.account_status || "").toLowerCase();
  return ["banned", "temp_banned", "suspended", "rejected", "blocked"].includes(st);
}

function getBanMessage(profile) {
  return profile?.ban_message || profile?.warning_message || BAN_CONTACT_MESSAGE;
}

function isValidBdPhone(phone) {
  const clean = String(phone || "").replace(/[\s-]/g, "");
  return /^01[3-9]\d{8}$/.test(clean) || /^\+8801[3-9]\d{8}$/.test(clean) || /^8801[3-9]\d{8}$/.test(clean);
}

function triggerScreenNotification(title, body) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  try {
    if (Notification.permission === "granted") {
      new Notification(title || "নোটিফিকেশন", { body: body || "" });
    }
  } catch {
    // ignore browser notification errors
  }
}

function Btn({ children, onClick, type = "button", disabled = false, tone = "navy", style: extraStyle }) {
  const bg =
    tone === "red" ? C.red :
    tone === "light" ? "#fff" :
    tone === "green" ? C.green :
    tone === "amber" ? C.amber : C.navy;

  return <button type={type} disabled={disabled} onClick={onClick} style={{
    border: tone === "light" ? `1px solid ${C.border}` : 0,
    background: bg,
    color: tone === "light" ? C.navy : "#fff",
    borderRadius: 10, padding: "10px 14px", fontWeight: 700,
    cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? .55 : 1,
    display: "inline-flex", gap: 7, alignItems: "center", justifyContent: "center",
    ...extraStyle
  }}>{children}</button>;
}

function Field({ label, as, ...props }) {
  const style = {
    padding: 11, border: `1px solid ${C.border}`, borderRadius: 9,
    font: "inherit", minWidth: 0, width: "100%", boxSizing: "border-box"
  };
  return <label style={{ display: "grid", gap: 5, fontSize: 14, fontWeight: 600, color: C.navy }}>
    {label}
    {as === "textarea"
      ? <textarea {...props} style={{ ...style, minHeight: 85, ...props.style }} />
      : <input {...props} style={{ ...style, ...props.style }} />}
  </label>;
}

function SelectField({ label, options, ...props }) {
  return <label style={{ display: "grid", gap: 5, fontSize: 14, fontWeight: 600, color: C.navy }}>
    {label}
    <select {...props} style={{
      padding: 11, border: `1px solid ${C.border}`, borderRadius: 9,
      font: "inherit", background: "#fff", width: "100%", boxSizing: "border-box"
    }}>
      {options.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}
    </select>
  </label>;
}

function Panel({ title, children, right, style: extraStyle }) {
  return <section style={{
    background: "#fff", border: `1px solid ${C.border}`,
    borderRadius: 15, padding: 16, marginBottom: 16,
    ...extraStyle
  }}>
    <div style={{
      display: "flex", justifyContent: "space-between", alignItems: "center",
      gap: 10, marginBottom: 13, flexWrap: "wrap"
    }}>
      <h2 style={{ fontSize: 19, margin: 0, color: C.navy }}>{title}</h2>
      {right}
    </div>
    {children}
  </section>;
}

function Notice({ text, error }) {
  if (!text) return null;
  return <div style={{
    padding: 11, borderRadius: 9, margin: "10px 0",
    background: error ? "#fff0ef" : C.pale,
    color: error ? C.red : C.navy,
    lineHeight: 1.55
  }}>{text}</div>;
}

function DetailsModal({ title, isOpen = true, onClose, children }) {
  if (!isOpen || !children) return null;
  return <div style={{
    position: "fixed", inset: 0, background: "#061d3880",
    zIndex: 50, display: "grid", placeItems: "center", padding: 16
  }}>
    <div style={{
      background: "#fff", border: `1px solid ${C.border}`, borderRadius: 15,
      padding: 20, width: "min(100%, 560px)", maxHeight: "85vh", overflowY: "auto",
      boxShadow: "0 12px 30px #061d3835"
    }}>
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        gap: 10, marginBottom: 14, borderBottom: `1px solid ${C.border}`, paddingBottom: 10
      }}>
        <h3 style={{ margin: 0, color: C.navy, fontSize: 18 }}>{title}</h3>
        <Btn tone="light" onClick={onClose} style={{ padding: "6px 12px", fontSize: 13 }}>বন্ধ করুন</Btn>
      </div>
      <div style={{ display: "grid", gap: 8, color: C.navy, fontSize: 14, lineHeight: 1.6 }}>
        {children}
      </div>
    </div>
  </div>;
}

function ReportModal({ target, reporterUser, onClose, onSubmitted }) {
  const [reason, setReason] = useState("ভুয়া তথ্য / প্রতারণা");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errMsg, setErrMsg] = useState("");

  if (!target) return null;

  const handleSubmit = async e => {
    e.preventDefault();
    setErrMsg("");

    if (!reporterUser) {
      setErrMsg("অভিযোগ পাঠাতে আগে লগইন করুন।");
      return;
    }

    if (!details.trim()) {
      setErrMsg("অভিযোগের বিস্তারিত বিবরণ লিখুন।");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        reporter_id: reporterUser.id,
        reported_user_id: target.userId,
        reported_role: target.role || "driver",
        reason,
        details: details.trim(),
        status: "pending"
      };

      const { error } = await supabase.from("reports").insert(payload);
      if (error) throw error;

      if (onSubmitted) onSubmitted("আপনার অভিযোগ অ্যাডমিন প্যানেলে পাঠানো হয়েছে।");
      onClose();
    } catch (err) {
      setErrMsg(err.message || "অভিযোগ পাঠানো যায়নি।");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DetailsModal
      isOpen={!!target}
      title={`অভিযোগ করুন — ${target.name || "ব্যবহারকারী"}`}
      onClose={onClose}
    >
      <p style={{ margin: 0, color: C.muted }}>
        অভিযুক্ত: <b>{target.name || target.userId}</b> ({target.role === "owner" ? "গাড়ির মালিক" : "ড্রাইভার"})
      </p>
      <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
        <SelectField
          label="অভিযোগের কারণ"
          value={reason}
          onChange={e => setReason(e.target.value)}
          options={[
            { value: "ভুয়া তথ্য / প্রতারণা", label: "ভুয়া তথ্য / প্রতারণা" },
            { value: "অসদাচরণ বা হয়রানি", label: "অসদাচরণ বা হয়রানি" },
            { value: "চুক্তি ভঙ্গ বা ডিউটিতে অনুপস্থিতি", label: "চুক্তি ভঙ্গ বা ডিউটিতে অনুপস্থিতি" },
            { value: "অন্যান্য সমস্যা", label: "অন্যান্য সমস্যা" }
          ]}
        />
        <Field
          label="বিস্তারিত বিবরণ"
          as="textarea"
          value={details}
          onChange={e => setDetails(e.target.value)}
          placeholder="কী ঘটেছে তা সংক্ষেপে লিখুন..."
          required
        />
        <Notice text={errMsg} error />
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <Btn tone="light" onClick={onClose}>বাতিল</Btn>
          <Btn type="submit" tone="red" disabled={submitting}>
            {submitting ? "পাঠানো হচ্ছে..." : "অভিযোগ পাঠান"}
          </Btn>
        </div>
      </form>
    </DetailsModal>
  );
}

function PostDetailsBody({ item, kind }) {
  if (!item) return null;
  const isJob = kind === "jobs";
  const morningFormatted = format12HourTime(item.morning_duty_time);
  const nightFormatted = format12HourTime(item.night_duty_time);
  const startFormatted = format12HourTime(item.start_time);
  const endFormatted = format12HourTime(item.end_time);

  return <>
    <p style={{ margin: 0 }}><b>ধরন:</b> {isJob ? "স্থায়ী চাকরি" : "বদলি ডিউটি"}</p>
    {item.title && <p style={{ margin: 0 }}><b>পদের নাম:</b> {item.title}</p>}
    {item.vehicle_type && <p style={{ margin: 0 }}><b>গাড়ির ধরন:</b> {item.vehicle_type}</p>}
    <p style={{ margin: 0 }}><b>এলাকা / কর্মস্থল:</b> {item.location || item.start_location || "ঠিকানা উল্লেখ নেই"}</p>
    {item.start_location && <p style={{ margin: 0 }}><b>শুরুর স্থান:</b> {item.start_location}</p>}
    {item.destination && <p style={{ margin: 0 }}><b>গন্তব্য:</b> {item.destination}</p>}
    {(morningFormatted || nightFormatted) && (
      <p style={{ margin: 0 }}>
        <b>ডিউটি:</b>{" "}
        {morningFormatted ? `সকাল - ${morningFormatted}` : ""}
        {morningFormatted && nightFormatted ? " | " : ""}
        {nightFormatted ? `রাত - ${nightFormatted}` : ""}
      </p>
    )}
    {item.meal_option && <p style={{ margin: 0 }}><b>খাবার:</b> {item.meal_option}</p>}
    {item.duty_date && <p style={{ margin: 0 }}><b>ডিউটির তারিখ:</b> {item.duty_date}</p>}
    {(startFormatted || endFormatted) && (
      <p style={{ margin: 0 }}>
        <b>সময়:</b> {startFormatted || ""} {startFormatted && endFormatted ? "-" : ""} {endFormatted || ""}
      </p>
    )}
    {item.duration_hours && <p style={{ margin: 0 }}><b>ঘণ্টা:</b> {item.duration_hours} ঘণ্টা</p>}
    <p style={{ margin: 0 }}><b>{isJob ? "মাসিক বেতন" : "পারিশ্রমিক"}:</b> {money(item.salary ?? item.pay)}</p>
    {(item.description || item.details) && (
      <div style={{ background: C.bg, padding: 10, borderRadius: 9, marginTop: 4 }}>
        <b>বিস্তারিত বিবরণ:</b>
        <p style={{ margin: "4px 0 0" }}>{item.description || item.details}</p>
      </div>
    )}
  </>;
}

function money(v) {
  return v === null || v === undefined || v === ""
    ? "আলোচনা সাপেক্ষ" : `৳${v}`;
}

function publicPhoto(path) {
  if (!path) return "";
  return supabase.storage.from("driver-photos").getPublicUrl(path).data.publicUrl;
}

async function resolvePrivateUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  const { data, error } = await supabase.storage.from("driver-private").createSignedUrl(path, 180);
  if (!error && data?.signedUrl) return data.signedUrl;
  return publicPhoto(path);
}

async function uploadFile(bucket, userId, file, prefix) {
  if (!file) return null;
  const ext = file.name.split(".").pop() || "file";
  const path = `${userId}/${prefix}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: true });
  if (error) throw error;
  return path;
}

function dedupeDrivers(list) {
  const seen = new Set();
  const out = [];
  for (const d of list || []) {
    const key = d?.driver_id || d?.id;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(d);
  }
  return out;
}

function parseMatchedOptions(val, allowedOptions) {
  const matched = [];
  const addUnique = item => {
    const clean = String(item || "").trim();
    if (!clean) return;
    if (!matched.includes(clean)) {
      matched.push(clean);
    }
  };

  if (Array.isArray(val)) {
    for (const item of val) addUnique(item);
    return matched;
  }

  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return matched;

    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        for (const item of parsed) addUnique(item);
        return matched;
      }
    } catch {
      // not JSON
    }

    if (trimmed.includes("||")) {
      for (const part of trimmed.split("||")) addUnique(part);
      return matched;
    }

    let remaining = trimmed;
    for (const opt of allowedOptions) {
      if (remaining.includes(opt)) {
        addUnique(opt);
        remaining = remaining.split(opt).join("");
      }
    }

    const leftovers = remaining
      .split(",")
      .map(s => s.trim())
      .filter(s => s.length > 0 && s !== "ও" && s !== "এবং");

    for (const left of leftovers) {
      if (!matched.some(m => m.includes(left))) addUnique(left);
    }
  }

  return matched;
}

function SideDrawer({
  open, onClose, user, profile, role, signOut,
  driverSection, setDriverSection,
  ownerSection, setOwnerSection,
  language, setLanguage,
  darkMode, setDarkMode
}) {
  const navigate = useNavigate();
  const [showHelpInfo, setShowHelpInfo] = useState(false);

  useEffect(() => {
    if (!open) setShowHelpInfo(false);
  }, [open]);

  if (!open) return null;

  const currentRole = role || user?.user_metadata?.role || "driver";
  const isOwner = !!user && currentRole === "owner";
  const canSeeAdmin = isAdminUser(user, profile);

  const goSection = sec => {
    if (!user) {
      navigate("/login");
      onClose();
      return;
    }
    if (sec === "admin" && !canSeeAdmin) {
      navigate("/dashboard");
      onClose();
      return;
    }
    if (isOwner) {
      setOwnerSection(sec);
    } else {
      setDriverSection(sec === "notifications" ? "dashboard" : sec);
    }
    navigate("/dashboard");
    onClose();
  };

  const drawerBg = darkMode ? "#0A192F" : "#FFFFFF";
  const drawerText = darkMode ? "#E6F1FF" : C.navy;
  const subCardBg = darkMode ? "#112240" : "#F3F8FE";
  const borderCol = darkMode ? "#233554" : C.border;

  const menuItemBtn = {
    display: "flex", alignItems: "center", gap: 10, width: "100%",
    padding: "10px 12px", borderRadius: 10, border: `1px solid ${borderCol}`,
    background: subCardBg, color: drawerText, fontWeight: 700, fontSize: 14,
    cursor: "pointer", textAlign: "left", textDecoration: "none",
    boxSizing: "border-box"
  };

  return <div style={{
    position: "fixed", inset: 0, background: "#04112288",
    zIndex: 100, display: "flex"
  }} onClick={onClose}>
    <aside
      onClick={e => e.stopPropagation()}
      style={{
        width: "min(84vw, 320px)", height: "100%", background: drawerBg,
        color: drawerText, padding: 16, overflowY: "auto",
        display: "flex", flexDirection: "column", gap: 14,
        boxShadow: "8px 0 28px #020c1b55", boxSizing: "border-box"
      }}
    >
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        borderBottom: `1px solid ${borderCol}`, paddingBottom: 10
      }}>
        <b style={{ fontSize: 17 }}>Chattogram Driver Bazar BD</b>
        <button type="button" onClick={onClose} style={{
          border: `1px solid ${borderCol}`, background: subCardBg,
          color: drawerText, borderRadius: 8, padding: 6, cursor: "pointer",
          display: "inline-flex", alignItems: "center"
        }}><X size={18} /></button>
      </div>

      <div style={{ display: "grid", gap: 8 }}>
        <Link to="/" onClick={onClose} style={menuItemBtn}>
          <HomeIcon size={17} /> {language === "en" ? "Home" : "হোম"}
        </Link>

        <button type="button" onClick={() => goSection("dashboard")} style={menuItemBtn}>
          <LayoutDashboard size={17} /> {language === "en" ? "Dashboard" : "ড্যাশবোর্ড"}
        </button>

        <button type="button" onClick={() => goSection("profile")} style={menuItemBtn}>
          <User size={17} /> {language === "en" ? "My Profile" : "আমার প্রোফাইল"}
        </button>

        <button type="button" onClick={() => goSection("notifications")} style={menuItemBtn}>
          <Bell size={17} /> {language === "en" ? "Notifications" : "নোটিফিকেশন"}
        </button>

        {user && (
          <button
            type="button"
            onClick={async () => {
              await subscribeUserToPush(user.id, { silent: false });
              onClose();
            }}
            style={{
              ...menuItemBtn,
              background: C.green,
              color: "#fff",
              border: 0
            }}
          >
            <Bell size={17} /> নোটিফিকেশন চালু করুন
          </button>
        )}

        {canSeeAdmin && (
          <button type="button" onClick={() => goSection("admin")} style={{
            ...menuItemBtn,
            background: C.navy2,
            color: "#fff",
            border: 0
          }}>
            <ShieldCheck size={17} /> {language === "en" ? "Admin Panel" : "অ্যাডমিন প্যানেল"}
          </button>
        )}
      </div>

      <div style={{
        background: subCardBg, border: `1px solid ${borderCol}`,
        borderRadius: 12, padding: 12, display: "grid", gap: 10
      }}>
        <div style={{ fontSize: 13, fontWeight: 800, opacity: 0.85 }}>
          {language === "en" ? "Settings" : "সেটিং অপশন"}
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700 }}>
            <Globe size={15} /> {language === "en" ? "Language" : "ভাষা"}
          </span>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" onClick={() => setLanguage("bn")} style={{
              padding: "5px 9px", borderRadius: 7, border: `1px solid ${borderCol}`,
              background: language === "bn" ? C.navy2 : drawerBg,
              color: language === "bn" ? "#fff" : drawerText,
              fontWeight: 700, fontSize: 12, cursor: "pointer"
            }}>বাংলা</button>
            <button type="button" onClick={() => setLanguage("en")} style={{
              padding: "5px 9px", borderRadius: 7, border: `1px solid ${borderCol}`,
              background: language === "en" ? C.navy2 : drawerBg,
              color: language === "en" ? "#fff" : drawerText,
              fontWeight: 700, fontSize: 12, cursor: "pointer"
            }}>ইংরেজি</button>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700 }}>
            {darkMode ? <Moon size={15} /> : <Sun size={15} />}
            {language === "en" ? "Theme" : "থিম মোড"}
          </span>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" onClick={() => setDarkMode(false)} style={{
              padding: "5px 9px", borderRadius: 7, border: `1px solid ${borderCol}`,
              background: !darkMode ? C.navy2 : drawerBg,
              color: !darkMode ? "#fff" : drawerText,
              fontWeight: 700, fontSize: 12, cursor: "pointer"
            }}>লাইট মুড</button>
            <button type="button" onClick={() => setDarkMode(true)} style={{
              padding: "5px 9px", borderRadius: 7, border: `1px solid ${borderCol}`,
              background: darkMode ? C.navy2 : drawerBg,
              color: darkMode ? "#fff" : drawerText,
              fontWeight: 700, fontSize: 12, cursor: "pointer"
            }}>ডার্ক মুড</button>
          </div>
        </div>
      </div>

      <div style={{
        background: subCardBg, border: `1px solid ${borderCol}`,
        borderRadius: 12, padding: 12, display: "grid", gap: 8
      }}>
        <button type="button" onClick={() => setShowHelpInfo(v => !v)} style={{
          ...menuItemBtn, background: drawerBg, padding: "8px 10px"
        }}>
          <HelpCircle size={16} /> {language === "en" ? "Help & About" : "হেল্প ও আমাদের সম্পর্কে"}
        </button>

        {showHelpInfo && (
          <div style={{
            background: drawerBg, border: `1px solid ${borderCol}`,
            borderRadius: 9, padding: 10, fontSize: 12, lineHeight: 1.55
          }}>
            চট্টগ্রাম জেলার চালক ও গাড়ির মালিকদের জন্য তৈরি নির্ভরযোগ্য প্ল্যাটফর্ম।
          </div>
        )}

        <a href="mailto:juwelkhan1314@gmail.com" style={{
          ...menuItemBtn, background: drawerBg, padding: "8px 10px", fontSize: 12
        }}>
          <Mail size={16} /> juwelkhan1314@gmail.com
        </a>

        <a
          href="https://wa.me/8801624865301"
          target="_blank"
          rel="noreferrer"
          style={{
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            padding: "10px 12px", borderRadius: 10, background: "#16A34A",
            color: "#fff", fontWeight: 800, fontSize: 13, textDecoration: "none"
          }}
        >
          <MessageCircle size={17} /> WhatsApp: 01624865301
        </a>
      </div>

      {user && (
        <button type="button" onClick={() => { onClose(); signOut(); }} style={{
          ...menuItemBtn, background: C.red, color: "#fff",
          border: 0, justifyContent: "center", marginTop: "auto"
        }}>
          <LogOut size={16} /> {language === "en" ? "Logout" : "লগআউট"}
        </button>
      )}
    </aside>
  </div>;
}

function Header({
  user, profile, role,
  driverSection, setDriverSection,
  ownerSection, setOwnerSection,
  onOpenDrawer,
  language, darkMode
}) {
  const [open, setOpen] = useState(false);
  const currentRole = role || user?.user_metadata?.role || "driver";
  const isDriver = !!user && currentRole !== "owner";
  const isOwner = !!user && currentRole === "owner";
  const canSeeAdmin = isAdminUser(user, profile);

  const headerBg = darkMode ? "#0B192C" : "#FFFFFF";
  const headerText = darkMode ? "#E6F1FF" : C.navy;

  return <header style={{
    background: headerBg, color: headerText, position: "relative", zIndex: 10,
    boxShadow: "0 2px 10px #082f5510"
  }}>
    <div style={{ background: "#07366B", color: "#fff", fontSize: 13 }}>
      <div style={{
        maxWidth: 1200, margin: "auto", padding: "8px 22px",
        display: "flex", justifyContent: "space-between",
        alignItems: "center", gap: 12, flexWrap: "wrap"
      }}>
        <div style={{ display: "flex", gap: 20, alignItems: "center", flexWrap: "wrap" }}>
          <span><MapPin size={14} style={{ verticalAlign: "middle", marginRight: 5 }} />চট্টগ্রাম,শহর</span>
          <span><Phone size={14} style={{ verticalAlign: "middle", marginRight: 5 }} />+88 01401314095</span>
        </div>
        <span><Clock3 size={14} style={{ verticalAlign: "middle", marginRight: 5 }} />ওয়েবসাইট সমস্যা হলে যোগাযোগ সকাল ৮টা - রাত ১০টা</span>
      </div>
    </div>

    <div style={{
      maxWidth: 1200, margin: "auto", padding: "12px 22px",
      display: "flex", alignItems: "center", justifyContent: "space-between",
      gap: 15, flexWrap: "wrap"
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button
          type="button"
          onClick={onOpenDrawer}
          aria-label="মেনু খুলুন"
          style={{
            border: `1px solid ${darkMode ? "#233554" : C.border}`,
            background: darkMode ? "#112240" : "#EAF4FF",
            color: darkMode ? "#E6F1FF" : "#07366B",
            padding: 10, borderRadius: 9, cursor: "pointer",
            display: "inline-flex", alignItems: "center", justifyContent: "center"
          }}
        >
          <Menu size={20} />
        </button>

        <Link to="/" style={{
          display: "flex", alignItems: "center", gap: 12,
          textDecoration: "none", color: darkMode ? "#E6F1FF" : "#07366B", minWidth: 220
        }}>
          <span style={{
            width: 96, height: 64, display: "grid", placeItems: "center",
            position: "relative", color: "#0755A0"
          }}>
            <CarFront size={64} strokeWidth={1.8} />
            <b style={{
              position: "absolute", bottom: 0, fontSize: 11,
              letterSpacing: 2, background: headerBg, padding: "0 5px"
            }}>CDB</b>
          </span>
          <span style={{ fontSize: 20, fontWeight: 900, lineHeight: 1.08 }}>
            Chattogram<br />Driver Bazar BD
            <small style={{ display: "block", fontSize: 11, marginTop: 4 }}>
              চালক ও গাড়ির মালিকের এক প্লাটফর্মে
            </small>
          </span>
        </Link>
      </div>

      <button onClick={() => setOpen(!open)} style={{
        display: "none", border: 0, background: "#EAF4FF",
        color: "#07366B", padding: 10, borderRadius: 9
      }} className="cdb-menu"><Menu /></button>

      {isDriver ? (
        <nav className="cdb-nav one-line-nav" style={{
          display: "flex", gap: 10, alignItems: "center",
          flexWrap: "nowrap", overflowX: "auto", whiteSpace: "nowrap"
        }}>
          <NavLink to="/" onClick={() => setOpen(false)} style={({ isActive }) => ({
            ...navStyle({ isActive }), flexShrink: 0
          })}>{language === "en" ? "Home" : "হোম"}</NavLink>

          <Link
            to="/dashboard"
            onClick={() => { setDriverSection("dashboard"); setOpen(false); }}
            style={{
              textDecoration: "none", flexShrink: 0,
              color: driverSection === "dashboard" ? "#fff" : headerText,
              background: driverSection === "dashboard" ? "#0865B8" : "transparent",
              padding: "8px 12px", borderRadius: 9, fontWeight: 800
            }}
          >{language === "en" ? "Dashboard" : "ড্যাশবোর্ড"}</Link>

          <Link
            to="/dashboard"
            onClick={() => { setDriverSection("profile"); setOpen(false); }}
            style={{
              textDecoration: "none", flexShrink: 0,
              color: driverSection === "profile" ? "#fff" : headerText,
              background: driverSection === "profile" ? "#0865B8" : "transparent",
              padding: "8px 12px", borderRadius: 9, fontWeight: 800
            }}
          >{language === "en" ? "My Profile" : "আমার প্রোফাইল"}</Link>

          <Link
            to="/dashboard"
            onClick={() => { setDriverSection("myid"); setOpen(false); }}
            style={{
              textDecoration: "none", flexShrink: 0,
              color: driverSection === "myid" ? "#fff" : headerText,
              background: driverSection === "myid" ? "#0865B8" : "transparent",
              padding: "8px 12px", borderRadius: 9, fontWeight: 800
            }}
          >{language === "en" ? "My ID" : "আমার আইডি"}</Link>

          {canSeeAdmin && (
            <Link
              to="/dashboard"
              onClick={() => { setDriverSection("admin"); setOpen(false); }}
              style={{
                textDecoration: "none", flexShrink: 0,
                color: driverSection === "admin" ? "#fff" : headerText,
                background: driverSection === "admin" ? "#0865B8" : "transparent",
                padding: "8px 12px", borderRadius: 9, fontWeight: 800
              }}
            >{language === "en" ? "Admin" : "অ্যাডমিন"}</Link>
          )}
        </nav>
      ) : isOwner ? (
        <nav className="cdb-nav one-line-nav" style={{
          display: "flex", gap: 10, alignItems: "center",
          flexWrap: "nowrap", overflowX: "auto", whiteSpace: "nowrap"
        }}>
          <NavLink to="/" onClick={() => setOpen(false)} style={({ isActive }) => ({
            ...navStyle({ isActive }), flexShrink: 0
          })}>{language === "en" ? "Home" : "হোম"}</NavLink>

          <Link
            to="/dashboard"
            onClick={() => { setOwnerSection("dashboard"); setOpen(false); }}
            style={{
              textDecoration: "none", flexShrink: 0,
              color: ownerSection === "dashboard" ? "#fff" : headerText,
              background: ownerSection === "dashboard" ? "#0865B8" : "transparent",
              padding: "8px 12px", borderRadius: 9, fontWeight: 800
            }}
          >{language === "en" ? "Dashboard" : "ড্যাশবোর্ড"}</Link>

          <Link
            to="/dashboard"
            onClick={() => { setOwnerSection("profile"); setOpen(false); }}
            style={{
              textDecoration: "none", flexShrink: 0,
              color: ownerSection === "profile" ? "#fff" : headerText,
              background: ownerSection === "profile" ? "#0865B8" : "transparent",
              padding: "8px 12px", borderRadius: 9, fontWeight: 800
            }}
          >{language === "en" ? "My Profile" : "আমার প্রোফাইল"}</Link>

          <Link
            to="/dashboard"
            onClick={() => { setOwnerSection("notifications"); setOpen(false); }}
            style={{
              textDecoration: "none", flexShrink: 0,
              color: ownerSection === "notifications" ? "#fff" : headerText,
              background: ownerSection === "notifications" ? "#0865B8" : "transparent",
              padding: "8px 12px", borderRadius: 9, fontWeight: 800
            }}
          >{language === "en" ? "Notifications" : "নোটিফিকেশন"}</Link>

          {canSeeAdmin && (
            <Link
              to="/dashboard"
              onClick={() => { setOwnerSection("admin"); setOpen(false); }}
              style={{
                textDecoration: "none", flexShrink: 0,
                color: ownerSection === "admin" ? "#fff" : headerText,
                background: ownerSection === "admin" ? "#0865B8" : "transparent",
                padding: "8px 12px", borderRadius: 9, fontWeight: 800
              }}
            >{language === "en" ? "Admin" : "অ্যাডমিন"}</Link>
          )}
        </nav>
      ) : (
        <nav className={`cdb-nav ${open ? "open" : ""}`} style={{
          display: "flex", gap: 22, alignItems: "center", flexWrap: "wrap"
        }}>
          <NavLink to="/" style={({ isActive }) => ({
            ...navStyle({ isActive }), background: isActive ? "#0865B8" : "transparent",
            color: isActive ? "#fff" : headerText, padding: "12px 17px",
            borderRadius: 10, boxShadow: isActive ? "0 3px 9px #0755a033" : "none"
          })}>⌂ {language === "en" ? "Home" : "হোম"}</NavLink>
          <NavLink to="/drivers" style={navStyle}>{language === "en" ? "Find Drivers" : "ড্রাইভার খুঁজুন"}</NavLink>
          <NavLink to="/jobs" style={navStyle}>{language === "en" ? "Driver Jobs" : "ড্রাইভার চাকরি"}</NavLink>
          <NavLink to="/duties" style={navStyle}>{language === "en" ? "Substitute Duty" : "বদলি ডিউটি"}</NavLink>
          {!user
            ? <>
                <Link to="/login" style={{ ...smallReg, background: "#E6F3FF", padding: "12px 22px", fontSize: 15 }}>♟ {language === "en" ? "Login" : "লগইন"}</Link>
                <Link to="/register?role=driver" style={{ ...smallReg, padding: "12px 15px" }}>{language === "en" ? "Register" : "রেজিস্ট্রেশন"}</Link>
              </>
            : null}
        </nav>
      )}
    </div>

    <style>{`@media(max-width:760px){.cdb-menu{display:none!important}.cdb-nav:not(.one-line-nav){width:100%;gap:9px!important;justify-content:center}.cdb-nav:not(.one-line-nav) a{font-size:13px}.one-line-nav{width:100%;gap:6px!important}.one-line-nav a,.one-line-nav button{font-size:12px!important;padding:7px 8px!important}}`}</style>
  </header>;
}

const navStyle = ({ isActive }) => ({
  textDecoration: "none", color: isActive ? C.navy2 : C.muted, fontWeight: 800
});
const smallReg = {
  textDecoration: "none", fontSize: 12, fontWeight: 800, color: C.navy,
  background: C.pale, border: `1px solid ${C.border}`,
  padding: "7px 9px", borderRadius: 8
};

function Home({ user }) {
  const actions = [
    { to: "/drivers", icon: <Search size={39} />, title: "অভিজ্ঞ ড্রাইভার খুঁজুন", desc: "অভিজ্ঞ ও দক্ষ ড্রাইভারের প্রোফাইল দেখুন", cta: "এখনই দেখুন" },
    { to: "/jobs", icon: <BriefcaseBusiness size={39} />, title: "ড্রাইভার চাকরি", desc: "চট্টগ্রাম জেলার চাকরির বিজ্ঞাপন দেখুন", cta: "চাকরি দেখুন" },
    { to: "/duties", icon: <CalendarClock size={39} />, title: "বদলি ডিউটি পোস্ট", desc: "অস্থায়ী ও দৈনিক ডিউটি খুঁজুন", cta: "ডিউটি দেখুন" },
    ...(!user ? [{
      to: "/guest-job",
      icon: <FileText size={39} />,
      title: "রেজিস্ট্রেশন ছাড়া মালিকের চাকরি পোস্ট",
      desc: "মালিকের তথ্য যাচাই করে চাকরির পোস্টের আবেদন দিন",
      cta: "এখনই পোস্ট করুন"
    }] : [])
  ];

  return <div style={{
    background: "linear-gradient(180deg,#F1F8FF 0%,#FFFFFF 65%,#EAF5FF 100%)",
    paddingBottom: 0
  }}>
    <section className="cdb-hero" style={{
      maxWidth: 1440, margin: "0 auto", position: "relative", overflow: "hidden",
      minHeight: 590, display: "flex", alignItems: "center", padding: "35px 3.2%",
      backgroundColor: "#E8F5FF",
      backgroundImage: `linear-gradient(90deg,rgba(235,247,255,.98) 0%,rgba(235,247,255,.93) 36%,rgba(235,247,255,.38) 54%,rgba(235,247,255,0) 72%),url('${import.meta.env.BASE_URL}cdb-hero.png')`,
      backgroundSize: "cover", backgroundPosition: "center",
      borderRadius: "0 0 22px 22px"
    }}>
      <div style={{ width: "52%", maxWidth: 670, position: "relative", zIndex: 1 }}>
        <h2 style={{
          fontSize: "clamp(21px,2.4vw,31px)", lineHeight: 1.3,
          color: "#0B315E", fontWeight: 900, margin: "0 0 12px"
        }}>চট্টগ্রাম জেলার চালক ও গাড়ির<br />মালিকের জন্য নির্ভরযোগ্য প্ল্যাটফর্ম</h2>

        <h1 style={{
          fontSize: "clamp(39px,5.2vw,76px)", lineHeight: 1.02,
          letterSpacing: -2, color: "#082D5D", fontWeight: 950, margin: "0 0 16px"
        }}>Chattogram<br />Driver Bazar BD</h1>

        <div style={{
          display: "inline-block", background: "linear-gradient(90deg,#086CC4,#07519A)",
          color: "#fff", fontSize: "clamp(17px,2vw,25px)", fontWeight: 900,
          padding: "8px 20px", margin: "0 0 14px", borderRadius: "0 25px 25px 0"
        }}>আপনার প্রয়োজনের ড্রাইভার ও চাকরি খুঁজুন</div>

        <div style={{
          display: "grid", gap: 7, color: "#152D49",
          fontSize: "clamp(15px,1.5vw,19px)", fontWeight: 700, marginBottom: 20
        }}>
          <span>🟢 অভিজ্ঞ ড্রাইভার খুঁজুন</span>
          <span>🟢 ড্রাইভার চাকরির সুযোগ</span>
          <span>🟢 বদলি ডিউটি পোস্ট</span>
          <span>🟢 মালিক ও চালকের সরাসরি যোগাযোগ</span>
        </div>

        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          <Link to="/drivers" style={{
            background: "#07396F", color: "#fff", textDecoration: "none",
            padding: "13px 23px", borderRadius: 30, fontWeight: 900,
            fontSize: 17, display: "inline-flex", alignItems: "center",
            gap: 9, boxShadow: "0 4px 10px #082f5530"
          }}><Search size={20} /> ড্রাইভার খুঁজুন</Link>

          <Link to="/jobs" style={{
            background: "#F8FCFF", color: "#07396F", textDecoration: "none",
            padding: "12px 23px", borderRadius: 30, fontWeight: 900,
            fontSize: 17, border: "2px solid #0A4D8A",
            display: "inline-flex", alignItems: "center", gap: 9
          }}><BriefcaseBusiness size={20} /> চাকরি দেখুন</Link>
        </div>
      </div>
    </section>

    <section style={{ maxWidth: 1200, margin: "0 auto", padding: "18px 22px 28px" }}>
      <div style={{
        display: "grid",
        gridTemplateColumns: user ? "repeat(3,minmax(0,1fr))" : "repeat(4,minmax(0,1fr))",
        gap: 13
      }} className="cdb-services">
        {actions.map(a => <Link key={a.to} to={a.to} style={{
          textDecoration: "none", background: "#fff", border: "1px solid #D8E8F7",
          borderRadius: 19, padding: "19px 13px 17px", minHeight: 280,
          display: "flex", flexDirection: "column", alignItems: "center",
          justifyContent: "space-between", gap: 9, textAlign: "center",
          color: "#092F61", boxShadow: "0 5px 14px #123c6018"
        }}>
          <span style={{
            width: 92, height: 92, borderRadius: "50%", background: "#D9EEFF",
            display: "grid", placeItems: "center", color: "#0755A0"
          }}>{a.icon}</span>
          <b style={{ fontSize: 21, lineHeight: 1.35 }}>{a.title}</b>
          <span style={{ fontSize: 16, color: "#25384E", lineHeight: 1.5 }}>{a.desc}</span>
          <span style={{
            background: "#07396F", color: "#fff", padding: "10px 19px",
            borderRadius: 25, fontSize: 15, fontWeight: 900, minWidth: 145
          }}>{a.cta}　→</span>
        </Link>)}
      </div>
    </section>

    <style>{`@media(max-width:850px){.cdb-hero{min-height:520px!important;background-position:58% center!important}.cdb-services{grid-template-columns:repeat(2,minmax(0,1fr))!important}.cdb-services a{min-height:235px!important}}@media(max-width:560px){.cdb-hero{min-height:620px!important;align-items:flex-start!important;padding:25px 18px!important;background-image:linear-gradient(180deg,rgba(235,247,255,.98) 0%,rgba(235,247,255,.94) 43%,rgba(235,247,255,.1) 100%),url('${import.meta.env.BASE_URL}cdb-hero.png')!important;background-position:60% center!important}.cdb-hero>div{width:100%!important}.cdb-services{gap:10px!important}.cdb-services a{padding:14px 8px!important;min-height:225px!important}.cdb-services b{font-size:16px!important}.cdb-services span:nth-child(3){font-size:13px!important}.cdb-services span:first-child{width:66px!important;height:66px!important}.cdb-services span:first-child svg{width:30px!important;height:30px!important}}`}</style>
  </div>;
}

function Footer() {
  return <footer style={{
    background: "linear-gradient(180deg,#087BCF 0%,#07366B 20%,#062C58 100%)",
    color: "#fff", padding: "32px 20px 25px", textAlign: "center",
    borderTop: "7px solid #35B7F4", marginTop: "auto", flexShrink: 0
  }}>
    <div style={{
      maxWidth: 1100, margin: "auto", display: "flex",
      justifyContent: "space-between", alignItems: "center",
      gap: 20, flexWrap: "wrap"
    }}>
      <CarFront size={76} strokeWidth={1.4} />
      <div>
        <div style={{ fontSize: 20, fontWeight: 900 }}>© Chattogram Driver Bazar BD · চট্টগ্রাম জেলা</div>
        <div style={{ fontSize: 17, marginTop: 8 }}>বিশ্বস্ত সংযোগ, নিরাপদ ভবিষ্যৎ</div>
      </div>
      <div style={{ fontSize: 45 }}>🌉</div>
    </div>
  </footer>;
}

function Auth({ mode, refresh }) {
  const nav = useNavigate();
  const params = new URLSearchParams(window.location.hash.split("?")[1] || window.location.search);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState(params.get("role") === "owner" ? "owner" : "driver");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState(false);
  const [loading, setLoading] = useState(false);

  const [forgotMode, setForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState("email");
  const [otp, setOtp] = useState("");
  const [resetSending, setResetSending] = useState(false);

  const isRegister = mode === "register";

  useEffect(() => {
    setMsg("");
    setErr(false);
  }, [mode]);

  const passwordChecks = [
    { label: "কমপক্ষে ৮ অক্ষর", ok: password.length >= 8 },
    { label: "একটি বড় হাতের ইংরেজি অক্ষর", ok: /[A-Z]/.test(password) },
    { label: "একটি ছোট হাতের ইংরেজি অক্ষর", ok: /[a-z]/.test(password) },
    { label: "একটি সংখ্যা", ok: /[0-9]/.test(password) }
  ];
  const passwordStrong = passwordChecks.every(x => x.ok);

  const friendlyError = message => {
    const m = (message || "").toLowerCase();
    if (m.includes("invalid login credentials")) return "ইমেইল অথবা পাসওয়ার্ড ভুল হয়েছে। আবার পরীক্ষা করুন।";
    if (m.includes("email not confirmed")) return "আপনার ইমেইল এখনো যাচাই করা হয়নি। ইনবক্স থেকে ইমেইল যাচাই করুন।";
    if (m.includes("already registered") || m.includes("already been registered")) return "এই ইমেইল দিয়ে আগে থেকেই অ্যাকাউন্ট খোলা আছে।";
    if (m.includes("invalid email")) return "সঠিক ইমেইল ঠিকানা লিখুন।";
    if (m.includes("rate limit")) return "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।";
    if (m.includes("network") || m.includes("fetch")) return "ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।";
    if (m.includes("token") || m.includes("otp")) return "কোডটি ভুল অথবা মেয়াদ শেষ হয়েছে। নতুন কোড নিয়ে আবার চেষ্টা করুন।";
    if (m.includes("password")) return "পাসওয়ার্ড গ্রহণ করা যায়নি। পাসওয়ার্ডের নিয়মগুলো পরীক্ষা করুন।";
    return message || "দুঃখিত, একটি সমস্যা হয়েছে। আবার চেষ্টা করুন।";
  };

  const sendResetCode = async e => {
    e.preventDefault();
    setMsg("");
    setErr(false);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setMsg("আপনার Gmail ঠিকানা লিখুন।");
      setErr(true);
      return;
    }
    if (!isSupabaseConfigured) {
      setMsg("Supabase কনফিগার করা নেই।");
      setErr(true);
      return;
    }
    setResetSending(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
      if (error) throw error;
      setForgotStep("otp");
      setMsg("অনুরোধ পাঠানো হয়েছে। Inbox এবং Spam পরীক্ষা করুন।");
      setErr(false);
    } catch (e) {
      const details = [e?.message, e?.code, e?.status, e?.name].filter(Boolean).join(" | ");
      setMsg(details ? "Supabase Error: " + details : "অজানা সমস্যা হয়েছে।");
      setErr(true);
    } finally {
      setResetSending(false);
    }
  };

  const verifyResetCode = async e => {
    e.preventDefault();
    setMsg("");
    setErr(false);
    if (!/^\d{6,10}$/.test(otp.trim())) {
      setMsg("ইমেইলে পাওয়া সম্পূর্ণ কোডটি লিখুন।");
      setErr(true);
      return;
    }
    setResetSending(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: otp.trim(),
        type: "recovery"
      });
      if (error) throw error;
      setForgotStep("password");
      setPassword("");
      setConfirmPassword("");
      setMsg("কোড সঠিক। এখন নতুন পাসওয়ার্ড সেট করুন।");
    } catch (e) {
      setMsg(friendlyError(e.message));
      setErr(true);
    } finally {
      setResetSending(false);
    }
  };

  const saveNewPassword = async e => {
    e.preventDefault();
    setMsg("");
    setErr(false);
    if (!passwordStrong) {
      setMsg("পাসওয়ার্ডের সব শর্ত পূরণ করুন।");
      setErr(true);
      return;
    }
    if (password !== confirmPassword) {
      setMsg("দুইবার দেওয়া পাসওয়ার্ড মিলছে না।");
      setErr(true);
      return;
    }
    setResetSending(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      await supabase.auth.signOut();
      setMsg("আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।");
      setPassword("");
      setConfirmPassword("");
      setOtp("");
      setForgotMode(false);
      setForgotStep("email");
      nav("/login");
    } catch (e) {
      setMsg(friendlyError(e.message));
      setErr(true);
    } finally {
      setResetSending(false);
    }
  };

  const submit = async e => {
    e.preventDefault();
    setMsg("");
    setErr(false);

    if (!isSupabaseConfigured) {
      setMsg("Supabase কনফিগার করা নেই।");
      setErr(true);
      return;
    }
    if (loading) return;

    if (isRegister) {
      if (!name.trim()) {
        setMsg("আপনার নাম লিখুন।");
        setErr(true);
        return;
      }
      if (!isValidBdPhone(phone)) {
        setMsg("সঠিক বাংলাদেশের মোবাইল নম্বর লিখুন। যেমন: 01XXXXXXXXX");
        setErr(true);
        return;
      }
      if (!passwordStrong) {
        setMsg("পাসওয়ার্ডের সব শর্ত পূরণ করুন।");
        setErr(true);
        return;
      }
      if (password !== confirmPassword) {
        setMsg("দুইবার দেওয়া পাসওয়ার্ড মিলছে না।");
        setErr(true);
        return;
      }
    }

    setLoading(true);
    try {
      if (isRegister) {
        const cleanEmail = email.trim().toLowerCase();
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}${window.location.pathname}#/login`,
            data: {
              full_name: name.trim(),
              phone: phone.trim(),
              role
            }
          }
        });
        if (error) throw error;

        if (data.session && data.user) {
          const { error: pe } = await supabase.from("profiles").upsert({
            id: data.user.id,
            role,
            full_name: name.trim(),
            phone: phone.trim()
          }, { onConflict: "id" });
          if (pe) throw pe;
          await supabase.auth.signOut();
          await refresh();
        }

        setPassword("");
        setConfirmPassword("");
        nav("/login");
      } else {
        const { data: signInData, error } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password
        });
        if (error) throw error;

        if (signInData?.user?.id) {
          const { data: prof } = await supabase
            .from("profiles")
            .select("*")
            .eq("id", signInData.user.id)
            .maybeSingle();

          if (prof && isAccountBanned(prof)) {
            await supabase.auth.signOut();
            await refresh();
            setMsg(getBanMessage(prof));
            setErr(true);
            return;
          }

          subscribeUserToPush(signInData.user.id, { silent: true }).catch(() => {});
        }
        await refresh();
        nav("/dashboard");
      }
    } catch (e) {
      setMsg(friendlyError(e.message));
      setErr(true);
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    width: "100%", padding: 12, border: `1px solid ${C.border}`,
    borderRadius: 9, fontSize: 15, boxSizing: "border-box",
    background: "#fff"
  };
  const labelStyle = {
    display: "grid", gap: 6, fontWeight: 600, color: C.navy, fontSize: 14
  };
  const toggleStyle = {
    position: "absolute", right: 10, top: "50%",
    transform: "translateY(-50%)", border: 0,
    background: "transparent", color: C.navy,
    cursor: "pointer", fontWeight: 700
  };

  if (!isRegister && forgotMode) {
    return <div style={centerPage}>
      <form
        onSubmit={
          forgotStep === "email" ? sendResetCode :
          forgotStep === "otp" ? verifyResetCode : saveNewPassword
        }
        style={authBox}
      >
        <h1 style={{ margin: 0, color: C.navy }}>পাসওয়ার্ড রিসেট</h1>

        {forgotStep === "email" && <>
          <p style={{ margin: 0, color: C.muted, lineHeight: 1.7 }}>
            আপনার অ্যাকাউন্টে ব্যবহার করা Gmail ঠিকানাটি লিখুন। আমরা সেখানে ৬ সংখ্যার কোড পাঠাব।
          </p>
          <label style={labelStyle}>
            Gmail ঠিকানা
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="example@gmail.com"
              required
              style={inputStyle}
            />
          </label>
          <Btn type="submit" disabled={resetSending}>
            {resetSending ? "কোড পাঠানো হচ্ছে..." : "ওকে — কোড পাঠান"}
          </Btn>
        </>}

        {forgotStep === "otp" && <>
          <p style={{ margin: 0, color: C.muted, lineHeight: 1.7 }}>
            এই ইমেইলে কোড পাঠানো হয়েছে:
            <b style={{ display: "block", color: C.navy, overflowWrap: "anywhere" }}>{email}</b>
            Gmail থেকে পাওয়া ৬ সংখ্যার কোডটি লিখুন।
          </p>
          <label style={labelStyle}>
            ৬ সংখ্যার কোড
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={10}
              value={otp}
              onChange={e => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="123456"
              required
              style={{ ...inputStyle, letterSpacing: 8, textAlign: "center", fontSize: 22 }}
            />
          </label>
          <Btn type="submit" disabled={resetSending}>
            {resetSending ? "যাচাই হচ্ছে..." : "ওকে — কোড যাচাই করুন"}
          </Btn>
          <Btn tone="light" onClick={() => {
            setForgotStep("email");
            setOtp("");
            setMsg("");
            setErr(false);
          }}>অন্য Gmail ব্যবহার করুন</Btn>
        </>}

        {forgotStep === "password" && <>
          <p style={{ margin: 0, color: C.muted }}>
            কোড যাচাই হয়েছে। এখন আপনার নতুন পাসওয়ার্ড লিখুন।
          </p>
          <label style={labelStyle}>
            নতুন পাসওয়ার্ড
            <div style={{ position: "relative" }}>
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="নতুন পাসওয়ার্ড"
                required
                style={{ ...inputStyle, paddingRight: 75 }}
              />
              <button type="button" onClick={() => setShowPassword(!showPassword)}
                style={toggleStyle}>{showPassword ? "লুকান" : "দেখুন"}</button>
            </div>
          </label>

          <div style={{
            display: "grid", gap: 5, padding: 10,
            background: "#F3F8FE", borderRadius: 9, fontSize: 12
          }}>
            <strong style={{ color: C.navy }}>পাসওয়ার্ডের শর্ত</strong>
            {passwordChecks.map((x, i) => <div key={i} style={{ color: x.ok ? "#16834A" : "#777" }}>
              {x.ok ? "✓" : "○"} {x.label}
            </div>)}
          </div>

          <label style={labelStyle}>
            নতুন পাসওয়ার্ড আবার লিখুন
            <div style={{ position: "relative" }}>
              <input
                type={showConfirm ? "text" : "password"}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="একই পাসওয়ার্ড আবার লিখুন"
                required
                style={{ ...inputStyle, paddingRight: 75 }}
              />
              <button type="button" onClick={() => setShowConfirm(!showConfirm)}
                style={toggleStyle}>{showConfirm ? "লুকান" : "দেখুন"}</button>
            </div>
          </label>
          {confirmPassword && <span style={{
            color: password === confirmPassword ? "#16834A" : "#D32F2F",
            fontSize: 12
          }}>
            {password === confirmPassword ? "✓ পাসওয়ার্ড মিলেছে" : "✕ পাসওয়ার্ড মিলছে না"}
          </span>}
          <Btn type="submit" disabled={resetSending}>
            {resetSending ? "পাসওয়ার্ড পরিবর্তন হচ্ছে..." : "ওকে — পাসওয়ার্ড পরিবর্তন করুন"}
          </Btn>
        </>}

        <Notice text={msg} error={err} />

        <button type="button" onClick={() => {
          setForgotMode(false);
          setForgotStep("email");
          setOtp("");
          setPassword("");
          setConfirmPassword("");
          setMsg("");
          setErr(false);
        }} style={{
          border: 0, background: "transparent", color: C.navy2,
          fontWeight: 700, cursor: "pointer", padding: 6
        }}>← লগইনে ফিরে যান</button>
      </form>
    </div>;
  }

  return <div style={centerPage}>
    <form onSubmit={submit} style={authBox}>
      <h1 style={{ marginTop: 0, color: C.navy }}>
        {isRegister ? "নতুন অ্যাকাউন্ট" : "লগইন"}
      </h1>

      {isRegister && <>
        <label style={labelStyle}>
          অ্যাকাউন্টের ধরন
          <select value={role} onChange={e => setRole(e.target.value)} style={inputStyle}>
            <option value="driver">ড্রাইভার</option>
            <option value="owner">গাড়ির মালিক</option>
          </select>
        </label>

        <label style={labelStyle}>
          আপনার নাম
          <input value={name} onChange={e => setName(e.target.value)}
            placeholder="আপনার পূর্ণ নাম" required style={inputStyle} />
        </label>

        <label style={labelStyle}>
          মোবাইল নম্বর
          <input type="tel" value={phone} onChange={e => setPhone(e.target.value)}
            placeholder="01XXXXXXXXX" required style={inputStyle} />
        </label>
      </>}

      <label style={labelStyle}>
        ইমেইল
        <input type="email" value={email} onChange={e => setEmail(e.target.value)}
          placeholder="example@gmail.com" required style={inputStyle} />
      </label>

      <label style={labelStyle}>
        পাসওয়ার্ড
        <div style={{ position: "relative" }}>
          <input type={showPassword ? "text" : "password"}
            value={password} onChange={e => setPassword(e.target.value)}
            placeholder="আপনার পাসওয়ার্ড" required
            style={{ ...inputStyle, paddingRight: 75 }} />
          <button type="button" onClick={() => setShowPassword(!showPassword)}
            style={toggleStyle}>{showPassword ? "লুকান" : "দেখুন"}</button>
        </div>
      </label>

      {isRegister && <>
        <div style={{
          display: "grid", gap: 5, padding: 10,
          background: "#F3F8FE", borderRadius: 9, fontSize: 12
        }}>
          <strong style={{ color: C.navy }}>পাসওয়ার্ডের শক্তি</strong>
          {passwordChecks.map((x, i) => <div key={i} style={{ color: x.ok ? "#16834A" : "#777" }}>
            {x.ok ? "✓" : "○"} {x.label}
          </div>)}
        </div>

        <label style={labelStyle}>
          পাসওয়ার্ড আবার লিখুন
          <div style={{ position: "relative" }}>
            <input type={showConfirm ? "text" : "password"}
              value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)}
              placeholder="একই পাসওয়ার্ড আবার লিখুন" required
              style={{ ...inputStyle, paddingRight: 75 }} />
            <button type="button" onClick={() => setShowConfirm(!showConfirm)}
              style={toggleStyle}>{showConfirm ? "লুকান" : "দেখুন"}</button>
          </div>
          {confirmPassword && <span style={{
            color: password === confirmPassword ? "#16834A" : "#D32F2F",
            fontSize: 12
          }}>
            {password === confirmPassword ? "✓ পাসওয়ার্ড মিলেছে" : "✕ পাসওয়ার্ড মিলছে না"}
          </span>}
        </label>
      </>}

      <Btn type="submit" disabled={loading}>
        {loading ? "অপেক্ষা করুন..." : isRegister ? "রেজিস্ট্রেশন করুন" : "লগইন করুন"}
      </Btn>

      {!isRegister && <button type="button" onClick={() => {
        setForgotMode(true);
        setForgotStep("email");
        setMsg("");
        setErr(false);
        setPassword("");
      }} style={{
        border: 0, background: "transparent", color: C.navy2,
        fontWeight: 700, cursor: "pointer", textAlign: "left", padding: "5px 0"
      }}>
        পাসওয়ার্ড ভুলে গেছেন? এখানে চাপুন
      </button>}

      <Notice text={msg} error={err} />

      <p style={{ marginBottom: 0 }}>
        {isRegister
          ? <Link to="/login">আগে অ্যাকাউন্ট আছে? লগইন করুন</Link>
          : <Link to="/register">নতুন অ্যাকাউন্ট খুলুন</Link>}
      </p>
    </form>
  </div>;
}

function ResetPassword() {
  const nav = useNavigate();
  return <div style={centerPage}>
    <div style={authBox}>
      <h2 style={{ color: C.navy, margin: 0 }}>পাসওয়ার্ড রিসেট</h2>
      <Notice text="লগইন পেজে গিয়ে ‘পাসওয়ার্ড ভুলে গেছেন?’ বাটনে চাপ দিয়ে নতুন কোড নিন।" />
      <Btn onClick={() => nav("/login")}>লগইন পেজে যান</Btn>
    </div>
  </div>;
}

const centerPage = { minHeight: "65vh", display: "grid", placeItems: "center", padding: 16 };
const authBox = {
  background: "#fff", border: `1px solid ${C.border}`, borderRadius: 14,
  padding: 22, width: "min(100%,430px)", display: "grid", gap: 13
};

function GuestJobPost({ user }) {
  const navigate = useNavigate();
  const [postType, setPostType] = useState("job");
  const [form, setForm] = useState({
    owner_name: "",
    owner_phone: "",
    title: "ড্রাইভার",
    vehicle_type: "কার",
    location: "",
    start_location: "",
    destination: "চট্টগ্রাম সিটি",
    duty_date: "",
    start_time: "",
    end_time: "",
    duration_hours: "",
    salary: "",
    pay: "",
    morning_duty_time: "",
    night_duty_time: "",
    meal_option: "দুপুর লাঞ্চ",
    description: ""
  });
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState(false);

  useEffect(() => {
    if (user) {
      navigate("/dashboard", { replace: true });
    }
  }, [user, navigate]);

  if (user) return null;

  const handleSubmit = async e => {
    e.preventDefault();
    setMsg("");
    setErr(false);

    if (!isSupabaseConfigured) {
      setMsg("Supabase কনফিগার করা নেই।");
      setErr(true);
      return;
    }

    if (!form.owner_name.trim()) {
      setMsg("মালিকের নাম লিখুন।");
      setErr(true);
      return;
    }

    if (!isValidBdPhone(form.owner_phone)) {
      setMsg("সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন (যেমন: 01XXXXXXXXX)।");
      setErr(true);
      return;
    }

    if (!form.location.trim()) {
      setMsg(postType === "job" ? "কর্মস্থল লিখুন।" : "এলাকা লিখুন।");
      setErr(true);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        post_type: postType,
        owner_name: form.owner_name.trim(),
        owner_phone: form.owner_phone.trim(),
        title: postType === "job" ? (form.title || "ড্রাইভার") : null,
        vehicle_type: form.vehicle_type || "কার",
        location: form.location.trim(),
        start_location: postType === "substitute_duty" ? (form.start_location.trim() || null) : null,
        destination: postType === "substitute_duty" ? (form.destination || "চট্টগ্রাম সিটি") : null,
        duty_date: postType === "substitute_duty" && form.duty_date ? form.duty_date : null,
        start_time: postType === "substitute_duty" && form.start_time ? format12HourTime(form.start_time) : null,
        end_time: postType === "substitute_duty" && form.end_time ? format12HourTime(form.end_time) : null,
        duration_hours: postType === "substitute_duty" && form.duration_hours !== "" ? Number(form.duration_hours) : null,
        salary: postType === "job" && form.salary !== "" ? Number(form.salary) : null,
        pay: postType === "substitute_duty" && form.pay !== "" ? Number(form.pay) : null,
        morning_duty_time: postType === "job" && form.morning_duty_time.trim() ? format12HourTime(form.morning_duty_time.trim()) : null,
        night_duty_time: postType === "job" && form.night_duty_time.trim() ? format12HourTime(form.night_duty_time.trim()) : null,
        meal_option: postType === "job" ? (form.meal_option || "দুপুর লাঞ্চ") : null,
        description: form.description.trim() || null,
        status: "pending"
      };

      const { error } = await supabase.from("guest_job_posts").insert(payload);
      if (error) throw error;

      setMsg("আপনার পোস্টটি যাচাইয়ের জন্য জমা হয়েছে। অ্যাডমিন অনুমোদনের পর ওয়েবসাইটে প্রকাশিত হবে।");
      setErr(false);
      setForm({
        owner_name: "",
        owner_phone: "",
        title: "ড্রাইভার",
        vehicle_type: "কার",
        location: "",
        start_location: "",
        destination: "চট্টগ্রাম সিটি",
        duty_date: "",
        start_time: "",
        end_time: "",
        duration_hours: "",
        salary: "",
        pay: "",
        morning_duty_time: "",
        night_duty_time: "",
        meal_option: "দুপুর লাঞ্চ",
        description: ""
      });
    } catch (e) {
      setMsg(e.message || "পোস্ট জমা দেওয়া যায়নি।");
      setErr(true);
    } finally {
      setSubmitting(false);
    }
  };

  return <div style={mainStyle}>
    <Panel title="রেজিস্ট্রেশন ছাড়া মালিকের চাকরি পোস্ট">
      <p style={{ color: C.muted, marginTop: 0, lineHeight: 1.6 }}>
        মালিকের নাম ও বৈধ মোবাইল নম্বর দিয়ে পোস্ট জমা দিন। অ্যাডমিন অনুমোদনের পর পোস্টটি মূল তালিকায় প্রকাশ করা হবে।
      </p>

      <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={() => setPostType("job")}
          style={{
            padding: "9px 14px", borderRadius: 9, border: `1px solid ${C.border}`,
            background: postType === "job" ? C.navy : "#fff",
            color: postType === "job" ? "#fff" : C.navy,
            fontWeight: 700, cursor: "pointer"
          }}
        >স্থায়ী চাকরি পোস্ট</button>

        <button
          type="button"
          onClick={() => setPostType("substitute_duty")}
          style={{
            padding: "9px 14px", borderRadius: 9, border: `1px solid ${C.border}`,
            background: postType === "substitute_duty" ? C.navy : "#fff",
            color: postType === "substitute_duty" ? "#fff" : C.navy,
            fontWeight: 700, cursor: "pointer"
          }}
        >বদলি ডিউটি পোস্ট</button>
      </div>

      <form onSubmit={handleSubmit} style={formGrid}>
        <Field
          label="মালিকের নাম"
          value={form.owner_name}
          onChange={e => setForm({ ...form, owner_name: e.target.value })}
          placeholder="আপনার পূর্ণ নাম"
          required
        />

        <Field
          label="মোবাইল নম্বর"
          type="tel"
          value={form.owner_phone}
          onChange={e => setForm({ ...form, owner_phone: e.target.value })}
          placeholder="01XXXXXXXXX"
          required
        />

        {postType === "job" ? <>
          <SelectField
            label="পদের নাম"
            value={form.title}
            onChange={e => setForm({ ...form, title: e.target.value })}
            options={JOB_POSITION_OPTIONS}
          />

          <SelectField
            label="গাড়ির ধরন"
            value={form.vehicle_type}
            onChange={e => setForm({ ...form, vehicle_type: e.target.value })}
            options={VEHICLE_TYPE_OPTIONS}
          />

          <Field
            label="কর্মস্থল"
            value={form.location}
            onChange={e => setForm({ ...form, location: e.target.value })}
            required
          />

          <Field
            label="মাসিক বেতন"
            type="number"
            value={form.salary}
            onChange={e => setForm({ ...form, salary: e.target.value })}
          />

          <Clock12Picker
            label="সকালের ডিউটি সময়"
            value={form.morning_duty_time}
            onChange={val => setForm({ ...form, morning_duty_time: val })}
          />

          <Clock12Picker
            label="রাতের ডিউটি সময়"
            value={form.night_duty_time}
            onChange={val => setForm({ ...form, night_duty_time: val })}
          />

          <SelectField
            label="খাবার"
            value={form.meal_option}
            onChange={e => setForm({ ...form, meal_option: e.target.value })}
            options={MEAL_OPTIONS}
          />
        </> : <>
          <SelectField
            label="গাড়ির ধরন"
            value={form.vehicle_type}
            onChange={e => setForm({ ...form, vehicle_type: e.target.value })}
            options={VEHICLE_TYPE_OPTIONS}
          />

          <Field
            label="এলাকা"
            value={form.location}
            onChange={e => setForm({ ...form, location: e.target.value })}
            required
          />

          <Field
            label="শুরুর স্থান"
            value={form.start_location}
            onChange={e => setForm({ ...form, start_location: e.target.value })}
          />

          <SelectField
            label="গন্তব্য"
            value={form.destination}
            onChange={e => setForm({ ...form, destination: e.target.value })}
            options={DESTINATION_OPTIONS}
          />

          <Field
            label="ডিউটির তারিখ"
            type="date"
            value={form.duty_date}
            onChange={e => setForm({ ...form, duty_date: e.target.value })}
          />

          <Clock12Picker
            label="শুরু"
            value={form.start_time}
            onChange={val => setForm({ ...form, start_time: val })}
          />

          <Clock12Picker
            label="শেষ"
            value={form.end_time}
            onChange={val => setForm({ ...form, end_time: val })}
          />

          <SelectField
            label="ঘণ্টা"
            value={form.duration_hours}
            onChange={e => setForm({ ...form, duration_hours: e.target.value })}
            options={DUTY_HOUR_OPTIONS}
          />

          <Field
            label="মোট পারিশ্রমিক"
            type="number"
            value={form.pay}
            onChange={e => setForm({ ...form, pay: e.target.value })}
          />
        </>}

        <Field
          label="বিস্তারিত বিবরণ"
          as="textarea"
          value={form.description}
          onChange={e => setForm({ ...form, description: e.target.value })}
        />

        <div style={{ gridColumn: "1/-1" }}>
          <Btn type="submit" disabled={submitting}>
            {submitting ? "জমা দেওয়া হচ্ছে..." : "পোস্ট জমা দিন"}
          </Btn>
        </div>
      </form>

      <Notice text={msg} error={err} />
    </Panel>
  </div>;
}

function ListingPage({ kind, user }) {
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(true);
  const [msg, setMsg] = useState("");
  const [msgErr, setMsgErr] = useState(false);
  const [selectedPost, setSelectedPost] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);

  const table = kind === "jobs" ? "jobs" : "substitute_duties";
  const listingType = kind === "jobs" ? "job" : "substitute_duty";

  useEffect(() => {
    let active = true;

    (async () => {
      setBusy(true);
      setMsg("");
      setMsgErr(false);

      const { data, error } = await supabase
        .from(table)
        .select("*")
        .eq("status", "open")
        .order("created_at", { ascending: false });

      if (!active) return;

      if (error) {
        setMsg(error.message);
        setMsgErr(true);
      } else {
        setItems(data || []);
      }

      setBusy(false);
    })();

    return () => {
      active = false;
    };
  }, [table]);

  const apply = async item => {
    setMsg("");
    setMsgErr(false);

    if (!user) {
      setMsg("আবেদন করতে আগে লগইন করুন।");
      setMsgErr(true);
      return;
    }

    const appPayload = {
      listing_type: listingType,
      listing_id: item.id,
      driver_id: user.id,
      message: ""
    };

    const { error } = await supabase
      .from("applications")
      .insert(appPayload);

    if (error?.code === "23505") {
      setMsg("আপনি ইতিমধ্যে এই চাকরিতে আবেদন করেছেন।");
      setMsgErr(true);
    } else if (error) {
      setMsg(error.message);
      setMsgErr(true);
    } else {
      invokeSendPush({
        event: "new_application",
        target_user_id: item.owner_id,
        title: "নতুন আবেদন এসেছে",
        message: `${item.title || item.vehicle_type || "পোস্ট"}-এ একটি নতুন আবেদন জমা পড়েছে।`,
        record: { ...appPayload, owner_id: item.owner_id }
      });
      setMsg("আবেদন সফলভাবে পাঠানো হয়েছে।");
      setMsgErr(false);
    }
  };

  return (
    <div style={mainStyle}>
      <h1>{kind === "jobs" ? "ড্রাইভার চাকরি" : "বদলি ডিউটি"}</h1>

      <Notice text={msg} error={msgErr} />

      {busy ? "লোড হচ্ছে..." : items.length === 0 ? "এখনো কোনো পোস্ট নেই।" :
        <div style={cardsGrid}>
          {items.map(x => (
            <article key={x.id} style={cardStyle}>
              <h3>{x.title || `${x.vehicle_type || "গাড়ি"} ডিউটি`}</h3>

              <p>
                <MapPin size={15} /> {x.location || x.start_location || "ঠিকানা উল্লেখ নেই"}
              </p>

              {x.destination && <p>গন্তব্য: {x.destination}</p>}

              {x.duty_date && <p>তারিখ: {x.duty_date}</p>}

              {(x.start_time || x.end_time) && (
                <p>
                  সময়: {format12HourTime(x.start_time)}
                  {x.start_time && x.end_time ? " - " : ""}
                  {format12HourTime(x.end_time)}
                </p>
              )}

              <p>বেতন: <b>{money(x.salary ?? x.pay)}</b></p>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                <Btn onClick={() => apply(x)} disabled={!user}>
                  আবেদন করুন
                </Btn>
                <Btn tone="light" onClick={() => setSelectedPost(x)}>
                  বিস্তারিত
                </Btn>
                {x.owner_id && user && x.owner_id !== user.id && (
                  <Btn
                    tone="light"
                    onClick={() => setReportTarget({
                      userId: x.owner_id,
                      role: "owner",
                      name: x.owner_name || x.title || "মালিক"
                    })}
                    style={{ color: C.red }}
                  >
                    <Flag size={14} /> অভিযোগ করুন
                  </Btn>
                )}
              </div>
            </article>
          ))}
        </div>
      }

      <DetailsModal
        isOpen={!!selectedPost}
        title={selectedPost ? (selectedPost.title || `${selectedPost.vehicle_type || "গাড়ি"} ডিউটি`) : "বিস্তারিত"}
        onClose={() => setSelectedPost(null)}
      >
        {selectedPost && <PostDetailsBody item={selectedPost} kind={kind} />}
      </DetailsModal>

      <ReportModal
        target={reportTarget}
        reporterUser={user}
        onClose={() => setReportTarget(null)}
        onSubmitted={text => {
          setMsg(text);
          setMsgErr(false);
        }}
      />
    </div>
  );
}

function DriverSearch({ user }) {
  const [drivers, setDrivers] = useState([]);
  const [msg, setMsg] = useState("");
  const [msgErr, setMsgErr] = useState(false);
  const [reportTarget, setReportTarget] = useState(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.rpc("get_public_driver_profiles");
      if (error) {
        setMsg(error.message);
        setMsgErr(true);
      } else {
        setDrivers(dedupeDrivers(data));
      }
    })();
  }, []);

  return <div style={mainStyle}>
    <h1>অভিজ্ঞ ড্রাইভার খুঁজুন</h1>
    <Notice text={msg} error={msgErr} />
    <p style={{ color: C.muted }}>শুধু ড্রাইভারের প্রকাশ্য তথ্য দেখানো হবে। ব্যক্তিগত তথ্য অনুমতি ছাড়া প্রকাশ করা হবে না।</p>
    <div style={cardsGrid}>
      {drivers.map(d => <article key={d.driver_id} style={cardStyle}>
        {d.photo_path && <img src={publicPhoto(d.photo_path)} alt="ড্রাইভার" style={{
          width: 82, height: 82, objectFit: "cover", borderRadius: "50%"
        }} />}
        <h3>{d.full_name || "নাম দেওয়া হয়নি"}</h3>
        <p>{d.experience_years || 0} বছর অভিজ্ঞতা</p>
        <p>{d.skills || "দক্ষতা উল্লেখ নেই"}</p>
        <p><MapPin size={14} /> {d.address || "ঠিকানা নেই"}</p>
        {user && d.driver_id !== user.id && (
          <div style={{ marginTop: 4 }}>
            <Btn
              tone="light"
              onClick={() => setReportTarget({
                userId: d.driver_id,
                role: "driver",
                name: d.full_name || "ড্রাইভার"
              })}
              style={{ color: C.red, padding: "7px 11px", fontSize: 13 }}
            >
              <Flag size={14} /> অভিযোগ করুন
            </Btn>
          </div>
        )}
      </article>)}
    </div>

    <ReportModal
      target={reportTarget}
      reporterUser={user}
      onClose={() => setReportTarget(null)}
      onSubmitted={text => {
        setMsg(text);
        setMsgErr(false);
      }}
    />
  </div>;
}

function AdminPanel({ user, profile }) {
  const [activeTab, setActiveTab] = useState("posts");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState(false);

  const [guestPosts, setGuestPosts] = useState([]);
  const [driverProfiles, setDriverProfiles] = useState([]);
  const [driverDetailsMap, setDriverDetailsMap] = useState({});
  const [ownerProfiles, setOwnerProfiles] = useState([]);
  const [reports, setReports] = useState([]);
  const [profilesById, setProfilesById] = useState({});

  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedDocs, setSelectedDocs] = useState({ cvUrl: "", licenseUrl: "", photoUrl: "" });
  const [loadingDocs, setLoadingDocs] = useState(false);

  const [actionDrafts, setActionDrafts] = useState({});

  const authorized = isAdminUser(user, profile);

  const loadAdminData = async () => {
    if (!authorized) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [gpRes, profRes, ddRes, repRes] = await Promise.all([
        supabase.from("guest_job_posts").select("*").order("created_at", { ascending: false }),
        supabase.from("profiles").select("*").order("created_at", { ascending: false }),
        supabase.from("driver_details").select("*"),
        supabase.from("reports").select("*").order("created_at", { ascending: false })
      ]);

      if (gpRes.error) throw gpRes.error;
      if (profRes.error) throw profRes.error;
      if (ddRes.error) throw ddRes.error;

      const allProf = profRes.data || [];
      const pMap = {};
      for (const p of allProf) {
        if (p?.id) pMap[p.id] = p;
      }

      const dMap = {};
      for (const dd of (ddRes.data || [])) {
        if (dd?.driver_id) dMap[dd.driver_id] = dd;
      }

      const driversList = allProf.filter(p => String(p.role || "").toLowerCase() === "driver");
      const ownersList = allProf.filter(p => String(p.role || "").toLowerCase() === "owner");

      setGuestPosts(gpRes.data || []);
      setProfilesById(pMap);
      setDriverDetailsMap(dMap);
      setDriverProfiles(driversList);
      setOwnerProfiles(ownersList);
      setReports(repRes.error ? [] : (repRes.data || []));
    } catch (e) {
      setMsg(e.message || "অ্যাডমিন ডেটা লোড করা যায়নি।");
      setErr(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, [user?.id, profile?.role]);

  if (!authorized) {
    return (
      <Panel title="অ্যাক্সেস সীমাবদ্ধ">
        <Notice text="শুধুমাত্র নির্ধারিত অ্যাডমিন অ্যাকাউন্ট থেকে এই প্যানেল দেখা যাবে।" error />
      </Panel>
    );
  }

  const handleApproveGuestPost = async id => {
    setMsg("");
    setErr(false);
    const { error } = await supabase.rpc("approve_guest_job_post", { p_post_id: id });
    if (error) {
      setMsg(error.message);
      setErr(true);
    } else {
      setMsg("গেস্ট পোস্ট অনুমোদন করে মূল তালিকায় প্রকাশ করা হয়েছে।");
      setErr(false);
      await loadAdminData();
    }
  };

  const handleRejectGuestPost = async id => {
    setMsg("");
    setErr(false);
    const { error } = await supabase.rpc("reject_guest_job_post", { p_post_id: id });
    if (error) {
      setMsg(error.message);
      setErr(true);
    } else {
      setMsg("গেস্ট পোস্ট বাতিল করা হয়েছে।");
      setErr(false);
      await loadAdminData();
    }
  };

  const openUserDetails = async p => {
    const dd = driverDetailsMap[p.id] || null;
    setSelectedUser({ profile: p, details: dd });
    setSelectedDocs({
      cvUrl: "",
      licenseUrl: "",
      photoUrl: p.photo_path ? publicPhoto(p.photo_path) : ""
    });
    setLoadingDocs(true);
    try {
      const [cvUrl, licenseUrl] = await Promise.all([
        dd?.cv_path ? resolvePrivateUrl(dd.cv_path) : Promise.resolve(""),
        dd?.license_path ? resolvePrivateUrl(dd.license_path) : Promise.resolve("")
      ]);
      setSelectedDocs(prev => ({ ...prev, cvUrl, licenseUrl }));
    } finally {
      setLoadingDocs(false);
    }
  };

  const applyModerationStage = async (targetUserId, stage, reportId = null) => {
    if (!targetUserId) return;
    setMsg("");
    setErr(false);

    const draft = actionDrafts[targetUserId] || {};
    const customWarning = (draft.warning || "").trim();

    let nextStatus = "active";
    let banMsg = null;
    let warnMsg = null;
    let notifTitle = "";
    let notifBody = "";
    let successText = "";

    if (stage === "warning") {
      nextStatus = "warned";
      warnMsg = customWarning || "আপনার অ্যাকাউন্টের বিরুদ্ধে রিপোর্ট পাওয়া গেছে। নিয়ম মেনে চলুন।";
      notifTitle = "অ্যাডমিন সতর্কবার্তা";
      notifBody = warnMsg;
      successText = "সতর্ক মেসেজ পাঠানো ও রেকর্ড করা হয়েছে।";
    } else if (stage === "temp_ban") {
      nextStatus = "temp_banned";
      banMsg = BAN_CONTACT_MESSAGE;
      notifTitle = "অ্যাকাউন্ট সাময়িক ব্যান্ড";
      notifBody = BAN_CONTACT_MESSAGE;
      successText = "আইডি সাময়িক ব্যান্ড করা হয়েছে।";
    } else if (stage === "final_reject") {
      nextStatus = "rejected";
      banMsg = `${BAN_CONTACT_MESSAGE} (রেজিস্ট্রেশন বাতিল/রিজেক্ট করা হয়েছে)`;
      notifTitle = "রেজিস্ট্রেশন বাতিল করা হয়েছে";
      notifBody = banMsg;
      successText = "আইডি ফাইনাল রিজেক্ট / বাতিল করা হয়েছে।";
    } else if (stage === "unban") {
      nextStatus = "active";
      banMsg = null;
      warnMsg = null;
      notifTitle = "অ্যাকাউন্ট পুনরায় চালু হয়েছে";
      notifBody = "আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক পুনরায় খুলে দেওয়া হয়েছে।";
      successText = "আইডি পুনরায় খুলে দেওয়া হয়েছে।";
    }

    try {
      const updatePayload = {
        verification_status: nextStatus,
        warning_message: warnMsg,
        ban_message: banMsg
      };

      const { error: pErr } = await supabase
        .from("profiles")
        .update(updatePayload)
        .eq("id", targetUserId);

      if (pErr) {
        const { error: fallbackErr } = await supabase
          .from("profiles")
          .update({ verification_status: nextStatus })
          .eq("id", targetUserId);
        if (fallbackErr) throw fallbackErr;
      }

      if (reportId) {
        await supabase
          .from("reports")
          .update({ status: stage === "unban" ? "restored" : stage })
          .eq("id", reportId);
      }

      await supabase.from("notifications").insert({
        user_id: targetUserId,
        title: notifTitle,
        message: notifBody
      });

      invokeSendPush({
        event: `moderation_${stage}`,
        target_user_id: targetUserId,
        title: notifTitle,
        message: notifBody,
        record: { user_id: targetUserId, stage }
      });

      setMsg(successText);
      setErr(false);
      await loadAdminData();
      if (selectedUser?.profile?.id === targetUserId) {
        setSelectedUser(prev => prev ? {
          ...prev,
          profile: { ...prev.profile, ...updatePayload }
        } : null);
      }
    } catch (e) {
      setMsg(e.message || "ব্যবস্থা নেওয়া যায়নি।");
      setErr(true);
    }
  };

  const renderUserModerationControls = p => {
    const st = p.verification_status || "active";
    const draft = actionDrafts[p.id] || {};
    return (
      <div style={{ display: "grid", gap: 8, marginTop: 10, width: "100%" }}>
        <div style={{ fontSize: 12 }}>
          <b>বর্তমান অবস্থা:</b> <span style={{
            color: isAccountBanned(p) ? C.red : st === "warned" ? C.amber : C.green,
            fontWeight: 800
          }}>{st}</span>
          {p.warning_message && (
            <div style={{ color: C.amber, marginTop: 2 }}>সতর্কতা: {p.warning_message}</div>
          )}
        </div>

        <input
          type="text"
          placeholder="সতর্ক মেসেজ লিখুন (ঐচ্ছিক)..."
          value={draft.warning || ""}
          onChange={e => setActionDrafts(prev => ({
            ...prev,
            [p.id]: { ...prev[p.id], warning: e.target.value }
          }))}
          style={{
            padding: "8px 10px", border: `1px solid ${C.border}`,
            borderRadius: 8, fontSize: 13, width: "100%", boxSizing: "border-box"
          }}
        />

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Btn
            tone="amber"
            onClick={() => applyModerationStage(p.id, "warning")}
            style={{ padding: "7px 10px", fontSize: 12 }}
          >
            <AlertTriangle size={13} /> সতর্ক মেসেজ
          </Btn>
          <Btn
            tone="red"
            onClick={() => applyModerationStage(p.id, "temp_ban")}
            style={{ padding: "7px 10px", fontSize: 12 }}
          >
            <Ban size={13} /> সাময়িক ব্যান্ড
          </Btn>
          <Btn
            tone="red"
            onClick={() => applyModerationStage(p.id, "final_reject")}
            style={{ padding: "7px 10px", fontSize: 12 }}
          >
            <UserX size={13} /> ফাইনাল রিজেক্ট
          </Btn>
          {isAccountBanned(p) && (
            <Btn
              tone="green"
              onClick={() => applyModerationStage(p.id, "unban")}
              style={{ padding: "7px 10px", fontSize: 12 }}
            >
              <CheckCircle2 size={13} /> খুলে দিন
            </Btn>
          )}
        </div>
      </div>
    );
  };

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>অ্যাডমিন প্যানেল</h1>
      <Notice text={msg} error={err} />

      <Panel
        title="অ্যাডমিন নিয়ন্ত্রণ কক্ষ"
        right={<span style={{ color: C.muted, fontSize: 13 }}>{user?.email}</span>}
      >
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {[
            ["posts", `পোস্ট অনুমোদন (${guestPosts.filter(x => x.status === "pending").length})`],
            ["drivers", `ড্রাইভার (${driverProfiles.length})`],
            ["owners", `ওনার (${ownerProfiles.length})`],
            ["reports", `রিপোর্ট ও ব্যান্ড (${reports.length})`]
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              style={{
                padding: "9px 13px",
                borderRadius: 9,
                border: `1px solid ${C.border}`,
                background: activeTab === key ? C.navy : "#fff",
                color: activeTab === key ? "#fff" : C.navy,
                fontWeight: 700,
                cursor: "pointer"
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </Panel>

      {loading ? (
        <Panel title="লোড হচ্ছে...">তথ্য আনা হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন।</Panel>
      ) : (
        <>
          {activeTab === "posts" && (
            <Panel title="অপেক্ষমাণ ও পর্যালোচনার পোস্টসমূহ">
              {guestPosts.length ? guestPosts.map(gp => (
                <div key={gp.id} style={listRow}>
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <b>
                      {gp.post_type === "job" ? "স্থায়ী চাকরি" : "বদলি ডিউটি"} — {gp.title || gp.vehicle_type}
                    </b>
                    <p style={{ margin: "4px 0" }}>
                      মালিক: <b>{gp.owner_name}</b> · মোবাইল: <b>{gp.owner_phone}</b>
                    </p>
                    <p style={{ margin: "4px 0" }}>
                      এলাকা/কর্মস্থল: {gp.location} · বেতন/পারিশ্রমিক: {money(gp.salary ?? gp.pay)} · অবস্থা: <b>{gp.status}</b>
                    </p>
                    {gp.description && <p style={{ margin: "4px 0", color: C.muted }}>{gp.description}</p>}
                  </div>

                  {gp.status === "pending" && (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <Btn tone="green" onClick={() => handleApproveGuestPost(gp.id)}>Approve</Btn>
                      <Btn tone="red" onClick={() => handleRejectGuestPost(gp.id)}>Reject</Btn>
                    </div>
                  )}
                </div>
              )) : "কোনো পোস্ট নেই।"}
            </Panel>
          )}

          {activeTab === "drivers" && (
            <Panel title="রেজিস্টার্ড ড্রাইভার তালিকা">
              {driverProfiles.length ? (
                <div style={cardsGrid}>
                  {driverProfiles.map(dp => {
                    const dd = driverDetailsMap[dp.id];
                    return (
                      <article key={dp.id} style={cardStyle}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          {dp.photo_path && (
                            <img
                              src={publicPhoto(dp.photo_path)}
                              alt={dp.full_name || "ড্রাইভার"}
                              style={{ width: 54, height: 54, borderRadius: "50%", objectFit: "cover" }}
                            />
                          )}
                          <div>
                            <h3 style={{ margin: 0 }}>{dp.full_name || "নাম নেই"}</h3>
                            <small style={{ color: C.muted }}>{dp.phone || "ফোন নেই"}</small>
                          </div>
                        </div>
                        <p style={{ margin: 0 }}>
                          <b>স্ট্যাটাস:</b> {dp.verification_status || "active"} · <b>অভিজ্ঞতা:</b> {dd?.experience_years || 0} বছর
                        </p>
                        <p style={{ margin: 0 }}><b>দক্ষতা:</b> {dd?.skills || "নেই"}</p>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                          <Btn tone="light" onClick={() => openUserDetails(dp)} style={{ padding: "7px 11px", fontSize: 13 }}>
                            <Users size={14} /> বিস্তারিত ও ডকুমেন্ট
                          </Btn>
                        </div>
                        {renderUserModerationControls(dp)}
                      </article>
                    );
                  })}
                </div>
              ) : "কোনো ড্রাইভার পাওয়া যায়নি।"}
            </Panel>
          )}

          {activeTab === "owners" && (
            <Panel title="রেজিস্টার্ড ওনার তালিকা">
              {ownerProfiles.length ? (
                <div style={cardsGrid}>
                  {ownerProfiles.map(op => (
                    <article key={op.id} style={cardStyle}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        {op.photo_path && (
                          <img
                            src={publicPhoto(op.photo_path)}
                            alt={op.full_name || "ওনার"}
                            style={{ width: 54, height: 54, borderRadius: "50%", objectFit: "cover" }}
                          />
                        )}
                        <div>
                          <h3 style={{ margin: 0 }}>{op.full_name || "নাম নেই"}</h3>
                          <small style={{ color: C.muted }}>{op.phone || "ফোন নেই"}</small>
                        </div>
                      </div>
                      <p style={{ margin: 0 }}><b>ঠিকানা:</b> {op.address || "নেই"}</p>
                      <p style={{ margin: 0 }}><b>স্ট্যাটাস:</b> {op.verification_status || "active"}</p>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                        <Btn tone="light" onClick={() => openUserDetails(op)} style={{ padding: "7px 11px", fontSize: 13 }}>
                          বিস্তারিত তথ্য
                        </Btn>
                      </div>
                      {renderUserModerationControls(op)}
                    </article>
                  ))}
                </div>
              ) : "কোনো ওনার পাওয়া যায়নি।"}
            </Panel>
          )}

          {activeTab === "reports" && (
            <Panel title="জমা হওয়া রিপোর্ট ও অ্যাকাউন্ট মডারেশন">
              {reports.length ? reports.map(rep => {
                const targetProf = profilesById[rep.reported_user_id] || {
                  id: rep.reported_user_id,
                  full_name: "অজানা ইউজার",
                  role: rep.reported_role || "user",
                  verification_status: "active"
                };
                const reporterProf = profilesById[rep.reporter_id];
                return (
                  <div key={rep.id} style={{ ...listRow, alignItems: "flex-start" }}>
                    <div style={{ flex: 1, minWidth: 240 }}>
                      <b>অভিযুক্ত: {targetProf.full_name || targetProf.id} ({rep.reported_role || targetProf.role})</b>
                      <p style={{ margin: "4px 0" }}>
                        <b>কারণ:</b> {rep.reason || "উল্লেখ নেই"} · <b>রিপোর্ট অবস্থা:</b> {rep.status || "pending"}
                      </p>
                      <p style={{ margin: "4px 0" }}><b>বিবরণ:</b> {rep.details || "নেই"}</p>
                      <small style={{ color: C.muted }}>
                        রিপোর্টকারী: {reporterProf?.full_name || reporterProf?.phone || rep.reporter_id || "অজানা"}
                      </small>
                      {renderUserModerationControls({ ...targetProf, id: rep.reported_user_id })}
                    </div>
                  </div>
                );
              }) : "কোনো রিপোর্ট জমা পড়েনি।"}
            </Panel>
          )}
        </>
      )}

      <DetailsModal
        isOpen={!!selectedUser}
        title={selectedUser?.profile?.full_name || "ব্যবহারকারীর বিস্তারিত"}
        onClose={() => setSelectedUser(null)}
      >
        {selectedUser && (
          <>
            {selectedDocs.photoUrl && (
              <img
                src={selectedDocs.photoUrl}
                alt={selectedUser.profile.full_name || "ছবি"}
                style={{ width: 84, height: 84, borderRadius: "50%", objectFit: "cover" }}
              />
            )}
            <p style={{ margin: 0 }}><b>ID:</b> {selectedUser.profile.id}</p>
            <p style={{ margin: 0 }}><b>রোল:</b> {selectedUser.profile.role || "নেই"}</p>
            <p style={{ margin: 0 }}><b>নাম:</b> {selectedUser.profile.full_name || "নেই"}</p>
            <p style={{ margin: 0 }}><b>ফোন:</b> {selectedUser.profile.phone || "নেই"}</p>
            <p style={{ margin: 0 }}><b>ঠিকানা:</b> {selectedUser.profile.address || "নেই"}</p>
            <p style={{ margin: 0 }}><b>স্ট্যাটাস:</b> {selectedUser.profile.verification_status || "active"}</p>
            {selectedUser.profile.bio && <p style={{ margin: 0 }}><b>বায়ো:</b> {selectedUser.profile.bio}</p>}

            {selectedUser.details && (
              <div style={{ background: C.bg, padding: 12, borderRadius: 10, display: "grid", gap: 4 }}>
                <b>ড্রাইভার বিস্তারিত (public.driver_details)</b>
                <p style={{ margin: 0 }}><b>পিতার নাম:</b> {selectedUser.details.father_name || "নেই"}</p>
                <p style={{ margin: 0 }}><b>মাতার নাম:</b> {selectedUser.details.mother_name || "নেই"}</p>
                <p style={{ margin: 0 }}><b>বয়স:</b> {selectedUser.details.age ?? "নেই"}</p>
                <p style={{ margin: 0 }}><b>অভিজ্ঞতা:</b> {selectedUser.details.experience_years ?? 0} বছর</p>
                <p style={{ margin: 0 }}><b>লাইসেন্স নম্বর:</b> {selectedUser.details.license_number || "নেই"}</p>
                <p style={{ margin: 0 }}><b>লাইসেন্সের ধরন:</b> {selectedUser.details.license_type || "নেই"}</p>
                <p style={{ margin: 0 }}><b>দক্ষতা:</b> {selectedUser.details.skills || "নেই"}</p>
                <p style={{ margin: 0 }}><b>আগের অভিজ্ঞতা:</b> {selectedUser.details.previous_experience || "নেই"}</p>
                <p style={{ margin: 0 }}><b>কাজের ধরন:</b> {selectedUser.details.desired_work_types || "নেই"}</p>
                <p style={{ margin: 0 }}><b>পরিচিতি (bio):</b> {selectedUser.details.bio || "নেই"}</p>
              </div>
            )}

            <div style={{ background: C.pale, padding: 12, borderRadius: 10 }}>
              <b>ডকুমেন্টসমূহ:</b>
              {loadingDocs ? (
                <p style={{ margin: "6px 0 0", color: C.muted }}>ডকুমেন্ট লিংক লোড হচ্ছে...</p>
              ) : (
                <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
                  {selectedDocs.cvUrl ? (
                    <a href={selectedDocs.cvUrl} target="_blank" rel="noreferrer">📄 CV দেখুন / ডাউনলোড করুন</a>
                  ) : (
                    <span style={{ color: C.muted }}>CV যুক্ত করা হয়নি</span>
                  )}
                  {selectedDocs.licenseUrl ? (
                    <a href={selectedDocs.licenseUrl} target="_blank" rel="noreferrer">🪪 লাইসেন্স ডকুমেন্ট দেখুন</a>
                  ) : (
                    <span style={{ color: C.muted }}>লাইসেন্স ডকুমেন্ট যুক্ত করা হয়নি</span>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </DetailsModal>
    </div>
  );
}

function DriverDashboard({ user, profile, refresh, section, darkMode }) {
  const navigate = useNavigate();
  const [subView, setSubView] = useState(null);
  const [newJobs, setNewJobs] = useState([]);
  const [newDuties, setNewDuties] = useState([]);
  const [apps, setApps] = useState([]);
  const [offersReceived, setOffersReceived] = useState([]);
  const [notices, setNotices] = useState([]);
  const [detailsData, setDetailsData] = useState(null);
  const [msg, setMsg] = useState("");
  const [msgErr, setMsgErr] = useState(false);
  const [selectedPostModal, setSelectedPostModal] = useState(null);
  const [selectedNoticeModal, setSelectedNoticeModal] = useState(null);
  const [ownerContacts, setOwnerContacts] = useState({});
  const [reportTarget, setReportTarget] = useState(null);

  const [profileForm, setProfileForm] = useState({
    full_name: "",
    father_name: "",
    mother_name: "",
    phone: "",
    age: "",
    experience_years: "",
    address: "",
    work_status: "কাজ খুঁজছি",
    license_number: "",
    license_type: "হালকা (Light)",
    previous_experience: "",
    skills: [],
    bio: "",
    desired_work_types: []
  });
  const [profilePhotoFile, setProfilePhotoFile] = useState(null);
  const [cvFile, setCvFile] = useState(null);
  const [licenseFile, setLicenseFile] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profilePhotoUploading, setProfilePhotoUploading] = useState(false);
  const profilePhotoInputRef = useRef(null);

  const [deletingId, setDeletingId] = useState(false);

  const [cancelRegOpen, setCancelRegOpen] = useState(false);
  const [cancelStep, setCancelStep] = useState("email");
  const [cancelEmail, setCancelEmail] = useState("");
  const [cancelOtp, setCancelOtp] = useState("");
  const [sendingCancelOtp, setSendingCancelOtp] = useState(false);
  const [verifyingCancelOtp, setVerifyingCancelOtp] = useState(false);

  const applyDetailsRowToState = (ddRow, fallbackProfile = profile, fallbackForm = null) => {
    setDetailsData(ddRow);

    const hasDbSkills = !!(ddRow && "skills" in ddRow && ddRow.skills !== null && ddRow.skills !== undefined && String(ddRow.skills).trim() !== "");
    const parsedSkills = hasDbSkills
      ? parseMatchedOptions(ddRow.skills, SKILL_OPTIONS)
      : parseMatchedOptions(fallbackForm?.skills || [], SKILL_OPTIONS);

    const hasDbWorkTypes = !!(ddRow && "desired_work_types" in ddRow && ddRow.desired_work_types !== null && ddRow.desired_work_types !== undefined && (Array.isArray(ddRow.desired_work_types) ? ddRow.desired_work_types.length > 0 : String(ddRow.desired_work_types).trim() !== ""));
    const parsedWorkTypes = hasDbWorkTypes
      ? parseMatchedOptions(ddRow.desired_work_types, WORK_TYPE_OPTIONS)
      : parseMatchedOptions(fallbackForm?.desired_work_types || [], WORK_TYPE_OPTIONS);

    const hasDbBio = !!(ddRow && "bio" in ddRow && ddRow.bio !== null && ddRow.bio !== undefined && String(ddRow.bio).trim() !== "");
    const resolvedBio = hasDbBio
      ? ddRow.bio
      : (fallbackForm?.bio ?? "");

    setProfileForm(prev => ({
      full_name: fallbackProfile?.full_name || ddRow?.full_name || fallbackForm?.full_name || prev.full_name || user.user_metadata?.full_name || "",
      father_name: ddRow?.father_name ?? fallbackForm?.father_name ?? prev.father_name ?? "",
      mother_name: ddRow?.mother_name ?? fallbackForm?.mother_name ?? prev.mother_name ?? "",
      phone: fallbackProfile?.phone || ddRow?.phone || fallbackForm?.phone || prev.phone || user.user_metadata?.phone || "",
      age: ddRow?.age ?? fallbackForm?.age ?? prev.age ?? "",
      experience_years: ddRow?.experience_years ?? fallbackForm?.experience_years ?? prev.experience_years ?? "",
      address: fallbackProfile?.address || ddRow?.address || fallbackForm?.address || prev.address || "",
      work_status: ddRow?.work_status ?? fallbackForm?.work_status ?? prev.work_status ?? "কাজ খুঁজছি",
      license_number: ddRow?.license_number ?? fallbackForm?.license_number ?? prev.license_number ?? "",
      license_type: ddRow?.license_type ?? fallbackForm?.license_type ?? prev.license_type ?? "হালকা (Light)",
      previous_experience: ddRow?.previous_experience ?? fallbackForm?.previous_experience ?? prev.previous_experience ?? "",
      skills: parsedSkills,
      bio: resolvedBio || (prev.bio ?? ""),
      desired_work_types: parsedWorkTypes
    }));
  };

  const load = async (preservedRow = null, preservedProfile = null, preservedForm = null) => {
    try {
      const [jRes, dRes, a, oRes, n, dd] = await Promise.all([
        supabase.from("jobs").select("*").eq("status", "open").order("created_at", { ascending: false }),
        supabase.from("substitute_duties").select("*").eq("status", "open").order("created_at", { ascending: false }),
        supabase.from("applications").select("*").eq("driver_id", user.id).order("created_at", { ascending: false }),
        supabase.from("owner_offers").select("*").eq("driver_id", user.id).order("created_at", { ascending: false }),
        supabase.from("notifications").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
        supabase.from("driver_details").select("*").eq("driver_id", user.id).maybeSingle()
      ]);

      const jobList = jRes.data || [];
      const dutyList = dRes.data || [];
      const offerList = oRes.data || [];

      const mergedRow = {
        ...(preservedRow || {}),
        ...(dd.data || {})
      };
      if (preservedRow?.skills && (!dd.data || !dd.data.skills)) {
        mergedRow.skills = preservedRow.skills;
      }
      if (preservedRow?.bio && (!dd.data || !dd.data.bio)) {
        mergedRow.bio = preservedRow.bio;
      }
      if (preservedRow?.desired_work_types && (!dd.data || !dd.data.desired_work_types)) {
        mergedRow.desired_work_types = preservedRow.desired_work_types;
      }

      const finalRow = (dd.data || preservedRow) ? mergedRow : null;

      setNewJobs(jobList);
      setNewDuties(dutyList);
      setOffersReceived(offerList);
      applyDetailsRowToState(finalRow, preservedProfile || profile, preservedForm);

      const jobMap = new Map(jobList.map(x => [x.id, x]));
      const dutyMap = new Map(dutyList.map(x => [x.id, x]));

      const appList = a.data || [];
      const validApps = appList.map(item => ({
        ...item,
        postInfo: item.listing_type === "job" ? jobMap.get(item.listing_id) : dutyMap.get(item.listing_id)
      }));

      setApps(validApps);
      setNotices(n.data || []);

      const acceptedApps = appList.filter(item => item.status === "accepted");
      if (acceptedApps.length) {
        const contactEntries = await Promise.all(
          acceptedApps.map(async item => {
            const { data: cData, error: cErr } = await supabase.rpc("get_accepted_owner_contact", {
              p_listing_type: item.listing_type,
              p_listing_id: item.listing_id
            });
            if (!cErr && cData?.[0]) {
              return [item.id, cData[0]];
            }
            return null;
          })
        );
        const nextContacts = {};
        for (const entry of contactEntries) {
          if (entry) nextContacts[entry[0]] = entry[1];
        }
        setOwnerContacts(nextContacts);
      } else {
        setOwnerContacts({});
      }
    } catch (err) {
      setMsg(err.message || "তথ্য লোড করা যায়নি।");
      setMsgErr(true);
    }
  };

  useEffect(() => {
    setCancelEmail(user?.email || "");
    load();

    const channel = supabase
      .channel(`driver-live-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        payload => {
          if (payload.eventType === "INSERT" && payload.new) {
            triggerScreenNotification(payload.new.title, payload.new.message);
          }
          load();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "owner_offers", filter: `driver_id=eq.${user.id}` },
        () => load()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "applications", filter: `driver_id=eq.${user.id}` },
        () => load()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user.id]);

  useEffect(() => {
    setSubView(null);
    setCancelRegOpen(false);
    setCancelStep("email");
    setCancelOtp("");
  }, [section]);

  const handleOfferDecision = async (offerId, status) => {
    setMsg("");
    setMsgErr(false);
    const { data: updatedOffer, error } = await supabase
      .from("owner_offers")
      .update({ status })
      .eq("id", offerId)
      .select()
      .maybeSingle();
    if (error) {
      setMsg(error.message);
      setMsgErr(true);
    } else {
      invokeSendPush({
        event: "offer_decision",
        target_user_id: updatedOffer?.owner_id,
        title: status === "accepted" ? "অফার গ্রহণ করা হয়েছে" : "অফার বাতিল করা হয়েছে",
        message: `${updatedOffer?.title || "কাজের অফার"} ${status === "accepted" ? "গ্রহণ" : "বাতিল"} করা হয়েছে।`,
        record: updatedOffer || { id: offerId, status }
      });
      setMsg(status === "accepted" ? "কাজের অফার গ্রহণ করা হয়েছে।" : "কাজের অফার বাতিল করা হয়েছে।");
      setMsgErr(false);
      await load();
    }
  };

  const toggleProfileSkill = skill => {
    setProfileForm(f => {
      const current = Array.isArray(f.skills) ? f.skills : [];
      const exists = current.includes(skill);
      return {
        ...f,
        skills: exists ? current.filter(s => s !== skill) : [...current, skill]
      };
    });
  };

  const toggleWorkType = wt => {
    setProfileForm(f => {
      const current = Array.isArray(f.desired_work_types) ? f.desired_work_types : [];
      const exists = current.includes(wt);
      return {
        ...f,
        desired_work_types: exists ? current.filter(x => x !== wt) : [...current, wt]
      };
    });
  };

  const handleProfileBoxPhotoChange = async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfilePhotoUploading(true);
    setMsg("");
    setMsgErr(false);
    try {
      const photo_path = await uploadFile("driver-photos", user.id, file, "profile");
      const updatedProfile = {
        id: user.id,
        role: "driver",
        full_name: profileForm.full_name || profile?.full_name || user.user_metadata?.full_name || "ড্রাইভার",
        phone: profileForm.phone || profile?.phone || user.user_metadata?.phone || null,
        address: profileForm.address || profile?.address || null,
        photo_path
      };
      const { error } = await supabase.from("profiles").upsert(updatedProfile, { onConflict: "id" });
      if (error) throw error;
      setMsg("প্রোফাইল ছবি পরিবর্তন হয়েছে।");
      setMsgErr(false);
      await refresh();
      await load(detailsData, updatedProfile, profileForm);
    } catch (err) {
      setMsg(err.message || "ছবি পরিবর্তন করা যায়নি।");
      setMsgErr(true);
    } finally {
      setProfilePhotoUploading(false);
      if (profilePhotoInputRef.current) profilePhotoInputRef.current.value = "";
    }
  };

  const upsertDriverDetailsSafe = async payload => {
    const currentPayload = { ...payload };
    const removableCols = ["work_status", "desired_work_types", "bio"];

    for (let attempt = 0; attempt <= removableCols.length; attempt++) {
      const { error } = await supabase
        .from("driver_details")
        .upsert(currentPayload, { onConflict: "driver_id" });

      if (!error) return currentPayload;

      const missingCol = removableCols.find(col =>
        col in currentPayload && new RegExp(col, "i").test(error.message || "")
      );

      if (missingCol) {
        delete currentPayload[missingCol];
      } else {
        throw error;
      }
    }
    return currentPayload;
  };

  const handleSaveFullProfile = async e => {
    e.preventDefault();
    setSavingProfile(true);
    setMsg("");
    setMsgErr(false);
    try {
      let photoPath = profile?.photo_path || null;
      if (profilePhotoFile) {
        photoPath = await uploadFile("driver-photos", user.id, profilePhotoFile, "profile");
      }

      let cvPath = detailsData?.cv_path || null;
      if (cvFile) {
        cvPath = await uploadFile("driver-private", user.id, cvFile, "cv");
      }

      let licensePath = detailsData?.license_path || null;
      if (licenseFile) {
        licensePath = await uploadFile("driver-private", user.id, licenseFile, "license");
      }

      const updatedProfile = {
        id: user.id,
        role: "driver",
        full_name: profileForm.full_name,
        phone: profileForm.phone,
        address: profileForm.address,
        photo_path: photoPath
      };

      const { error: pe } = await supabase.from("profiles").upsert(updatedProfile, { onConflict: "id" });
      if (pe) throw pe;

      const uniqueSkills = parseMatchedOptions(profileForm.skills, SKILL_OPTIONS);
      const uniqueWorkTypes = parseMatchedOptions(profileForm.desired_work_types, WORK_TYPE_OPTIONS);

      const skillsEncoded = uniqueSkills.join("||");
      const workTypesEncoded = uniqueWorkTypes.join("||");

      const detailsPayload = {
        driver_id: user.id,
        father_name: profileForm.father_name || null,
        mother_name: profileForm.mother_name || null,
        age: profileForm.age !== "" && profileForm.age !== null ? Number(profileForm.age) : null,
        experience_years: profileForm.experience_years !== "" && profileForm.experience_years !== null ? Number(profileForm.experience_years) : 0,
        work_status: profileForm.work_status || "কাজ খুঁজছি",
        license_number: profileForm.license_number || null,
        license_type: profileForm.license_type || null,
        previous_experience: profileForm.previous_experience || null,
        skills: skillsEncoded,
        bio: profileForm.bio || null,
        desired_work_types: workTypesEncoded,
        cv_path: cvPath,
        license_path: licensePath
      };

      await upsertDriverDetailsSafe(detailsPayload);

      const cleanedForm = {
        ...profileForm,
        skills: uniqueSkills,
        desired_work_types: uniqueWorkTypes
      };

      setProfilePhotoFile(null);
      setCvFile(null);
      setLicenseFile(null);
      setMsg("প্রোফাইল সফলভাবে সংরক্ষণ হয়েছে।");
      setMsgErr(false);
      await refresh();
      await load(detailsPayload, updatedProfile, cleanedForm);
    } catch (err) {
      setMsg(err.message || "প্রোফাইল সংরক্ষণ করা যায়নি।");
      setMsgErr(true);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDeleteId = async () => {
    if (!window.confirm("আপনি কি আপনার ড্রাইভার আইডি ডিলিট করতে চান?")) return;
    setDeletingId(true);
    setMsg("");
    setMsgErr(false);
    try {
      const { error: de } = await supabase.from("driver_details").delete().eq("driver_id", user.id);
      if (de) throw de;

      const { error: pe } = await supabase.from("profiles").upsert({
        id: user.id,
        role: "driver",
        full_name: profile?.full_name || user.user_metadata?.full_name || "ড্রাইভার",
        phone: profile?.phone || user.user_metadata?.phone || null,
        address: null,
        photo_path: null
      }, { onConflict: "id" });
      if (pe) throw pe;

      setMsg("ড্রাইভার আইডি ডিলিট করা হয়েছে।");
      setMsgErr(false);
      await refresh();
      await load();
    } catch (err) {
      setMsg(err.message || "আইডি ডিলিট করা যায়নি।");
      setMsgErr(true);
    } finally {
      setDeletingId(false);
    }
  };

  const sendCancelOtp = async e => {
    e.preventDefault();
    setMsg("");
    setMsgErr(false);
    const cleanEmail = cancelEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setMsg("জিমেইল আইডি লিখুন।");
      setMsgErr(true);
      return;
    }
    if (user?.email && cleanEmail !== user.email.trim().toLowerCase()) {
      setMsg("আপনার অ্যাকাউন্টের জিমেইল আইডি লিখুন।");
      setMsgErr(true);
      return;
    }

    setSendingCancelOtp(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { shouldCreateUser: false }
      });
      if (error) throw error;
      setCancelStep("otp");
      setCancelOtp("");
      setMsg("আপনার জিমেইলে ৬ সংখ্যার কোড পাঠানো হয়েছে। কোডটি নিচে দিয়ে ভেরিফাই করুন।");
      setMsgErr(false);
    } catch (err) {
      setMsg(err.message || "কোড পাঠানো যায়নি।");
      setMsgErr(true);
    } finally {
      setSendingCancelOtp(false);
    }
  };

  const verifyCancelOtpAndCancelReg = async e => {
    e.preventDefault();
    setMsg("");
    setMsgErr(false);
    const cleanEmail = cancelEmail.trim().toLowerCase();
    const cleanCode = cancelOtp.replace(/\D/g, "").trim();

    if (cleanCode.length < 6) {
      setMsg("জিমেইলে আসা ৬ সংখ্যার কোডটি লিখুন।");
      setMsgErr(true);
      return;
    }

    setVerifyingCancelOtp(true);
    try {
      const { error: verifyErr } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: cleanCode,
        type: "email"
      });
      if (verifyErr) throw verifyErr;

      const { error: rpcErr } = await supabase.rpc("delete_my_driver_account");
      if (rpcErr) throw rpcErr;

      await supabase.auth.signOut();
      await refresh();
      navigate("/");
    } catch (err) {
      setMsg(err.message || "রেজিস্ট্রেশন বাতিল করা যায়নি।");
      setMsgErr(true);
    } finally {
      setVerifyingCancelOtp(false);
    }
  };

  const applyPost = async (listingType, id) => {
    setMsg("");
    setMsgErr(false);
    const matchedPost = listingType === "job"
      ? newJobs.find(x => x.id === id)
      : newDuties.find(x => x.id === id);
    const appPayload = {
      listing_type: listingType,
      listing_id: id,
      driver_id: user.id,
      message: ""
    };
    const { error } = await supabase.from("applications").insert(appPayload);
    if (error?.code === "23505") {
      setMsg("আপনি ইতিমধ্যে এই পোস্টে আবেদন করেছেন।");
      setMsgErr(true);
    } else if (error) {
      setMsg(error.message);
      setMsgErr(true);
    } else {
      invokeSendPush({
        event: "new_application",
        target_user_id: matchedPost?.owner_id,
        title: "নতুন আবেদন এসেছে",
        message: `${matchedPost?.title || matchedPost?.vehicle_type || "পোস্ট"}-এ একটি নতুন আবেদন জমা পড়েছে।`,
        record: { ...appPayload, owner_id: matchedPost?.owner_id }
      });
      setMsg("আবেদন সফলভাবে পাঠানো হয়েছে।");
      setMsgErr(false);
      load();
    }
  };

  const cancelApp = async id => {
    const reason = window.prompt("আবেদন বাতিলের কারণ লিখুন:");
    if (!reason) return;
    const { error } = await supabase.from("applications").update({
      status: "cancelled", cancellation_reason: reason
    }).eq("id", id);
    setMsg(error ? error.message : "আবেদন বাতিল হয়েছে।");
    setMsgErr(!!error);
    load();
  };

  const deleteApp = async id => {
    if (!window.confirm("এই আবেদনটি তালিকা থেকে মুছে ফেলবেন?")) return;
    const { error } = await supabase.from("applications").delete().eq("id", id);
    setMsg(error ? error.message : "আবেদন মুছে ফেলা হয়েছে।");
    setMsgErr(!!error);
    load();
  };

  const openDriverNoticeDetails = n => {
    const matchedOffer = offersReceived.find(o => o.id === n.related_id);
    const matchedApp = apps.find(a => a.id === n.related_id);
    const matchedJob = newJobs.find(j => j.id === n.related_id);
    const matchedDuty = newDuties.find(d => d.id === n.related_id);

    setSelectedNoticeModal({
      notice: n,
      offer: matchedOffer || null,
      app: matchedApp || null,
      post: matchedJob || matchedDuty || null
    });
  };

  const skillsText = parseMatchedOptions(detailsData?.skills, SKILL_OPTIONS).join(", ");

  const hasSavedId = !!(
    detailsData ||
    profile?.photo_path ||
    profile?.address
  );

  return <div>
    <PushPromptBanner userId={user?.id} darkMode={darkMode} />
    <Notice text={msg} error={msgErr} />

    {section === "admin" && (
      <AdminPanel user={user} profile={profile} />
    )}

    {section === "dashboard" && (
      <>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
          <h1 style={{ margin: 0 }}>ড্যাশবোর্ড</h1>
          <Btn tone="green" onClick={() => subscribeUserToPush(user?.id, { silent: false })}>
            <Bell size={16} /> নোটিফিকেশন চালু করুন
          </Btn>
        </div>

        {!subView && (
          <div style={cardsGrid}>
            <div onClick={() => setSubView("jobs")} style={{ ...cardStyle, cursor: "pointer" }}>
              <h3 style={{ margin: 0, color: C.navy }}>নতুন চাকরি</h3>
              <p style={{ margin: 0, color: C.muted }}>নতুন চাকরির বিজ্ঞাপন দেখুন ({newJobs.length})</p>
            </div>

            <div onClick={() => setSubView("duties")} style={{ ...cardStyle, cursor: "pointer" }}>
              <h3 style={{ margin: 0, color: C.navy }}>বদলি ডিউটি</h3>
              <p style={{ margin: 0, color: C.muted }}>নতুন বদলি ডিউটি দেখুন ({newDuties.length})</p>
            </div>

            <div onClick={() => setSubView("apps")} style={{ ...cardStyle, cursor: "pointer" }}>
              <h3 style={{ margin: 0, color: C.navy }}>আমার আবেদন ও অফার</h3>
              <p style={{ margin: 0, color: C.muted }}>আবেদন ({apps.length}) · অফার ({offersReceived.length})</p>
            </div>

            <div onClick={() => setSubView("notices")} style={{ ...cardStyle, cursor: "pointer" }}>
              <h3 style={{ margin: 0, color: C.navy }}>নোটিফিকেশন</h3>
              <p style={{ margin: 0, color: C.muted }}>নতুন নোটিফিকেশন দেখুন ({notices.length})</p>
            </div>
          </div>
        )}

        {subView === "jobs" && (
          <Panel title="নতুন চাকরি" right={<Btn tone="light" onClick={() => setSubView(null)}>সব অপশন</Btn>}>
            {newJobs.length ? (
              <div style={cardsGrid}>
                {newJobs.map(x => (
                  <article key={x.id} style={cardStyle}>
                    <h3>{x.title || `${x.vehicle_type || "গাড়ি"} চাকরি`}</h3>
                    <p><MapPin size={14} /> {x.location || "ঠিকানা উল্লেখ নেই"}</p>
                    <p>বেতন: <b>{money(x.salary)}</b></p>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                      <Btn onClick={() => applyPost("job", x.id)}>আবেদন করুন</Btn>
                      <Btn tone="light" onClick={() => setSelectedPostModal({ item: x, kind: "jobs" })}>বিস্তারিত</Btn>
                      {x.owner_id && x.owner_id !== user.id && (
                        <Btn
                          tone="light"
                          onClick={() => setReportTarget({
                            userId: x.owner_id,
                            role: "owner",
                            name: x.owner_name || x.title || "মালিক"
                          })}
                          style={{ color: C.red }}
                        >
                          <Flag size={14} /> অভিযোগ করুন
                        </Btn>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ) : "নতুন কোনো চাকরি নেই।"}
          </Panel>
        )}

        {subView === "duties" && (
          <Panel title="বদলি ডিউটি" right={<Btn tone="light" onClick={() => setSubView(null)}>সব অপশন</Btn>}>
            {newDuties.length ? (
              <div style={cardsGrid}>
                {newDuties.map(x => (
                  <article key={x.id} style={cardStyle}>
                    <h3>{x.vehicle_type || "গাড়ি"} বদলি ডিউটি</h3>
                    <p><MapPin size={14} /> {x.location || x.start_location || "ঠিকানা উল্লেখ নেই"}</p>
                    {x.destination && <p>গন্তব্য: {x.destination}</p>}
                    {x.duty_date && <p>তারিখ: {x.duty_date}</p>}
                    {(x.start_time || x.end_time) && (
                      <p>সময়: {format12HourTime(x.start_time)} {x.start_time && x.end_time ? "-" : ""} {format12HourTime(x.end_time)}</p>
                    )}
                    <p>পারিশ্রমিক: <b>{money(x.pay)}</b></p>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                      <Btn onClick={() => applyPost("substitute_duty", x.id)}>আবেদন করুন</Btn>
                      <Btn tone="light" onClick={() => setSelectedPostModal({ item: x, kind: "duties" })}>বিস্তারিত</Btn>
                      {x.owner_id && x.owner_id !== user.id && (
                        <Btn
                          tone="light"
                          onClick={() => setReportTarget({
                            userId: x.owner_id,
                            role: "owner",
                            name: x.owner_name || x.vehicle_type || "মালিক"
                          })}
                          style={{ color: C.red }}
                        >
                          <Flag size={14} /> অভিযোগ করুন
                        </Btn>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ) : "নতুন কোনো বদলি ডিউটি নেই।"}
          </Panel>
        )}

        {subView === "apps" && (
          <Panel title="আমার আবেদন ও কাজের অফার" right={<Btn tone="light" onClick={() => setSubView(null)}>সব অপশন</Btn>}>
            <h3>মালিকের পাঠানো কাজের অফার</h3>
            {offersReceived.length ? offersReceived.map(o => (
              <div key={o.id} style={listRow}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <b>{o.title || "কাজের অফার"}</b>
                  <p style={{ margin: "4px 0" }}>
                    {o.vehicle_type ? `${o.vehicle_type} · ` : ""}
                    {o.location ? `${o.location} · ` : ""}
                    বেতন: <b>{money(o.proposed_pay)}</b> · অবস্থা: <b>{o.status}</b>
                  </p>
                  {o.details && <small style={{ color: C.muted }}>{o.details}</small>}
                </div>
                <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
                  {o.status === "pending" && <>
                    <Btn tone="green" onClick={() => handleOfferDecision(o.id, "accepted")}>গ্রহণ করুন</Btn>
                    <Btn tone="red" onClick={() => handleOfferDecision(o.id, "rejected")}>বাতিল করুন</Btn>
                  </>}
                  {o.owner_id && o.owner_id !== user.id && (
                    <Btn
                      tone="light"
                      onClick={() => setReportTarget({
                        userId: o.owner_id,
                        role: "owner",
                        name: o.title || "মালিক"
                      })}
                      style={{ color: C.red }}
                    >
                      <Flag size={14} /> অভিযোগ করুন
                    </Btn>
                  )}
                </div>
              </div>
            )) : <p style={{ color: C.muted }}>কোনো কাজের অফার আসেনি।</p>}

            <h3 style={{ marginTop: 18 }}>আমার করা আবেদন</h3>
            {apps.length ? apps.map(a => {
              const ownerContact = a.status === "accepted" ? ownerContacts[a.id] : null;
              return <div key={a.id} style={listRow}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <b>
                    {a.listing_type === "job" ? "স্থায়ী চাকরি" : "বদলি ডিউটি"}
                    {a.postInfo?.title ? ` — ${a.postInfo.title}` : a.postInfo?.vehicle_type ? ` — ${a.postInfo.vehicle_type}` : ""}
                  </b>
                  <p>অবস্থা: {a.status}</p>
                  {a.cancellation_reason && <small>বাতিলের কারণ: {a.cancellation_reason}</small>}
                  {a.status === "accepted" && ownerContact && (
                    <div style={{
                      background: C.pale, padding: 12, borderRadius: 10, marginTop: 8,
                      display: "flex", alignItems: "center", justifyContent: "space-between",
                      gap: 12, flexWrap: "wrap"
                    }}>
                      <div>
                        <p style={{ margin: "0 0 4px" }}><b>মালিকের নাম:</b> {ownerContact.full_name || "নেই"}</p>
                        <p style={{ margin: "0 0 4px" }}><b>ঠিকানা:</b> {ownerContact.address || "নেই"}</p>
                        <p style={{ margin: 0 }}><b>মোবাইল নম্বর:</b> {ownerContact.phone || "নেই"}</p>
                      </div>
                      {ownerContact.photo_path ? (
                        <img
                          src={publicPhoto(ownerContact.photo_path)}
                          alt="মালিকের ছবি"
                          style={{
                            width: 74, height: 74, objectFit: "cover",
                            borderRadius: "50%", border: `2px solid ${C.border}`,
                            flexShrink: 0
                          }}
                        />
                      ) : (
                        <div style={{
                          width: 74, height: 74, borderRadius: "50%",
                          background: "#fff", border: `1px solid ${C.border}`,
                          display: "grid", placeItems: "center", color: C.muted,
                          fontSize: 12, flexShrink: 0
                        }}>ছবি নেই</div>
                      )}
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
                  {a.status === "pending" && <Btn tone="red" onClick={() => cancelApp(a.id)}>আবেদন বাতিল</Btn>}
                  <Btn tone="light" onClick={() => deleteApp(a.id)}><Trash2 size={14} /> মুছুন</Btn>
                </div>
              </div>;
            }) : "এখনো কোনো সক্রিয় আবেদন নেই।"}
          </Panel>
        )}

        {subView === "notices" && (
          <Panel title="নোটিফিকেশন" right={<Btn tone="light" onClick={() => setSubView(null)}>সব অপশন</Btn>}>
            {notices.length ? notices.map(n => <div key={n.id} style={listRow}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <b>{n.title}</b>
                <p style={{ margin: "4px 0 0" }}>{n.message}</p>
              </div>
              <Btn tone="light" onClick={() => openDriverNoticeDetails(n)}>বিস্তারিত</Btn>
            </div>) : "নতুন নোটিফিকেশন নেই।"}
          </Panel>
        )}
      </>
    )}

    {section === "profile" && (
      <>
        <h1>আমার প্রোফাইল</h1>

        <div style={{ marginBottom: 14, display: "grid", gap: 8, width: "fit-content" }}>
          {profile?.photo_path ? (
            <img
              src={publicPhoto(profile.photo_path)}
              alt="প্রোফাইল ছবি"
              style={{ width: 92, height: 108, objectFit: "cover", borderRadius: 6, border: `1px solid ${C.border}` }}
            />
          ) : (
            <div style={{
              width: 92, height: 108, borderRadius: 6, background: "#fff",
              border: `1px solid ${C.border}`, display: "grid", placeItems: "center",
              color: C.muted, fontSize: 13
            }}>ছবি নেই</div>
          )}

          <input
            ref={profilePhotoInputRef}
            type="file"
            accept="image/*"
            onChange={handleProfileBoxPhotoChange}
            style={{ display: "none" }}
          />
          <Btn
            tone="light"
            disabled={profilePhotoUploading}
            onClick={() => profilePhotoInputRef.current?.click()}
            style={{ padding: "7px 11px", fontSize: 13 }}
          >
            <Camera size={14} /> {profilePhotoUploading ? "ছবি বদলানো হচ্ছে..." : "ছবি পরিবর্তন"}
          </Btn>
        </div>

        <form onSubmit={handleSaveFullProfile}>
          <Panel title="প্রোফাইল এডিট">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 14 }}>
              <Field
                label="পূর্ণ নাম"
                value={profileForm.full_name}
                onChange={e => setProfileForm(f => ({ ...f, full_name: e.target.value }))}
                required
              />
              <Field
                label="পিতার নাম (ঐচ্ছিক)"
                value={profileForm.father_name}
                onChange={e => setProfileForm(f => ({ ...f, father_name: e.target.value }))}
              />
              <Field
                label="মাতার নাম (ঐচ্ছিক)"
                value={profileForm.mother_name}
                onChange={e => setProfileForm(f => ({ ...f, mother_name: e.target.value }))}
              />
              <Field
                label="মোবাইল নম্বর"
                type="tel"
                value={profileForm.phone}
                onChange={e => setProfileForm(f => ({ ...f, phone: e.target.value }))}
              />

              <Field
                label="বয়স"
                type="number"
                value={profileForm.age}
                onChange={e => setProfileForm(f => ({ ...f, age: e.target.value }))}
              />
              <Field
                label="অভিজ্ঞতা (বছর)"
                type="number"
                value={profileForm.experience_years}
                onChange={e => setProfileForm(f => ({ ...f, experience_years: e.target.value }))}
              />
              <Field
                label="ঠিকানা"
                value={profileForm.address}
                onChange={e => setProfileForm(f => ({ ...f, address: e.target.value }))}
              />
              <SelectField
                label="কাজের অবস্থা"
                value={profileForm.work_status}
                onChange={e => setProfileForm(f => ({ ...f, work_status: e.target.value }))}
                options={[
                  { value: "কাজ খুঁজছি", label: "কাজ খুঁজছি" },
                  { value: "কর্মরত", label: "কর্মরত" },
                  { value: "বদলি ডিউটির জন্য প্রস্তুত", label: "বদলি ডিউটির জন্য প্রস্তুত" }
                ]}
              />

              <Field
                label="ড্রাইভিং লাইসেন্স নম্বর"
                value={profileForm.license_number}
                onChange={e => setProfileForm(f => ({ ...f, license_number: e.target.value }))}
              />
              <SelectField
                label="লাইসেন্সের ধরন"
                value={profileForm.license_type}
                onChange={e => setProfileForm(f => ({ ...f, license_type: e.target.value }))}
                options={[
                  { value: "হালকা (Light)", label: "হালকা (Light)" },
                  { value: "মধ্যম (Medium)", label: "মধ্যম (Medium)" },
                  { value: "ভারী (Heavy)", label: "ভারী (Heavy)" },
                  { value: "পেশাদার (Professional)", label: "পেশাদার (Professional)" }
                ]}
              />
              <Field
                label="আগের কাজের অভিজ্ঞতা"
                value={profileForm.previous_experience}
                onChange={e => setProfileForm(f => ({ ...f, previous_experience: e.target.value }))}
              />
            </div>

            <div style={{
              border: `1px solid ${C.border}`, borderRadius: 10,
              padding: 14, marginTop: 16, background: "#fff"
            }}>
              <div style={{ fontWeight: 700, color: C.navy, fontSize: 15, marginBottom: 3 }}>
                গাড়ি চালানোর দক্ষতা
              </div>
              <div style={{ color: C.muted, fontSize: 12, marginBottom: 10 }}>
                আপনার দক্ষতা অনুযায়ী এক বা একাধিক অপশন নির্বাচন করুন।
              </div>
              {SKILL_OPTIONS.map(skill => (
                <label key={skill} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, fontSize: 14, color: C.navy, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={(profileForm.skills || []).includes(skill)}
                    onChange={() => toggleProfileSkill(skill)}
                  />
                  <span>{skill}</span>
                </label>
              ))}
            </div>

            <div style={{ marginTop: 16 }}>
              <Field
                label="নিজের পরিচিতি"
                as="textarea"
                value={profileForm.bio}
                onChange={e => setProfileForm(f => ({ ...f, bio: e.target.value }))}
                style={{ minHeight: 110 }}
              />
            </div>

            <div style={{ marginTop: 16 }}>
              <div style={{ fontWeight: 700, color: C.navy, fontSize: 14, marginBottom: 8 }}>
                কোন ধরনের কাজ চান?
              </div>
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                {WORK_TYPE_OPTIONS.map(wt => (
                  <label key={wt} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14, color: C.navy, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={(profileForm.desired_work_types || []).includes(wt)}
                      onChange={() => toggleWorkType(wt)}
                    />
                    <span>{wt}</span>
                  </label>
                ))}
              </div>
            </div>

            <div style={{
              display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
              gap: 14, marginTop: 18
            }}>
              <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 700, color: C.navy }}>
                প্রোফাইল ছবি
                <input
                  type="file"
                  accept="image/*"
                  onChange={e => setProfilePhotoFile(e.target.files?.[0] || null)}
                />
              </label>

              <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 700, color: C.navy }}>
                CV (PDF)
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={e => setCvFile(e.target.files?.[0] || null)}
                />
              </label>

              <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 700, color: C.navy }}>
                লাইসেন্সের ছবি
                <input
                  type="file"
                  accept="image/*"
                  onChange={e => setLicenseFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <div style={{ marginTop: 18 }}>
              <Btn type="submit" disabled={savingProfile}>
                {savingProfile ? "সংরক্ষণ হচ্ছে..." : "প্রোফাইল সংরক্ষণ করুন"}
              </Btn>
            </div>
          </Panel>
        </form>
      </>
    )}

    {section === "myid" && (
      <>
        <h1>আমার আইডি</h1>
        <Panel
          title="আমার আইডি"
          style={{ position: "relative", paddingBottom: 56 }}
        >
          {hasSavedId ? (
            <div style={{ display: "grid", gap: 8 }}>
              {profile?.photo_path && <img src={publicPhoto(profile.photo_path)} alt="ড্রাইভার" style={{
                width: 82, height: 82, objectFit: "cover", borderRadius: "50%"
              }} />}
              <h3 style={{ margin: 0, color: C.navy }}>{profile?.full_name || detailsData?.full_name || "নাম দেওয়া হয়নি"}</h3>
              <p style={{ margin: 0 }}>{detailsData?.experience_years || 0} বছর অভিজ্ঞতা</p>
              <p style={{ margin: 0 }}>{skillsText || "দক্ষতা উল্লেখ নেই"}</p>
              <p style={{ margin: 0 }}><MapPin size={14} /> {profile?.address || "ঠিকানা নেই"}</p>
            </div>
          ) : (
            <p style={{ margin: 0, color: C.muted }}>এখনো কোনো আইডি তথ্য সংরক্ষিত নেই।</p>
          )}

          <button
            type="button"
            disabled={deletingId || !hasSavedId}
            onClick={handleDeleteId}
            style={{
              position: "absolute", right: 14, bottom: 14,
              background: C.red, color: "#fff", border: 0,
              borderRadius: 8, padding: "8px 12px", fontWeight: 700,
              fontSize: 13, cursor: (deletingId || !hasSavedId) ? "not-allowed" : "pointer",
              opacity: (deletingId || !hasSavedId) ? 0.55 : 1,
              display: "inline-flex", alignItems: "center", gap: 6
            }}
          >
            <Trash2 size={14} /> {deletingId ? "ডিলিট হচ্ছে..." : "ডিলিট"}
          </button>
        </Panel>

        <Panel title="রেজিস্ট্রেশন বাতিল করে বের হওয়া">
          {!cancelRegOpen ? (
            <Btn tone="red" onClick={() => {
              setCancelRegOpen(true);
              setCancelStep("email");
              setCancelOtp("");
            }}>
              <UserX size={15} /> রেজিস্ট্রেশন বাতিল করুন
            </Btn>
          ) : (
            <div style={{
              border: `1px solid ${C.border}`,
              borderRadius: 12,
              padding: 14,
              background: "#F9FCFF",
              maxWidth: 440
            }}>
              <div style={{ fontWeight: 800, color: C.navy, marginBottom: 10, fontSize: 15 }}>
                বাতিল করতে নিচে জিমেইল আইডি দিয়ে নিশ্চিত করুন
              </div>

              {cancelStep === "email" ? (
                <form onSubmit={sendCancelOtp} style={{ display: "grid", gap: 10 }}>
                  <Field
                    label="জিমেইল আইডি"
                    type="email"
                    value={cancelEmail}
                    onChange={e => setCancelEmail(e.target.value)}
                    placeholder="example@gmail.com"
                    required
                  />
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Btn type="submit" tone="red" disabled={sendingCancelOtp}>
                      {sendingCancelOtp ? "কোড পাঠানো হচ্ছে..." : "বাতিল করুন"}
                    </Btn>
                    <Btn tone="light" onClick={() => {
                      setCancelRegOpen(false);
                      setCancelOtp("");
                    }}>ফিরে যান</Btn>
                  </div>
                </form>
              ) : (
                <form onSubmit={verifyCancelOtpAndCancelReg} style={{ display: "grid", gap: 10 }}>
                  <Field
                    label="জিমেইলে আসা ৬ সংখ্যার কোড"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={cancelOtp}
                    onChange={e => setCancelOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="123456"
                    required
                  />
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Btn type="submit" tone="red" disabled={verifyingCancelOtp}>
                      {verifyingCancelOtp ? "ভেরিফাই হচ্ছে..." : "ভেরিফাই"}
                    </Btn>
                    <Btn tone="light" onClick={() => setCancelStep("email")}>
                      জিমেইল বদলান
                    </Btn>
                  </div>
                </form>
              )}
            </div>
          )}
        </Panel>
      </>
    )}

    <ReportModal
      target={reportTarget}
      reporterUser={user}
      onClose={() => setReportTarget(null)}
      onSubmitted={text => {
        setMsg(text);
        setMsgErr(false);
      }}
    />

    <DetailsModal
      isOpen={!!selectedPostModal}
      title={selectedPostModal?.item ? (selectedPostModal.item.title || `${selectedPostModal.item.vehicle_type || "গাড়ি"} ডিউটি`) : "বিস্তারিত"}
      onClose={() => setSelectedPostModal(null)}
    >
      {selectedPostModal && <PostDetailsBody item={selectedPostModal.item} kind={selectedPostModal.kind} />}
    </DetailsModal>

    <DetailsModal
      isOpen={!!selectedNoticeModal}
      title={selectedNoticeModal?.notice?.title || "নোটিফিকেশন বিস্তারিত"}
      onClose={() => setSelectedNoticeModal(null)}
    >
      {selectedNoticeModal && <>
        <p style={{ margin: 0 }}><b>বার্তা:</b> {selectedNoticeModal.notice?.message || "নেই"}</p>
        {selectedNoticeModal.notice?.created_at && (
          <p style={{ margin: 0 }}><b>সময়:</b> {new Date(selectedNoticeModal.notice.created_at).toLocaleString("bn-BD")}</p>
        )}
        {selectedNoticeModal.offer && (
          <div style={{ background: C.bg, padding: 10, borderRadius: 9 }}>
            <p style={{ margin: "0 0 4px" }}><b>কাজের অফার:</b> {selectedNoticeModal.offer.title}</p>
            <p style={{ margin: "0 0 4px" }}><b>গাড়ির ধরন:</b> {selectedNoticeModal.offer.vehicle_type || "নেই"}</p>
            <p style={{ margin: "0 0 4px" }}><b>কর্মস্থল:</b> {selectedNoticeModal.offer.location || "নেই"}</p>
            <p style={{ margin: "0 0 4px" }}><b>প্রস্তাবিত বেতন:</b> {money(selectedNoticeModal.offer.proposed_pay)}</p>
            <p style={{ margin: 0 }}><b>অবস্থা:</b> {selectedNoticeModal.offer.status}</p>
            {selectedNoticeModal.offer.details && <p style={{ margin: "6px 0 0" }}><b>বিস্তারিত:</b> {selectedNoticeModal.offer.details}</p>}
          </div>
        )}
        {selectedNoticeModal.app && (
          <div style={{ background: C.bg, padding: 10, borderRadius: 9 }}>
            <p style={{ margin: "0 0 4px" }}><b>আবেদনের ধরন:</b> {selectedNoticeModal.app.listing_type === "job" ? "স্থায়ী চাকরি" : "বদলি ডিউটি"}</p>
            <p style={{ margin: 0 }}><b>আবেদনের অবস্থা:</b> {selectedNoticeModal.app.status}</p>
          </div>
        )}
        {selectedNoticeModal.post && (
          <div style={{ background: C.bg, padding: 10, borderRadius: 9 }}>
            <p style={{ margin: "0 0 4px" }}><b>পোস্ট:</b> {selectedNoticeModal.post.title || selectedNoticeModal.post.vehicle_type}</p>
            <p style={{ margin: "0 0 4px" }}><b>এলাকা/কর্মস্থল:</b> {selectedNoticeModal.post.location || selectedNoticeModal.post.start_location || "নেই"}</p>
            <p style={{ margin: 0 }}><b>বেতন/পারিশ্রমিক:</b> {money(selectedNoticeModal.post.salary ?? selectedNoticeModal.post.pay)}</p>
          </div>
        )}
      </>}
    </DetailsModal>
  </div>;
}

function OwnerDashboard({ user, profile, refresh, section, setSection, darkMode }) {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState([]);
  const [duties, setDuties] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [apps, setApps] = useState([]);
  const [offers, setOffers] = useState([]);
  const [notices, setNotices] = useState([]);
  const [msg, setMsg] = useState("");
  const [msgErr, setMsgErr] = useState(false);
  const [tab, setTab] = useState("drivers");
  const [editing, setEditing] = useState(null);
  const [privateInfo, setPrivateInfo] = useState({});
  const [selectedApplicantDetails, setSelectedApplicantDetails] = useState(null);
  const [selectedNoticeModal, setSelectedNoticeModal] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);

  const [job, setJob] = useState({
    title: "ড্রাইভার",
    vehicle_type: "কার",
    location: "",
    salary: "",
    morning_duty_time: "",
    night_duty_time: "",
    meal_option: "দুপুর লাঞ্চ",
    description: ""
  });

  const [duty, setDuty] = useState({
    vehicle_type: "কার",
    location: "",
    start_location: "",
    destination: "চট্টগ্রাম সিটি",
    duty_date: "",
    start_time: "",
    end_time: "",
    duration_hours: "",
    pay: "",
    details: ""
  });

  const [offer, setOffer] = useState({
    driver_id: "", title: "", vehicle_type: "কার",
    work_type: "daily", location: "", proposed_pay: "", details: "", start_at: ""
  });

  const [ownerForm, setOwnerForm] = useState({
    full_name: "",
    phone: "",
    address: ""
  });
  const [savingOwnerProfile, setSavingOwnerProfile] = useState(false);
  const [ownerPhotoUploading, setOwnerPhotoUploading] = useState(false);
  const ownerPhotoInputRef = useRef(null);

  const [cancelRegOpen, setCancelRegOpen] = useState(false);
  const [cancelStep, setCancelStep] = useState("email");
  const [cancelEmail, setCancelEmail] = useState("");
  const [cancelOtp, setCancelOtp] = useState("");
  const [sendingCancelOtp, setSendingCancelOtp] = useState(false);
  const [verifyingCancelOtp, setVerifyingCancelOtp] = useState(false);

  const syncOwnerForm = p => {
    setOwnerForm({
      full_name: p?.full_name || user.user_metadata?.full_name || "",
      phone: p?.phone || user.user_metadata?.phone || "",
      address: p?.address || ""
    });
  };

  const load = async () => {
    const [j, d, p, o, n, allAp] = await Promise.all([
      supabase.from("jobs").select("*").eq("owner_id", user.id).order("created_at", { ascending: false }),
      supabase.from("substitute_duties").select("*").eq("owner_id", user.id).order("created_at", { ascending: false }),
      supabase.rpc("get_public_driver_profiles"),
      supabase.from("owner_offers").select("*").eq("owner_id", user.id).order("created_at", { ascending: false }),
      supabase.from("notifications").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      supabase.from("applications").select("*").order("created_at", { ascending: false })
    ]);

    const jobList = j.data || [];
    const dutyList = d.data || [];
    const ownerApps = (allAp.data || []).filter(
      item =>
        (item.listing_type === "job" && jobList.some(x => x.id === item.listing_id)) ||
        (item.listing_type === "substitute_duty" && dutyList.some(x => x.id === item.listing_id))
    );

    const activePostIds = new Set([
      ...jobList.filter(x => x.status === "open").map(x => x.id),
      ...dutyList.filter(x => x.status === "open").map(x => x.id)
    ]);
    const activeAppIds = new Set(
      ownerApps.filter(a => a.status === "pending").map(a => a.id)
    );

    const filteredNotices = (n.data || []).filter(item => {
      if (!item.related_id) return true;
      return activePostIds.has(item.related_id) || activeAppIds.has(item.related_id);
    });

    setJobs(jobList);
    setDuties(dutyList);
    setDrivers(dedupeDrivers(p.data));
    setOffers(o.data || []);
    setNotices(filteredNotices);
    setApps(ownerApps);
  };

  useEffect(() => {
    setCancelEmail(user?.email || "");
    syncOwnerForm(profile);
    load();

    const channel = supabase
      .channel(`owner-live-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        payload => {
          if (payload.eventType === "INSERT" && payload.new) {
            triggerScreenNotification(payload.new.title, payload.new.message);
          }
          load();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "applications" },
        () => load()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "owner_offers", filter: `owner_id=eq.${user.id}` },
        () => load()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user.id]);

  useEffect(() => {
    syncOwnerForm(profile);
  }, [profile]);

  useEffect(() => {
    setCancelRegOpen(false);
    setCancelStep("email");
    setCancelOtp("");
  }, [section]);

  const handleOwnerBoxPhotoChange = async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOwnerPhotoUploading(true);
    setMsg("");
    setMsgErr(false);
    try {
      const photo_path = await uploadFile("driver-photos", user.id, file, "owner-profile");
      const { error } = await supabase.from("profiles").upsert({
        id: user.id,
        role: "owner",
        full_name: ownerForm.full_name || profile?.full_name || user.user_metadata?.full_name || "মালিক",
        phone: ownerForm.phone || profile?.phone || user.user_metadata?.phone || null,
        address: ownerForm.address || profile?.address || null,
        photo_path
      }, { onConflict: "id" });
      if (error) throw error;
      setMsg("প্রোফাইল ছবি পরিবর্তন হয়েছে।");
      setMsgErr(false);
      await refresh();
    } catch (err) {
      setMsg(err.message || "ছবি পরিবর্তন করা যায়নি।");
      setMsgErr(true);
    } finally {
      setOwnerPhotoUploading(false);
      if (ownerPhotoInputRef.current) ownerPhotoInputRef.current.value = "";
    }
  };

  const handleSaveOwnerProfile = async e => {
    e.preventDefault();
    setSavingOwnerProfile(true);
    setMsg("");
    setMsgErr(false);
    try {
      const { error } = await supabase.from("profiles").upsert({
        id: user.id,
        role: "owner",
        full_name: ownerForm.full_name,
        phone: ownerForm.phone,
        address: ownerForm.address,
        photo_path: profile?.photo_path || null
      }, { onConflict: "id" });
      if (error) throw error;

      setMsg("প্রোফাইল সফলভাবে সংরক্ষণ হয়েছে।");
      setMsgErr(false);
      await refresh();
    } catch (err) {
      setMsg(err.message || "প্রোফাইল সংরক্ষণ করা যায়নি।");
      setMsgErr(true);
    } finally {
      setSavingOwnerProfile(false);
    }
  };

  const sendCancelOtp = async e => {
    e.preventDefault();
    setMsg("");
    setMsgErr(false);
    const cleanEmail = cancelEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setMsg("জিমেইল আইডি লিখুন।");
      setMsgErr(true);
      return;
    }
    if (user?.email && cleanEmail !== user.email.trim().toLowerCase()) {
      setMsg("আপনার অ্যাকাউন্টের জিমেইল আইডি লিখুন।");
      setMsgErr(true);
      return;
    }

    setSendingCancelOtp(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { shouldCreateUser: false }
      });
      if (error) throw error;
      setCancelStep("otp");
      setCancelOtp("");
      setMsg("আপনার জিমেইলে ৬ সংখ্যার কোড পাঠানো হয়েছে। কোডটি নিচে দিয়ে ভেরিফাই করুন।");
      setMsgErr(false);
    } catch (err) {
      setMsg(err.message || "কোড পাঠানো যায়নি।");
      setMsgErr(true);
    } finally {
      setSendingCancelOtp(false);
    }
  };

  const verifyCancelOtpAndCancelReg = async e => {
    e.preventDefault();
    setMsg("");
    setMsgErr(false);
    const cleanEmail = cancelEmail.trim().toLowerCase();
    const cleanCode = cancelOtp.replace(/\D/g, "").trim();

    if (cleanCode.length < 6) {
      setMsg("জিমেইলে আসা ৬ সংখ্যার কোডটি লিখুন।");
      setMsgErr(true);
      return;
    }

    setVerifyingCancelOtp(true);
    try {
      const { error: verifyErr } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: cleanCode,
        type: "email"
      });
      if (verifyErr) throw verifyErr;

      const { error: rpcErr } = await supabase.rpc("delete_my_owner_account");
      if (rpcErr) throw rpcErr;

      await supabase.auth.signOut();
      await refresh();
      navigate("/");
    } catch (err) {
      setMsg(err.message || "রেজিস্ট্রেশন বাতিল করা যায়নি।");
      setMsgErr(true);
    } finally {
      setVerifyingCancelOtp(false);
    }
  };

  const savePost = async (type, e) => {
    e.preventDefault();
    setMsg("");
    setMsgErr(false);
    const table = type === "jobs" ? "jobs" : "substitute_duties";

    const values = type === "jobs"
      ? {
          title: job.title || "ড্রাইভার",
          vehicle_type: job.vehicle_type || "কার",
          location: job.location,
          salary: job.salary ? Number(job.salary) : null,
          morning_duty_time: job.morning_duty_time ? format12HourTime(job.morning_duty_time.trim()) : null,
          night_duty_time: job.night_duty_time ? format12HourTime(job.night_duty_time.trim()) : null,
          meal_option: job.meal_option || "দুপুর লাঞ্চ",
          description: job.description || null,
          owner_id: user.id,
          status: "open"
        }
      : {
          ...duty,
          vehicle_type: duty.vehicle_type || "কার",
          destination: duty.destination || "চট্টগ্রাম সিটি",
          start_time: duty.start_time ? format12HourTime(duty.start_time) : null,
          end_time: duty.end_time ? format12HourTime(duty.end_time) : null,
          owner_id: user.id,
          pay: duty.pay ? Number(duty.pay) : null,
          duration_hours: duty.duration_hours !== "" && duty.duration_hours !== null ? Number(duty.duration_hours) : null,
          status: "open"
        };

    const result = editing
      ? await supabase.from(table).update(values).eq("id", editing.id)
      : await supabase.from(table).insert(values);

    if (result.error) {
      setMsg(result.error.message);
      setMsgErr(true);
    } else {
      if (!editing) {
        invokeSendPush({
          event: type === "jobs" ? "new_job_post" : "new_duty_post",
          title: type === "jobs" ? "নতুন চাকরির পোস্ট" : "নতুন বদলি ডিউটি",
          message: type === "jobs"
            ? `${values.title} (${values.location}) — নতুন চাকরি পোস্ট হয়েছে।`
            : `${values.vehicle_type} (${values.location}) — নতুন বদলি ডিউটি পোস্ট হয়েছে।`,
          record: values
        });
      }
      setMsg("পোস্ট সংরক্ষণ হয়েছে।");
      setMsgErr(false);
      setEditing(null);
      setJob({
        title: "ড্রাইভার",
        vehicle_type: "কার",
        location: "",
        salary: "",
        morning_duty_time: "",
        night_duty_time: "",
        meal_option: "দুপুর লাঞ্চ",
        description: ""
      });
      setDuty({
        vehicle_type: "কার",
        location: "",
        start_location: "",
        destination: "চট্টগ্রাম সিটি",
        duty_date: "",
        start_time: "",
        end_time: "",
        duration_hours: "",
        pay: "",
        details: ""
      });
      load();
    }
  };

  const deletePost = async (type, id) => {
    if (!window.confirm("এই পোস্টটি এবং এর সাথে যুক্ত আবেদনগুলো ডিলিট করবেন?")) return;

    const listingType = type === "jobs" ? "job" : "substitute_duty";
    await supabase.from("applications").delete().eq("listing_type", listingType).eq("listing_id", id);

    const { error } = await supabase.from(type).delete().eq("id", id);
    setMsg(error ? error.message : "পোস্ট ও সংশ্লিষ্ট আবেদন ডিলিট হয়েছে।");
    setMsgErr(!!error);
    load();
  };

  const sendOffer = async e => {
    e.preventDefault();
    const offerPayload = {
      ...offer, owner_id: user.id,
      proposed_pay: offer.proposed_pay ? Number(offer.proposed_pay) : null,
      start_at: offer.start_at || null, status: "pending"
    };
    const { error } = await supabase.from("owner_offers").insert(offerPayload);
    setMsg(error ? error.message : "আবেদন পাঠানো হয়েছে।");
    setMsgErr(!!error);
    if (!error) {
      invokeSendPush({
        event: "new_owner_offer",
        target_user_id: offerPayload.driver_id,
        title: "নতুন কাজের অফার এসেছে",
        message: `${offerPayload.title || "কাজের অফার"} (${offerPayload.location || "চট্টগ্রাম"}) — অফার পাঠানো হয়েছে।`,
        record: offerPayload
      });
      setOffer({
        driver_id: "", title: "", vehicle_type: "কার",
        work_type: "daily", location: "", proposed_pay: "", details: "", start_at: ""
      });
      load();
    }
  };

  const setAppStatus = async (id, status) => {
    const { data: updatedApp, error } = await supabase
      .from("applications")
      .update({ status })
      .eq("id", id)
      .select()
      .maybeSingle();
    setMsg(error ? error.message : "আবেদনের অবস্থা আপডেট হয়েছে।");
    setMsgErr(!!error);
    if (!error) {
      invokeSendPush({
        event: "application_status_updated",
        target_user_id: updatedApp?.driver_id,
        title: status === "accepted" ? "আপনার আবেদন গ্রহণ করা হয়েছে" : "আবেদনের অবস্থা আপডেট হয়েছে",
        message: `আপনার আবেদনটির অবস্থা এখন: ${status}`,
        record: updatedApp || { id, status }
      });
      load();
    }
  };

  const reveal = async driverId => {
    const { data, error } = await supabase.rpc("get_driver_private_contact", {
      p_driver_id: driverId
    });
    if (error) {
      setMsg(error.message);
      setMsgErr(true);
      return;
    }
    const info = data?.[0];
    if (!info) {
      setMsg("ব্যক্তিগত তথ্য দেখার অনুমতি নেই। আগে আবেদন বা কাজের অনুরোধ গ্রহণ করুন।");
      setMsgErr(true);
      return;
    }

    const files = {};
    for (const key of ["cv_path", "license_path"]) {
      if (info[key]) {
        const { data: signed, error: fileError } = await supabase.storage
          .from("driver-private").createSignedUrl(info[key], 120);
        if (!fileError) files[key] = signed?.signedUrl;
      }
    }
    setPrivateInfo(p => ({ ...p, [driverId]: { ...info, ...files } }));
  };

  const openApplicantDetailsModal = app => {
    const pub = driverById(app.driver_id);
    const priv = privateInfo[app.driver_id] || null;
    const postObj = app.listing_type === "job"
      ? jobs.find(j => j.id === app.listing_id)
      : duties.find(d => d.id === app.listing_id);

    setSelectedApplicantDetails({
      app,
      pub,
      priv,
      postObj
    });
  };

  const openOwnerNoticeDetails = n => {
    const matchedApp = apps.find(a => a.id === n.related_id);
    const matchedOffer = offers.find(o => o.id === n.related_id);
    const matchedJob = jobs.find(j => j.id === n.related_id);
    const matchedDuty = duties.find(d => d.id === n.related_id);
    const applicantDriver = matchedApp ? driverById(matchedApp.driver_id) : (matchedOffer ? driverById(matchedOffer.driver_id) : null);

    setSelectedNoticeModal({
      notice: n,
      app: matchedApp || null,
      offer: matchedOffer || null,
      post: matchedJob || matchedDuty || null,
      driver: applicantDriver || null
    });
  };

  const driverById = id => drivers.find(d => d.driver_id === id);

  const startEdit = (type, item) => {
    setSection("dashboard");
    setEditing({ type, id: item.id });
    if (type === "jobs") {
      setJob({
        title: item.title || "ড্রাইভার",
        vehicle_type: item.vehicle_type || "কার",
        location: item.location || "",
        salary: item.salary ?? "",
        morning_duty_time: item.morning_duty_time || "",
        night_duty_time: item.night_duty_time || "",
        meal_option: item.meal_option || "দুপুর লাঞ্চ",
        description: item.description || ""
      });
    } else {
      setDuty({
        vehicle_type: item.vehicle_type || "কার",
        location: item.location || "",
        start_location: item.start_location || "",
        destination: item.destination || "চট্টগ্রাম সিটি",
        duty_date: item.duty_date || "",
        start_time: item.start_time || "",
        end_time: item.end_time || "",
        duration_hours: item.duration_hours !== null && item.duration_hours !== undefined ? String(item.duration_hours) : "",
        pay: item.pay ?? "",
        details: item.details || ""
      });
    }
    setTab(type);
  };

  const dashboardTabs = [
    ["drivers", "ড্রাইভার খুঁজুন"],
    ["posts", "আমার পোস্ট"],
    ["jobs", "স্থায়ী চাকরি পোস্ট"],
    ["substitute_duties", "বদলি ডিউটি পোস্ট"],
    ["applications", "ড্রাইভারের আবেদন"],
    ["offers", "ড্রাইভারকে পাঠানো আবেদন"]
  ];

  return <div>
    <PushPromptBanner userId={user?.id} darkMode={darkMode} />
    <Notice text={msg} error={msgErr} />

    {section === "admin" && (
      <AdminPanel user={user} profile={profile} />
    )}

    {section === "dashboard" && (
      <>
        <Panel
          title="ড্যাশবোর্ড"
          right={
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <Btn tone="green" onClick={() => subscribeUserToPush(user?.id, { silent: false })}>
                <Bell size={16} /> নোটিফিকেশন চালু করুন
              </Btn>
              <span style={{ color: C.muted }}>{profile?.full_name || "মালিক"}</span>
            </div>
          }
        >
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {dashboardTabs.map(([v, l]) => <button key={v} onClick={() => setTab(v)} style={{
              padding: "9px 12px", borderRadius: 8, border: `1px solid ${C.border}`,
              background: tab === v ? C.navy : "#fff",
              color: tab === v ? "#fff" : C.navy, fontWeight: 700, cursor: "pointer"
            }}>{l}</button>)}
          </div>
        </Panel>

        {tab === "drivers" && <Panel title="ড্রাইভার খুঁজুন">
          <p style={{ color: C.muted }}>শুধু প্রকাশ্য প্রোফাইল দেখানো হবে।</p>
          <div style={cardsGrid}>
            {drivers.map(d => <article key={d.driver_id} style={cardStyle}>
              {d.photo_path && <img src={publicPhoto(d.photo_path)} alt="ড্রাইভার" style={{
                width: 82, height: 82, objectFit: "cover", borderRadius: "50%"
              }} />}
              <h3>{d.full_name || "নাম দেওয়া হয়নি"}</h3>
              <p>{d.experience_years || 0} বছর অভিজ্ঞতা</p>
              <p>{d.skills || "দক্ষতা উল্লেখ নেই"}</p>
              <p><MapPin size={14} /> {d.address || "ঠিকানা নেই"}</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Btn onClick={() => {
                  setOffer({ ...offer, driver_id: d.driver_id });
                  setTab("sendoffer");
                }}>ড্রাইভারকে আবেদন পাঠান</Btn>
                {d.driver_id !== user.id && (
                  <Btn
                    tone="light"
                    onClick={() => setReportTarget({
                      userId: d.driver_id,
                      role: "driver",
                      name: d.full_name || "ড্রাইভার"
                    })}
                    style={{ color: C.red }}
                  >
                    <Flag size={14} /> অভিযোগ করুন
                  </Btn>
                )}
              </div>
            </article>)}
          </div>
        </Panel>}

        {tab === "posts" && <Panel title="আমার পোস্ট">
          <h3>স্থায়ী চাকরি</h3>
          {jobs.length ? jobs.map(x => <div key={x.id} style={listRow}>
            <div>
              <b>{x.title}</b>
              <p>{x.vehicle_type ? `${x.vehicle_type} · ` : ""}{x.location} · {money(x.salary)}</p>
              {(x.morning_duty_time || x.night_duty_time || x.meal_option) && (
                <small style={{ color: C.muted }}>
                  {x.morning_duty_time ? `সকাল - ${format12HourTime(x.morning_duty_time)}` : ""}
                  {x.morning_duty_time && x.night_duty_time ? " | " : ""}
                  {x.night_duty_time ? `রাত - ${format12HourTime(x.night_duty_time)}` : ""}
                  {(x.morning_duty_time || x.night_duty_time) && x.meal_option ? " | " : ""}
                  {x.meal_option ? `খাবার: ${x.meal_option}` : ""}
                </small>
              )}
            </div>
            <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
              <Btn tone="light" onClick={() => startEdit("jobs", x)}>Edit</Btn>
              <Btn tone="red" onClick={() => deletePost("jobs", x.id)}><Trash2 size={15} /> Delete</Btn>
            </div>
          </div>) : "কোনো পোস্ট নেই।"}

          <h3>বদলি ডিউটি</h3>
          {duties.length ? duties.map(x => <div key={x.id} style={listRow}>
            <div>
              <b>{x.vehicle_type}</b>
              <p>
                {x.location}
                {x.destination ? ` · গন্তব্য: ${x.destination}` : ""}
                {x.duration_hours ? ` · ${x.duration_hours} ঘণ্টা` : ""}
                {x.duty_date ? ` · ${x.duty_date}` : ""}
                {(x.start_time || x.end_time) ? ` · ${format12HourTime(x.start_time)}${x.start_time && x.end_time ? " - " : ""}${format12HourTime(x.end_time)}` : ""}
                {` · ${money(x.pay)}`}
              </p>
            </div>
            <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
              <Btn tone="light" onClick={() => startEdit("substitute_duties", x)}>Edit</Btn>
              <Btn tone="red" onClick={() => deletePost("substitute_duties", x.id)}><Trash2 size={15} /> Delete</Btn>
            </div>
          </div>) : "কোনো পোস্ট নেই।"}
        </Panel>}

        {tab === "jobs" && <Panel title={editing?.type === "jobs" ? "চাকরির পোস্ট সম্পাদনা" : "স্থায়ী চাকরি পোস্ট"}>
          <form onSubmit={e => savePost("jobs", e)} style={formGrid}>
            <SelectField
              label="পদের নাম"
              value={job.title}
              onChange={e => setJob({ ...job, title: e.target.value })}
              options={JOB_POSITION_OPTIONS}
            />

            <SelectField
              label="গাড়ির ধরন"
              value={job.vehicle_type}
              onChange={e => setJob({ ...job, vehicle_type: e.target.value })}
              options={VEHICLE_TYPE_OPTIONS}
            />

            <Field
              label="কর্মস্থল"
              value={job.location}
              onChange={e => setJob({ ...job, location: e.target.value })}
              required
            />

            <Field
              label="মাসিক বেতন"
              type="number"
              value={job.salary || ""}
              onChange={e => setJob({ ...job, salary: e.target.value })}
            />

            <div style={{ gridColumn: "1/-1", display: "grid", gap: 10 }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: C.navy }}>ডিউটি</span>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 12 }}>
                <Clock12Picker
                  label="সকাল - ডিউটি সময়"
                  value={job.morning_duty_time || ""}
                  onChange={val => setJob({ ...job, morning_duty_time: val })}
                />

                <Clock12Picker
                  label="রাত - ডিউটি সময়"
                  value={job.night_duty_time || ""}
                  onChange={val => setJob({ ...job, night_duty_time: val })}
                />
              </div>
            </div>

            <SelectField
              label="খাবার"
              value={job.meal_option || "দুপুর লাঞ্চ"}
              onChange={e => setJob({ ...job, meal_option: e.target.value })}
              options={MEAL_OPTIONS}
            />

            <Field
              label="বিস্তারিত"
              as="textarea"
              value={job.description || ""}
              onChange={e => setJob({ ...job, description: e.target.value })}
            />

            <div style={{ gridColumn: "1/-1", display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Btn type="submit">{editing?.type === "jobs" ? "পরিবর্তন সংরক্ষণ" : "চাকরি পোস্ট করুন"}</Btn>
              {editing && <Btn tone="light" onClick={() => setEditing(null)}>বাতিল</Btn>}
            </div>
          </form>
        </Panel>}

        {tab === "substitute_duties" && <Panel title={editing?.type === "substitute_duties" ? "ডিউটি পোস্ট সম্পাদনা" : "বদলি ডিউটি পোস্ট"}>
          <form onSubmit={e => savePost("substitute_duties", e)} style={formGrid}>
            <SelectField
              label="গাড়ির ধরন"
              value={duty.vehicle_type}
              onChange={e => setDuty({ ...duty, vehicle_type: e.target.value })}
              options={VEHICLE_TYPE_OPTIONS}
            />

            <Field
              label="এলাকা"
              value={duty.location}
              onChange={e => setDuty({ ...duty, location: e.target.value })}
              required
            />

            <Field
              label="শুরুর স্থান"
              value={duty.start_location || ""}
              onChange={e => setDuty({ ...duty, start_location: e.target.value })}
            />

            <SelectField
              label="গন্তব্য"
              value={duty.destination || "চট্টগ্রাম সিটি"}
              onChange={e => setDuty({ ...duty, destination: e.target.value })}
              options={DESTINATION_OPTIONS}
            />

            <Field
              label="ডিউটির তারিখ"
              type="date"
              value={duty.duty_date || ""}
              onChange={e => setDuty({ ...duty, duty_date: e.target.value })}
            />

            <Clock12Picker
              label="শুরু"
              value={duty.start_time || ""}
              onChange={val => setDuty({ ...duty, start_time: val })}
            />

            <Clock12Picker
              label="শেষ"
              value={duty.end_time || ""}
              onChange={val => setDuty({ ...duty, end_time: val })}
            />

            <SelectField
              label="ঘণ্টা"
              value={duty.duration_hours !== null && duty.duration_hours !== undefined ? String(duty.duration_hours) : ""}
              onChange={e => setDuty({ ...duty, duration_hours: e.target.value })}
              options={DUTY_HOUR_OPTIONS}
            />

            <Field
              label="মোট পারিশ্রমিক"
              type="number"
              value={duty.pay || ""}
              onChange={e => setDuty({ ...duty, pay: e.target.value })}
            />

            <Field
              label="বিস্তারিত"
              as="textarea"
              value={duty.details || ""}
              onChange={e => setDuty({ ...duty, details: e.target.value })}
            />

            <div style={{ gridColumn: "1/-1", display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Btn type="submit">{editing?.type === "substitute_duties" ? "পরিবর্তন সংরক্ষণ" : "ডিউটি পোস্ট করুন"}</Btn>
              {editing && <Btn tone="light" onClick={() => setEditing(null)}>বাতিল</Btn>}
            </div>
          </form>
        </Panel>}

        {tab === "sendoffer" && <Panel title="ড্রাইভারকে আবেদন পাঠান" right={<Btn tone="light" onClick={() => setTab("drivers")}>ড্রাইভার তালিকা</Btn>}>
          <form onSubmit={sendOffer} style={formGrid}>
            <SelectField label="ড্রাইভার" value={offer.driver_id}
              onChange={e => setOffer({ ...offer, driver_id: e.target.value })}
              options={[
                { value: "", label: "ড্রাইভার নির্বাচন করুন" },
                ...drivers.map(d => ({ value: d.driver_id, label: d.full_name || d.driver_id }))
              ]} />
            <Field label="কাজের শিরোনাম" value={offer.title} onChange={e => setOffer({ ...offer, title: e.target.value })} required />
            <SelectField
              label="গাড়ির ধরন"
              value={offer.vehicle_type}
              onChange={e => setOffer({ ...offer, vehicle_type: e.target.value })}
              options={VEHICLE_TYPE_OPTIONS}
            />
            <SelectField label="কাজের ধরন" value={offer.work_type}
              onChange={e => setOffer({ ...offer, work_type: e.target.value })}
              options={[
                { value: "permanent", label: "স্থায়ী" },
                { value: "substitute", label: "বদলি" },
                { value: "part-time", label: "পার্ট-টাইম" },
                { value: "daily", label: "দৈনিক" },
                { value: "weekly", label: "সাপ্তাহিক" },
                { value: "monthly", label: "মাসিক" }
              ]} />
            <Field label="কর্মস্থল" value={offer.location} onChange={e => setOffer({ ...offer, location: e.target.value })} />
            <Field label="প্রস্তাবিত বেতন" type="number" value={offer.proposed_pay || ""} onChange={e => setOffer({ ...offer, proposed_pay: e.target.value })} />
            <Field label="কাজ শুরুর সময়" type="datetime-local" value={offer.start_at || ""} onChange={e => setOffer({ ...offer, start_at: e.target.value })} />
            <Field label="বিস্তারিত" as="textarea" value={offer.details} onChange={e => setOffer({ ...offer, details: e.target.value })} />
            <div style={{ gridColumn: "1/-1" }}>
              <Btn type="submit" disabled={!offer.driver_id}>আবেদন পাঠান</Btn>
            </div>
          </form>
        </Panel>}

        {tab === "applications" && <Panel title="ড্রাইভারের আবেদন">
          {apps.length ? apps.map(a => {
            const d = driverById(a.driver_id);
            return <div key={a.id} style={listRow}>
              <div>
                <b>{d?.full_name || "ড্রাইভার"}</b>
                <p>{a.listing_type === "job" ? "স্থায়ী চাকরি" : "বদলি ডিউটি"} · আবেদন: {a.status}</p>
                <p>{d?.experience_years || 0} বছর · {d?.skills || ""} · {d?.address || ""}</p>
                {a.status === "accepted" && <>
                  <Btn tone="light" onClick={() => reveal(a.driver_id)}>ব্যক্তিগত তথ্য দেখুন</Btn>
                  {privateInfo[a.driver_id] && <PrivateInfo info={privateInfo[a.driver_id]} />}
                </>}
              </div>
              <div style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center" }}>
                <Btn tone="light" onClick={() => openApplicantDetailsModal(a)}>বিস্তারিত</Btn>
                {a.driver_id !== user.id && (
                  <Btn
                    tone="light"
                    onClick={() => setReportTarget({
                      userId: a.driver_id,
                      role: "driver",
                      name: d?.full_name || "ড্রাইভার"
                    })}
                    style={{ color: C.red }}
                  >
                    <Flag size={14} /> অভিযোগ করুন
                  </Btn>
                )}
                {a.status === "pending" && <>
                  <Btn onClick={() => setAppStatus(a.id, "accepted")}>গ্রহণ</Btn>
                  <Btn tone="red" onClick={() => setAppStatus(a.id, "rejected")}>প্রত্যাখ্যান</Btn>
                </>}
              </div>
            </div>;
          }) : "এখনো কোনো আবেদন আসেনি।"}
        </Panel>}

        {tab === "offers" && <Panel title="ড্রাইভারকে পাঠানো আবেদন">
          {offers.length ? offers.map(o => {
            const d = driverById(o.driver_id);
            return <div key={o.id} style={listRow}>
              <div>
                <b>{o.title}</b>
                <p>ড্রাইভার: {d?.full_name || "ড্রাইভার"} · অবস্থা: {o.status} · বেতন: {money(o.proposed_pay)}</p>
                {o.status === "accepted" && <>
                  <Btn tone="light" onClick={() => reveal(o.driver_id)}>ড্রাইভারের ব্যক্তিগত তথ্য দেখুন</Btn>
                  {privateInfo[o.driver_id] && <PrivateInfo info={privateInfo[o.driver_id]} />}
                </>}
              </div>
            </div>;
          }) : "কোনো আবেদন পাঠানো হয়নি।"}
        </Panel>}
      </>
    )}

    {section === "profile" && (
      <>
        <h1>আমার প্রোফাইল</h1>

        <div style={{ marginBottom: 14, display: "grid", gap: 8, width: "fit-content" }}>
          {profile?.photo_path ? (
            <img
              src={publicPhoto(profile.photo_path)}
              alt="প্রোফাইল ছবি"
              style={{ width: 92, height: 108, objectFit: "cover", borderRadius: 6, border: `1px solid ${C.border}` }}
            />
          ) : (
            <div style={{
              width: 92, height: 108, borderRadius: 6, background: "#fff",
              border: `1px solid ${C.border}`, display: "grid", placeItems: "center",
              color: C.muted, fontSize: 13
            }}>ছবি নেই</div>
          )}

          <input
            ref={ownerPhotoInputRef}
            type="file"
            accept="image/*"
            onChange={handleOwnerBoxPhotoChange}
            style={{ display: "none" }}
          />
          <Btn
            tone="light"
            disabled={ownerPhotoUploading}
            onClick={() => ownerPhotoInputRef.current?.click()}
            style={{ padding: "7px 11px", fontSize: 13 }}
          >
            <Camera size={14} /> {ownerPhotoUploading ? "ছবি বদলানো হচ্ছে..." : "ছবি পরিবর্তন"}
          </Btn>
        </div>

        <form onSubmit={handleSaveOwnerProfile}>
          <Panel title="মালিকের প্রোফাইল তথ্য">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 14 }}>
              <Field
                label="পূর্ণ নাম"
                value={ownerForm.full_name}
                onChange={e => setOwnerForm(f => ({ ...f, full_name: e.target.value }))}
                required
              />
              <Field
                label="মোবাইল নম্বর"
                type="tel"
                value={ownerForm.phone}
                onChange={e => setOwnerForm(f => ({ ...f, phone: e.target.value }))}
              />
              <Field
                label="ঠিকানা"
                value={ownerForm.address}
                onChange={e => setOwnerForm(f => ({ ...f, address: e.target.value }))}
              />
            </div>

            <div style={{ marginTop: 18 }}>
              <Btn type="submit" disabled={savingOwnerProfile}>
                {savingOwnerProfile ? "সংরক্ষণ হচ্ছে..." : "প্রোফাইল সংরক্ষণ করুন"}
              </Btn>
            </div>
          </Panel>
        </form>

        <Panel title="রেজিস্ট্রেশন বাতিল করে বের হওয়া">
          {!cancelRegOpen ? (
            <Btn tone="red" onClick={() => {
              setCancelRegOpen(true);
              setCancelStep("email");
              setCancelOtp("");
            }}>
              <UserX size={15} /> রেজিস্ট্রেশন বাতিল করুন
            </Btn>
          ) : (
            <div style={{
              border: `1px solid ${C.border}`,
              borderRadius: 12,
              padding: 14,
              background: "#F9FCFF",
              maxWidth: 440
            }}>
              <div style={{ fontWeight: 800, color: C.navy, marginBottom: 10, fontSize: 15 }}>
                বাতিল করতে নিচে জিমেইল আইডি দিয়ে নিশ্চিত করুন
              </div>

              {cancelStep === "email" ? (
                <form onSubmit={sendCancelOtp} style={{ display: "grid", gap: 10 }}>
                  <Field
                    label="জিমেইল আইডি"
                    type="email"
                    value={cancelEmail}
                    onChange={e => setCancelEmail(e.target.value)}
                    placeholder="example@gmail.com"
                    required
                  />
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Btn type="submit" tone="red" disabled={sendingCancelOtp}>
                      {sendingCancelOtp ? "কোড পাঠানো হচ্ছে..." : "বাতিল করুন"}
                    </Btn>
                    <Btn tone="light" onClick={() => {
                      setCancelRegOpen(false);
                      setCancelOtp("");
                    }}>ফিরে যান</Btn>
                  </div>
                </form>
              ) : (
                <form onSubmit={verifyCancelOtpAndCancelReg} style={{ display: "grid", gap: 10 }}>
                  <Field
                    label="জিমেইলে আসা ৬ সংখ্যার কোড"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={cancelOtp}
                    onChange={e => setCancelOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="123456"
                    required
                  />
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Btn type="submit" tone="red" disabled={verifyingCancelOtp}>
                      {verifyingCancelOtp ? "ভেরিফাই হচ্ছে..." : "ভেরিফাই"}
                    </Btn>
                    <Btn tone="light" onClick={() => setCancelStep("email")}>
                      জিমেইল বদলান
                    </Btn>
                  </div>
                </form>
              )}
            </div>
          )}
        </Panel>
      </>
    )}

    {section === "notifications" && (
      <>
        <h1>নোটিফিকেশন</h1>
        <Panel title="নোটিফিকেশন">
          {notices.length ? notices.map(n => <div key={n.id} style={listRow}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <b>{n.title}</b>
              <p style={{ margin: "4px 0 0" }}>{n.message}</p>
            </div>
            <Btn tone="light" onClick={() => openOwnerNoticeDetails(n)}>বিস্তারিত</Btn>
          </div>) : "নতুন নোটিফিকেশন নেই।"}
        </Panel>
      </>
    )}

    <ReportModal
      target={reportTarget}
      reporterUser={user}
      onClose={() => setReportTarget(null)}
      onSubmitted={text => {
        setMsg(text);
        setMsgErr(false);
      }}
    />

    <DetailsModal
      isOpen={!!selectedApplicantDetails}
      title={selectedApplicantDetails?.pub?.full_name || "আবেদনকারী ড্রাইভারের বিস্তারিত"}
      onClose={() => setSelectedApplicantDetails(null)}
    >
      {selectedApplicantDetails && <>
        {selectedApplicantDetails.pub?.photo_path && (
          <img
            src={publicPhoto(selectedApplicantDetails.pub.photo_path)}
            alt="ড্রাইভার"
            style={{ width: 84, height: 84, objectFit: "cover", borderRadius: "50%" }}
          />
        )}
        <p style={{ margin: 0 }}><b>নাম:</b> {selectedApplicantDetails.pub?.full_name || selectedApplicantDetails.priv?.full_name || "নেই"}</p>
        <p style={{ margin: 0 }}><b>আবেদনের ধরন:</b> {selectedApplicantDetails.app.listing_type === "job" ? "স্থায়ী চাকরি" : "বদলি ডিউটি"}</p>
        <p style={{ margin: 0 }}><b>আবেদনের অবস্থা:</b> {selectedApplicantDetails.app.status}</p>
        <p style={{ margin: 0 }}><b>অভিজ্ঞতা:</b> {selectedApplicantDetails.pub?.experience_years || 0} বছর</p>
        <p style={{ margin: 0 }}><b>দক্ষতা:</b> {selectedApplicantDetails.pub?.skills || "নেই"}</p>
        <p style={{ margin: 0 }}><b>ঠিকানা:</b> {selectedApplicantDetails.pub?.address || selectedApplicantDetails.priv?.address || "নেই"}</p>
        {selectedApplicantDetails.app.message && (
          <p style={{ margin: 0 }}><b>আবেদনের বার্তা:</b> {selectedApplicantDetails.app.message}</p>
        )}
        {selectedApplicantDetails.priv && <>
          <p style={{ margin: 0 }}><b>মোবাইল নম্বর:</b> {selectedApplicantDetails.priv.phone || "নেই"}</p>
          {selectedApplicantDetails.priv.license_number && (
            <p style={{ margin: 0 }}><b>লাইসেন্স:</b> {selectedApplicantDetails.priv.license_number} ({selectedApplicantDetails.priv.license_type || ""})</p>
          )}
        </>}
      </>}
    </DetailsModal>

    <DetailsModal
      isOpen={!!selectedNoticeModal}
      title={selectedNoticeModal?.notice?.title || "নোটিফিকেশন বিস্তারিত"}
      onClose={() => setSelectedNoticeModal(null)}
    >
      {selectedNoticeModal && <>
        <p style={{ margin: 0 }}><b>বার্তা:</b> {selectedNoticeModal.notice?.message || "নেই"}</p>
        {selectedNoticeModal.notice?.created_at && (
          <p style={{ margin: 0 }}><b>সময়:</b> {new Date(selectedNoticeModal.notice.created_at).toLocaleString("bn-BD")}</p>
        )}
        {selectedNoticeModal.driver && (
          <div style={{ background: C.bg, padding: 10, borderRadius: 9 }}>
            <p style={{ margin: "0 0 4px" }}><b>ড্রাইভার:</b> {selectedNoticeModal.driver.full_name || "নেই"}</p>
            <p style={{ margin: "0 0 4px" }}><b>অভিজ্ঞতা:</b> {selectedNoticeModal.driver.experience_years || 0} বছর</p>
            <p style={{ margin: "0 0 4px" }}><b>দক্ষতা:</b> {selectedNoticeModal.driver.skills || "নেই"}</p>
            <p style={{ margin: 0 }}><b>ঠিকানা:</b> {selectedNoticeModal.driver.address || "নেই"}</p>
          </div>
        )}
        {selectedNoticeModal.post && (
          <div style={{ background: C.bg, padding: 10, borderRadius: 9 }}>
            <p style={{ margin: "0 0 4px" }}><b>পোস্ট:</b> {selectedNoticeModal.post.title || selectedNoticeModal.post.vehicle_type}</p>
            <p style={{ margin: "0 0 4px" }}><b>এলাকা/কর্মস্থল:</b> {selectedNoticeModal.post.location || selectedNoticeModal.post.start_location || "নেই"}</p>
            <p style={{ margin: 0 }}><b>বেতন/পারিশ্রমিক:</b> {money(selectedNoticeModal.post.salary ?? selectedNoticeModal.post.pay)}</p>
          </div>
        )}
        {selectedNoticeModal.offer && (
          <div style={{ background: C.bg, padding: 10, borderRadius: 9 }}>
            <p style={{ margin: "0 0 4px" }}><b>অফার:</b> {selectedNoticeModal.offer.title}</p>
            <p style={{ margin: 0 }}><b>অবস্থা:</b> {selectedNoticeModal.offer.status}</p>
          </div>
        )}
      </>}
    </DetailsModal>
  </div>;
}

function PrivateInfo({ info }) {
  return <div style={{ background: C.pale, padding: 10, borderRadius: 9, marginTop: 9 }}>
    <p>নাম: {info.full_name || "নেই"}</p>
    <p>ঠিকানা: {info.address || "নেই"}</p>
    <p>ফোন: {info.phone || "নেই"}</p>
    {info.license_number && <p>লাইসেন্স: {info.license_number} ({info.license_type || ""})</p>}
    {info.cv_path && <p><a href={info.cv_path} target="_blank" rel="noreferrer">CV খুলুন</a></p>}
    {info.license_path && <p><a href={info.license_path} target="_blank" rel="noreferrer">লাইসেন্সের ছবি খুলুন</a></p>}
  </div>;
}

function Dashboard({
  user, profile, refresh,
  driverSection, setDriverSection, ownerSection, setOwnerSection, darkMode
}) {
  const role = profile?.role || user.user_metadata?.role || "driver";
  const canSeeAdmin = isAdminUser(user, profile);

  const safeDriverSection = driverSection === "admin" && !canSeeAdmin ? "dashboard" : driverSection;
  const safeOwnerSection = ownerSection === "admin" && !canSeeAdmin ? "dashboard" : ownerSection;

  return <div style={mainStyle}>
    {isAccountBanned(profile) && !canSeeAdmin && (
      <div style={{
        background: "#fff0ef",
        border: `1px solid ${C.red}`,
        color: C.red,
        borderRadius: 12,
        padding: 14,
        marginBottom: 16,
        fontWeight: 700,
        lineHeight: 1.6
      }}>
        {getBanMessage(profile)}
      </div>
    )}
    {role === "owner"
      ? <OwnerDashboard
          user={user}
          profile={profile}
          refresh={refresh}
          section={safeOwnerSection}
          setSection={setOwnerSection}
          darkMode={darkMode}
        />
      : <DriverDashboard
          user={user}
          profile={profile}
          refresh={refresh}
          section={safeDriverSection}
          setSection={setDriverSection}
          darkMode={darkMode}
        />}
  </div>;
}

function App() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [driverSection, setDriverSection] = useState("dashboard");
  const [ownerSection, setOwnerSection] = useState("dashboard");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [language, setLanguage] = useState("bn");
  const [darkMode, setDarkMode] = useState(false);

  const refresh = async () => {
    const { data: { user: u } } = await supabase.auth.getUser();
    setUser(u || null);

    if (u) {
      const { data: p } = await supabase.from("profiles").select("*")
        .eq("id", u.id).maybeSingle();
      setProfile(p || {
        id: u.id,
        role: u.user_metadata?.role,
        full_name: u.user_metadata?.full_name,
        phone: u.user_metadata?.phone
      });
    } else {
      setProfile(null);
    }
  };

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      const u = data.session?.user || null;
      setUser(u);

      if (u) {
        const { data: p } = await supabase.from("profiles").select("*")
          .eq("id", u.id).maybeSingle();
        if (mounted) {
          setProfile(p || {
            id: u.id,
            role: u.user_metadata?.role,
            full_name: u.user_metadata?.full_name,
            phone: u.user_metadata?.phone
          });
        }
      }

      if (mounted) setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        setUser(null);
        setProfile(null);
      } else if (session?.user) {
        setUser(session.user);
        Promise.resolve().then(() => refresh());
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setDriverSection("dashboard");
    setOwnerSection("dashboard");
    navigate("/");
  };

  if (loading) return <div style={{ padding: 30, textAlign: "center" }}>লোড হচ্ছে...</div>;

  return <div className="app-shell" style={{
    minHeight: "100vh", display: "flex", flexDirection: "column",
    background: darkMode ? "#061121" : "#062C58",
    color: darkMode ? "#E6F1FF" : C.navy,
    fontFamily: "'Hind Siliguri',Arial,sans-serif"
  }}>
    <Header
      user={user}
      profile={profile}
      role={profile?.role}
      driverSection={driverSection}
      setDriverSection={setDriverSection}
      ownerSection={ownerSection}
      setOwnerSection={setOwnerSection}
      onOpenDrawer={() => setDrawerOpen(true)}
      language={language}
      darkMode={darkMode}
    />

    <SideDrawer
      open={drawerOpen}
      onClose={() => setDrawerOpen(false)}
      user={user}
      profile={profile}
      role={profile?.role}
      signOut={signOut}
      driverSection={driverSection}
      setDriverSection={setDriverSection}
      ownerSection={ownerSection}
      setOwnerSection={setOwnerSection}
      language={language}
      setLanguage={setLanguage}
      darkMode={darkMode}
      setDarkMode={setDarkMode}
    />

    <main className="app-main" style={{
      flex: "1 0 auto",
      background: darkMode ? "#0B192C" : C.bg
    }}>
      <Routes>
        <Route path="/" element={<Home user={user} />} />
        <Route path="/drivers" element={<DriverSearch user={user} />} />
        <Route path="/jobs" element={<ListingPage kind="jobs" user={user} />} />
        <Route path="/duties" element={<ListingPage kind="duties" user={user} />} />
        <Route path="/guest-job" element={<GuestJobPost user={user} />} />
        <Route path="/login" element={<Auth mode="login" refresh={refresh} />} />
        <Route path="/register" element={<Auth mode="register" refresh={refresh} />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/dashboard" element={
          user
            ? <Dashboard
                user={user}
                profile={profile}
                refresh={refresh}
                driverSection={driverSection}
                setDriverSection={setDriverSection}
                ownerSection={ownerSection}
                setOwnerSection={setOwnerSection}
                darkMode={darkMode}
              />
            : <Auth mode="login" refresh={refresh} />
        } />
        <Route path="*" element={<Home user={user} />} />
      </Routes>
    </main>

    <Footer />
  </div>;
}

const mainStyle = { maxWidth: 1120, margin: "auto", padding: "24px 16px" };
const cardsGrid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(250px,1fr))", gap: 14 };
const cardStyle = {
  background: "#fff", border: `1px solid ${C.border}`, borderRadius: 13,
  padding: 16, display: "grid", gap: 8, alignContent: "start"
};
const formGrid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 12 };
const listRow = {
  display: "flex", justifyContent: "space-between", alignItems: "center",
  gap: 12, padding: "12px 0", borderBottom: `1px solid ${C.border}`,
  flexWrap: "wrap"
};

export default App;
