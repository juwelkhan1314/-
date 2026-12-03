import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, Route, Routes, useNavigate } from "react-router-dom";
import {
  Menu, BriefcaseBusiness, CarFront, Search, MapPin, Clock3,
  LogOut, Trash2, FileText, Phone, CalendarClock, Camera, UserX,
  Home as HomeIcon, LayoutDashboard, User, Bell, Globe, Moon, Sun,
  HelpCircle, Mail, MessageCircle, X, ShieldCheck, AlertTriangle, Ban, CheckCircle2
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "./supabase";

const ADMIN_EMAIL = "juwelkhan1314@gmail.com";
const SUPABASE_PROJECT_REF = "mqgyfjxzmurrmxkpakbb";
const SEND_PUSH_URL = `https://${SUPABASE_PROJECT_REF}.supabase.co/functions/v1/send-push`;
const VAPID_PUBLIC_KEY = "BIsOqdIJQP4gyt4wzPX8YEpTB81BF7S4mLhPlMZlhnEB-c0ERG1e7q90qhtGkxLvdWwA230nVNMvup5YEpxqNd0";
const BANNED_LOGIN_MESSAGE = "আপনার আইডি রিপোর্ট এর কারনে সাময়িক ব্যান্ড করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন, WhatsApp নম্বর: 01537280273।";

const C = {
  navy: "#082F61", navy2: "#0755A0", pale: "#E8F4FF",
  border: "#D5E6F5", muted: "#647B91", red: "#B42318",
  white: "#FFFFFF", bg: "#F3F8FE", green: "#087B4B", amber: "#B45309"
};

const SKILL_OPTIONS = ["চট্টগ্রাম সিটি", "চট্টগ্রাম–ঢাকা হাইওয়ে", "সিটি, হাইওয়ে ও হিল ট্র্যাক"];
const WORK_TYPE_OPTIONS = ["স্থায়ী", "বিকল্প", "পার্ট-টাইম", "দৈনিক", "সাপ্তাহিক", "মাসিক"];
const JOB_POSITION_OPTIONS = [{ value: "ড্রাইভার", label: "ড্রাইভার" }, { value: "হেলপার", label: "হেলপার" }];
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
const DESTINATION_OPTIONS = [{ value: "চট্টগ্রাম সিটি", label: "চট্টগ্রাম সিটি" }, { value: "সিটি বাহিরে", label: "সিটি বাহিরে" }];
const DUTY_HOUR_OPTIONS = [
  { value: "", label: "ঘণ্টা নির্বাচন করুন" },
  { value: "2", label: "২" }, { value: "4", label: "৪" }, { value: "6", label: "৬" },
  { value: "8", label: "৮" }, { value: "10", label: "১০" }, { value: "12", label: "১২" }
];
const HOURS_12 = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

function isAdminUser(user) {
  return (user?.email || "").trim().toLowerCase() === ADMIN_EMAIL;
}

function isValidBdPhone(phone) {
  const clean = String(phone || "").replace(/[\s-]/g, "");
  return /^(?:\+?880|0)1[3-9]\d{8}$/.test(clean);
}

function money(v) {
  return v === null || v === undefined || v === "" ? "আলোচনা সাপেক্ষ" : `৳${v}`;
}

function publicPhoto(path) {
  if (!path) return "";
  if (String(path).startsWith("http")) return path;
  return supabase.storage.from("driver-photos").getPublicUrl(path).data.publicUrl;
}

async function resolveStorageUrl(path, bucket = "driver-private") {
  if (!path) return "";
  if (String(path).startsWith("http")) return path;
  try {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 300);
    if (!error && data?.signedUrl) return data.signedUrl;
  } catch {
    // fallback below
  }
  return supabase.storage.from(bucket).getPublicUrl(path).data?.publicUrl || "";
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
  return (list || []).filter(d => {
    const key = d?.driver_id || d?.id;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function parseMatchedOptions(val, allowedOptions) {
  const matched = [];
  const addUnique = item => {
    const clean = String(item || "").trim();
    if (clean && !matched.includes(clean)) matched.push(clean);
  };
  if (Array.isArray(val)) {
    val.forEach(addUnique);
    return matched;
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return matched;
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        parsed.forEach(addUnique);
        return matched;
      }
    } catch {}
    if (trimmed.includes("||")) {
      trimmed.split("||").forEach(addUnique);
      return matched;
    }
    let remaining = trimmed;
    for (const opt of allowedOptions) {
      if (remaining.includes(opt)) {
        addUnique(opt);
        remaining = remaining.split(opt).join("");
      }
    }
    remaining.split(",").map(s => s.trim()).filter(s => s && s !== "ও" && s !== "এবং")
      .forEach(left => { if (!matched.some(m => m.includes(left))) addUnique(left); });
  }
  return matched;
}

function format12HourTime(raw) {
  if (!raw) return "";
  const str = String(raw).trim();
  if (!str) return "";
  const ampm = str.match(/^(\d{1,2}):(\d{2})\s*(AM|PM|am|pm)$/);
  if (ampm) {
    return `${String(Math.min(12, Math.max(1, Number(ampm[1])))).padStart(2, "0")}:${String(Math.min(59, Math.max(0, Number(ampm[2])))).padStart(2, "0")} ${ampm[3].toUpperCase()}`;
  }
  const h24 = str.match(/^(\d{1,2}):(\d{2})/);
  if (h24) {
    const hour24 = Number(h24[1]);
    const min = String(Math.min(59, Math.max(0, Number(h24[2])))).padStart(2, "0");
    if (hour24 >= 0 && hour24 <= 23) {
      const period = hour24 >= 12 ? "PM" : "AM";
      const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
      return `${String(hour12).padStart(2, "0")}:${min} ${period}`;
    }
  }
  return str;
}

function parse12HourParts(raw) {
  const m = format12HourTime(raw).match(/^(\d{2}):(\d{2})\s+(AM|PM)$/);
  return m ? { hour: m[1], minute: m[2], period: m[3] } : { hour: "08", minute: "00", period: "AM" };
}

function triggerScreenNotification(title, body) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  try {
    if (Notification.permission === "granted") new Notification(title || "নোটিফিকেশন", { body: body || "" });
  } catch {}
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

async function ensureServiceWorkerReady() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    throw new Error("এই ব্রাউজারে Service Worker সাপোর্ট করে না।");
  }
  const existingReg = await navigator.serviceWorker.getRegistration();
  if (existingReg) return await navigator.serviceWorker.ready;
  const swPath = `${import.meta.env.BASE_URL || "/"}sw.js`.replace(/\/{2,}/g, "/");
  await navigator.serviceWorker.register(swPath);
  return await navigator.serviceWorker.ready;
}

async function invokeSendPush(payload) {
  try {
    if (!isSupabaseConfigured || !payload) return;
    const { data, error } = await supabase.functions.invoke("send-push", { body: payload });
    if (error) {
      await fetch(SEND_PUSH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    }
    return data;
  } catch (err) {
    console.warn("send-push skipped:", err);
  }
}

async function subscribeUserToPush(userId, options = {}) {
  const silent = !!options.silent;
  if (!userId) {
    if (!silent) alert("আগে লগইন করুন।");
    return false;
  }
  if (!VAPID_PUBLIC_KEY || VAPID_PUBLIC_KEY.trim().length < 65) {
    if (!silent) alert("VAPID_PUBLIC_KEY সঠিক নয়।");
    return false;
  }
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    if (!silent) alert("এই ব্রাউজারে পুশ নোটিফিকেশন সাপোর্ট করে না।");
    return false;
  }
  if (Notification.permission === "denied") {
    if (!silent) alert("ব্রাউজারের Site Settings থেকে Notification Allow করুন।");
    return false;
  }
  try {
    let permission = Notification.permission;
    if (permission === "default") permission = await Notification.requestPermission();
    if (permission !== "granted") {
      if (!silent) alert("পুশ নোটিফিকেশনের জন্য Allow দিন।");
      return false;
    }

    const registration = await ensureServiceWorkerReady();
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY.trim())
      });
    }
    const subJson = subscription.toJSON();
    const { endpoint, keys } = subJson || {};
    if (!endpoint || !keys?.p256dh || !keys?.auth) {
      if (!silent) alert("সাবস্ক্রিপশন তথ্য পাওয়া যায়নি।");
      return false;
    }

    const { error } = await supabase.rpc("save_push_subscription", {
      p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth
    });
    if (error) {
      if (!silent) alert(`সংরক্ষণ করা যায়নি: ${error.message}`);
      return false;
    }
    if (!silent) alert("নোটিফিকেশন সফলভাবে চালু হয়েছে!");
    return true;
  } catch (err) {
    if (!silent) alert(`নোটিফিকেশন চালু করা যায়নি: ${err?.message || "আবার চেষ্টা করুন।"}`);
    return false;
  }
}

async function checkModerationBlockForUser(userId) {
  if (!userId) return null;
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("account_status, moderation_status, status, ban_reason")
      .eq("id", userId)
      .maybeSingle();
    if (error || !data) return null;
    const st = String(data.account_status || data.moderation_status || data.status || "").toLowerCase();
    if (["banned", "suspended", "rejected", "blocked", "permanently_banned"].includes(st)) {
      return data.ban_reason || BANNED_LOGIN_MESSAGE;
    }
  } catch {}
  return null;
}

function Btn({ children, onClick, type = "button", disabled = false, tone = "navy", style: extraStyle }) {
  const bg = tone === "red" ? C.red : tone === "light" ? "#fff" : tone === "green" ? C.green : tone === "amber" ? C.amber : C.navy;
  return <button type={type} disabled={disabled} onClick={onClick} style={{
    border: tone === "light" ? `1px solid ${C.border}` : 0,
    background: bg, color: tone === "light" ? C.navy : "#fff",
    borderRadius: 10, padding: "10px 14px", fontWeight: 700,
    cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.55 : 1,
    display: "inline-flex", gap: 7, alignItems: "center", justifyContent: "center",
    ...extraStyle
  }}>{children}</button>;
}

function Field({ label, as, ...props }) {
  const style = { padding: 11, border: `1px solid ${C.border}`, borderRadius: 9, font: "inherit", width: "100%", boxSizing: "border-box" };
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
    <select {...props} style={{ padding: 11, border: `1px solid ${C.border}`, borderRadius: 9, font: "inherit", background: "#fff", width: "100%", boxSizing: "border-box" }}>
      {options.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}
    </select>
  </label>;
}

function Panel({ title, children, right, style: extraStyle }) {
  return <section style={{ background: "#fff", border: `1px solid ${C.border}`, borderRadius: 15, padding: 16, marginBottom: 16, ...extraStyle }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 13, flexWrap: "wrap" }}>
      <h2 style={{ fontSize: 19, margin: 0, color: C.navy }}>{title}</h2>
      {right}
    </div>
    {children}
  </section>;
}

function Notice({ text, error }) {
  if (!text) return null;
  return <div style={{ padding: 11, borderRadius: 9, margin: "10px 0", background: error ? "#fff0ef" : C.pale, color: error ? C.red : C.navy }}>{text}</div>;
}

function DetailsModal({ title, isOpen = true, onClose, children }) {
  if (!isOpen || !children) return null;
  return <div style={{ position: "fixed", inset: 0, background: "#061d3880", zIndex: 70, display: "grid", placeItems: "center", padding: 16 }}>
    <div style={{ background: "#fff", border: `1px solid ${C.border}`, borderRadius: 15, padding: 20, width: "min(100%, 540px)", maxHeight: "85vh", overflowY: "auto", boxShadow: "0 12px 30px #061d3835" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 14, borderBottom: `1px solid ${C.border}`, paddingBottom: 10 }}>
        <h3 style={{ margin: 0, color: C.navy, fontSize: 18 }}>{title}</h3>
        <Btn tone="light" onClick={onClose} style={{ padding: "6px 12px", fontSize: 13 }}>বন্ধ করুন</Btn>
      </div>
      <div style={{ display: "grid", gap: 8, color: C.navy, fontSize: 14, lineHeight: 1.6 }}>{children}</div>
    </div>
  </div>;
}

function ReportModal({ target, reporterId, onClose, onSubmitted }) {
  const [reason, setReason] = useState("ভুয়া তথ্য / প্রতারণা");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  if (!target) return null;

  const submitReport = async e => {
    e.preventDefault();
    if (!reporterId) {
      setErr("অভিযোগ পাঠাতে আগে লগইন করুন।");
      return;
    }
    setSubmitting(true);
    setErr("");
    try {
      const payload = {
        reporter_id: reporterId,
        reported_user_id: target.userId,
        reported_role: target.role || "user",
        reported_name: target.name || "",
        reason,
        details: details.trim() || null,
        status: "pending"
      };
      const { error } = await supabase.from("reports").insert(payload);
      if (error) throw error;
      invokeSendPush({
        event: "new_report",
        title: "নতুন অভিযোগ জমা পড়েছে",
        message: `${target.name || "একটি আইডি"} বিরুদ্ধে অভিযোগ: ${reason}`,
        record: payload
      });
      if (onSubmitted) onSubmitted();
      onClose();
    } catch (e) {
      setErr(e.message || "অভিযোগ পাঠানো যায়নি।");
    } finally {
      setSubmitting(false);
    }
  };

  return <DetailsModal title={`অভিযোগ করুন — ${target.name || "আইডি"}`} isOpen={!!target} onClose={onClose}>
    <form onSubmit={submitReport} style={{ display: "grid", gap: 12 }}>
      <SelectField
        label="অভিযোগের কারণ"
        value={reason}
        onChange={e => setReason(e.target.value)}
        options={[
          { value: "ভুয়া তথ্য / প্রতারণা", label: "ভুয়া তথ্য / প্রতারণা" },
          { value: "বেতন বা ডিউটি নিয়ে হয়রানি", label: "বেতন বা ডিউটি নিয়ে হয়রানি" },
          { value: "অসদাচরণ বা নিয়ম ভঙ্গ", label: "অসদাচরণ বা নিয়ম ভঙ্গ" },
          { value: "অন্যান্য", label: "অন্যান্য" }
        ]}
      />
      <Field
        label="বিস্তারিত বিবরণ"
        as="textarea"
        value={details}
        onChange={e => setDetails(e.target.value)}
        placeholder="সংক্ষেপে ঘটনাটি লিখুন..."
        required
      />
      {err && <Notice text={err} error />}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <Btn tone="light" onClick={onClose}>বাতিল</Btn>
        <Btn type="submit" tone="red" disabled={submitting}>{submitting ? "পাঠানো হচ্ছে..." : "অভিযোগ পাঠান"}</Btn>
      </div>
    </form>
  </DetailsModal>;
}

function Clock12Picker({ label, value, onChange }) {
  const parts = parse12HourParts(value);
  const hasValue = !!String(value || "").trim();
  const updateParts = (h, m, p) => onChange(`${h}:${m} ${p}`);

  return <div style={{ display: "grid", gap: 5 }}>
    {label && <span style={{ fontSize: 14, fontWeight: 600, color: C.navy }}>{label}</span>}
    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", padding: "7px 9px", border: `1px solid ${C.border}`, borderRadius: 9, background: "#fff" }}>
      <select value={hasValue ? parts.hour : ""} onChange={e => updateParts(e.target.value || "08", parts.minute, parts.period)} style={{ padding: "6px 8px", border: `1px solid ${C.border}`, borderRadius: 7, font: "inherit", background: "#fff", fontWeight: 700, color: C.navy }}>
        <option value="">ঘণ্টা</option>
        {HOURS_12.map(h => <option key={h} value={h}>{h}</option>)}
      </select>
      <span style={{ fontWeight: 800, color: C.navy }}>:</span>
      <select value={hasValue ? parts.minute : ""} onChange={e => updateParts(parts.hour, e.target.value, parts.period)} style={{ padding: "6px 8px", border: `1px solid ${C.border}`, borderRadius: 7, font: "inherit", background: "#fff", fontWeight: 700, color: C.navy }}>
        <option value="">মিনিট</option>
        {MINUTES_60.map(m => <option key={m} value={m}>{m}</option>)}
      </select>
      <select value={parts.period} onChange={e => updateParts(parts.hour, parts.minute, e.target.value)} style={{ padding: "6px 8px", border: `1px solid ${C.border}`, borderRadius: 7, font: "inherit", background: C.pale, fontWeight: 800, color: C.navy }}>
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
      {hasValue && <button type="button" onClick={() => onChange("")} style={{ border: 0, background: "transparent", color: C.muted, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>মুছুন</button>}
    </div>
  </div>;
}

function PostDetailsBody({ item, kind }) {
  if (!item) return null;
  const isJob = kind === "jobs";
  const mTime = format12HourTime(item.morning_duty_time);
  const nTime = format12HourTime(item.night_duty_time);
  const sTime = format12HourTime(item.start_time);
  const eTime = format12HourTime(item.end_time);

  return <>
    <p style={{ margin: 0 }}><b>ধরন:</b> {isJob ? "স্থায়ী চাকরি" : "বদলি ডিউটি"}</p>
    {item.title && <p style={{ margin: 0 }}><b>পদের নাম:</b> {item.title}</p>}
    {item.vehicle_type && <p style={{ margin: 0 }}><b>গাড়ির ধরন:</b> {item.vehicle_type}</p>}
    <p style={{ margin: 0 }}><b>এলাকা / কর্মস্থল:</b> {item.location || item.start_location || "ঠিকানা উল্লেখ নেই"}</p>
    {item.destination && <p style={{ margin: 0 }}><b>গন্তব্য:</b> {item.destination}</p>}
    {(mTime || nTime) && <p style={{ margin: 0 }}><b>ডিউটি:</b> {mTime ? `সকাল - ${mTime}` : ""} {mTime && nTime ? "| " : ""} {nTime ? `রাত - ${nTime}` : ""}</p>}
    {item.meal_option && <p style={{ margin: 0 }}><b>খাবার:</b> {item.meal_option}</p>}
    {item.duty_date && <p style={{ margin: 0 }}><b>ডিউটির তারিখ:</b> {item.duty_date}</p>}
    {(sTime || eTime) && <p style={{ margin: 0 }}><b>সময়:</b> {sTime || ""} {sTime && eTime ? "-" : ""} {eTime || ""}</p>}
    {item.duration_hours && <p style={{ margin: 0 }}><b>ঘণ্টা:</b> {item.duration_hours} ঘণ্টা</p>}
    <p style={{ margin: 0 }}><b>{isJob ? "মাসিক বেতন" : "পারিশ্রমিক"}:</b> {money(item.salary ?? item.pay)}</p>
    {(item.description || item.details) && <div style={{ background: C.bg, padding: 10, borderRadius: 9 }}><b>বিস্তারিত:</b><p style={{ margin: "4px 0 0" }}>{item.description || item.details}</p></div>}
  </>;
}

function PushPromptBanner({ userId, darkMode }) {
  const [visible, setVisible] = useState(false);
  const [enabling, setEnabling] = useState(false);

  useEffect(() => {
    let active = true;
    if (!userId || typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
    (async () => {
      if (Notification.permission === "denied") {
        if (active) setVisible(true);
        return;
      }
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        if (active && (!sub || Notification.permission !== "granted")) setVisible(true);
      } catch {
        if (active) setVisible(true);
      }
    })();
    return () => { active = false; };
  }, [userId]);

  if (!visible || !userId) return null;

  return <div style={{ background: darkMode ? "#112240" : "#E8F4FF", border: `1px solid ${darkMode ? "#233554" : "#9EC9F2"}`, borderRadius: 13, padding: "12px 14px", marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
    <div style={{ flex: 1, minWidth: 220 }}>
      <div style={{ fontWeight: 800, color: darkMode ? "#E6F1FF" : C.navy, fontSize: 15 }}>🔔 পুশ নোটিফিকেশন চালু করুন</div>
      <div style={{ color: darkMode ? "#B8C7D9" : C.muted, fontSize: 13, marginTop: 3 }}>নতুন চাকরি, বদলি ডিউটি, অফার বা আবেদনের খবর ফোনে পেতে নোটিফিকেশন চালু রাখুন।</div>
    </div>
    <div style={{ display: "flex", gap: 8 }}>
      <Btn tone="green" disabled={enabling} onClick={async () => { setEnabling(true); const ok = await subscribeUserToPush(userId, { silent: false }); setEnabling(false); if (ok) setVisible(false); }}>
        <Bell size={15} /> {enabling ? "চালু হচ্ছে..." : "নোটিফিকেশন চালু করুন"}
      </Btn>
      <button type="button" onClick={() => setVisible(false)} style={{ border: 0, background: "transparent", color: darkMode ? "#B8C7D9" : C.muted, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>পরে করব</button>
    </div>
  </div>;
}

function AdminPanelView({ onRefreshAll }) {
  const [adminTab, setAdminTab] = useState("posts");
  const [guestPosts, setGuestPosts] = useState([]);
  const [driversList, setDriversList] = useState([]);
  const [ownersList, setOwnersList] = useState([]);
  const [reportsList, setReportsList] = useState([]);
  const [selectedUserCard, setSelectedUserCard] = useState(null);
  const [docLinks, setDocLinks] = useState({ cv: "", license: "", photo: "" });
  const [actionMsg, setActionMsg] = useState("");
  const [actionErr, setActionErr] = useState(false);
  const [loadingAdmin, setLoadingAdmin] = useState(true);

  const loadAdminData = async () => {
    setLoadingAdmin(true);
    try {
      const [gpRes, profRes, ddRes, repRes] = await Promise.all([
        supabase.from("guest_job_posts").select("*").order("created_at", { ascending: false }),
        supabase.from("profiles").select("*").order("created_at", { ascending: false }),
        supabase.from("driver_details").select("*"),
        supabase.from("reports").select("*").order("created_at", { ascending: false })
      ]);

      const profiles = profRes.data || [];
      const detailsMap = new Map((ddRes.data || []).map(d => [d.driver_id, d]));

      const drivers = profiles
        .filter(p => p.role === "driver" || detailsMap.has(p.id))
        .map(p => ({ ...p, details: detailsMap.get(p.id) || {} }));

      const owners = profiles.filter(p => p.role === "owner");

      setGuestPosts(gpRes.data || []);
      setDriversList(drivers);
      setOwnersList(owners);
      setReportsList(repRes.error ? [] : (repRes.data || []));
    } catch (e) {
      setActionMsg(e.message || "অ্যাডমিন ডেটা লোড করা যায়নি।");
      setActionErr(true);
    } finally {
      setLoadingAdmin(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const openUserInspector = async person => {
    setSelectedUserCard(person);
    const cvPath = person.details?.cv_path;
    const licPath = person.details?.license_path;
    const photoPath = person.photo_path;

    const [cvUrl, licUrl] = await Promise.all([
      cvPath ? resolveStorageUrl(cvPath, "driver-private") : Promise.resolve(""),
      licPath ? resolveStorageUrl(licPath, "driver-private") : Promise.resolve("")
    ]);

    setDocLinks({
      cv: cvUrl,
      license: licUrl,
      photo: photoPath ? publicPhoto(photoPath) : ""
    });
  };

  const applyModerationStage = async (targetUserId, stage) => {
    setActionMsg("");
    setActionErr(false);
    try {
      let patch = {};
      let label = "";

      if (stage === "warning") {
        const warnText = window.prompt("সতর্কবার্তা লিখুন:", "আপনার আইডির বিরুদ্ধে অভিযোগ পাওয়া গেছে। নিয়ম মেনে চলুন, নতুবা আইডি ব্যান্ড করা হবে।");
        if (!warnText) return;
        patch = { warning_message: warnText };
        label = "সতর্কবার্তা পাঠানো হয়েছে।";
      } else if (stage === "temp_ban") {
        patch = {
          account_status: "banned",
          moderation_status: "banned",
          ban_reason: BANNED_LOGIN_MESSAGE
        };
        label = "আইডি সাময়িক ব্যান্ড করা হয়েছে।";
      } else if (stage === "permanent_reject") {
        if (!window.confirm("আপনি কি এই আইডির রেজিস্ট্রেশন স্থায়ীভাবে বাতিল (Reject) করতে চান?")) return;
        patch = {
          account_status: "rejected",
          moderation_status: "rejected",
          verification_status: "rejected",
          ban_reason: BANNED_LOGIN_MESSAGE
        };
        label = "আইডির রেজিস্ট্রেশন স্থায়ীভাবে বাতিল করা হয়েছে।";
      } else if (stage === "unban") {
        patch = {
          account_status: "active",
          moderation_status: "active",
          ban_reason: null,
          warning_message: null
        };
        label = "আইডি আবার সচল (Unban) করা হয়েছে।";
      }

      const { error } = await supabase.from("profiles").update(patch).eq("id", targetUserId);
      if (error) {
        const { error: fbErr } = await supabase.from("profiles").update({
          verification_status: stage === "unban" ? "verified" : stage
        }).eq("id", targetUserId);
        if (fbErr) throw fbErr;
      }

      if (stage === "warning") {
        await supabase.from("notifications").insert({
          user_id: targetUserId,
          title: "অ্যাডমিন সতর্কবার্তা",
          message: patch.warning_message
        }).catch(() => {});
      }

      setActionMsg(label);
      setActionErr(false);
      await loadAdminData();
      if (onRefreshAll) await onRefreshAll();
    } catch (e) {
      setActionMsg(e.message || "অ্যাকশন সম্পন্ন করা যায়নি।");
      setActionErr(true);
    }
  };

  const handleGuestPost = async (id, approve) => {
    setActionMsg("");
    setActionErr(false);
    const rpcName = approve ? "approve_guest_job_post" : "reject_guest_job_post";
    const { error } = await supabase.rpc(rpcName, { p_post_id: id });
    if (error) {
      setActionMsg(error.message);
      setActionErr(true);
    } else {
      setActionMsg(approve ? "পোস্ট অনুমোদিত হয়ে মূল তালিকায় প্রকাশ হয়েছে।" : "পোস্ট বাতিল করা হয়েছে।");
      setActionErr(false);
      await loadAdminData();
      if (onRefreshAll) await onRefreshAll();
    }
  };

  const updateReportStatus = async (reportId, status) => {
    const { error } = await supabase.from("reports").update({ status }).eq("id", reportId);
    if (error) {
      setActionMsg(error.message);
      setActionErr(true);
    } else {
      setActionMsg("রিপোর্টের অবস্থা আপডেট হয়েছে।");
      setActionErr(false);
      await loadAdminData();
    }
  };

  const renderModerationButtons = person => (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      <Btn tone="amber" onClick={() => applyModerationStage(person.id, "warning")} style={{ padding: "7px 10px", fontSize: 12 }}>
        <AlertTriangle size={13} /> সতর্ক
      </Btn>
      <Btn tone="red" onClick={() => applyModerationStage(person.id, "temp_ban")} style={{ padding: "7px 10px", fontSize: 12 }}>
        <Ban size={13} /> ব্যান্ড
      </Btn>
      <Btn tone="red" onClick={() => applyModerationStage(person.id, "permanent_reject")} style={{ padding: "7px 10px", fontSize: 12 }}>
        রিজেক্ট
      </Btn>
      <Btn tone="green" onClick={() => applyModerationStage(person.id, "unban")} style={{ padding: "7px 10px", fontSize: 12 }}>
        <CheckCircle2 size={13} /> খুলে দিন
      </Btn>
    </div>
  );

  return <div>
    <h1>অ্যাডমিন প্যানেল</h1>
    <Notice text={actionMsg} error={actionErr} />

    <Panel title="অ্যাডমিন নিয়ন্ত্রণ মেনু">
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {[
          ["posts", `পোস্ট অনুমোদন (${guestPosts.filter(x => x.status === "pending").length})`],
          ["drivers", `ড্রাইভার (${driversList.length})`],
          ["owners", `ওনার (${ownersList.length})`],
          ["reports", `রিপোর্ট (${reportsList.length})`]
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setAdminTab(key)}
            style={{
              padding: "9px 14px", borderRadius: 9, border: `1px solid ${C.border}`,
              background: adminTab === key ? C.navy : "#fff",
              color: adminTab === key ? "#fff" : C.navy,
              fontWeight: 700, cursor: "pointer"
            }}
          >{label}</button>
        ))}
      </div>
    </Panel>

    {loadingAdmin ? <Panel title="লোড হচ্ছে...">তথ্য আনা হচ্ছে...</Panel> : <>
      {adminTab === "posts" && (
        <Panel title="পেন্ডিং ও সব গেস্ট পোস্ট">
          {guestPosts.length ? guestPosts.map(gp => (
            <div key={gp.id} style={listRow}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <b>{gp.post_type === "job" ? "স্থায়ী চাকরি" : "বদলি ডিউটি"} — {gp.title || gp.vehicle_type}</b>
                <p style={{ margin: "4px 0" }}>মালিক: <b>{gp.owner_name}</b> · মোবাইল: <b>{gp.owner_phone}</b></p>
                <p style={{ margin: "4px 0" }}>এলাকা: {gp.location} · বেতন/পারিশ্রমিক: {money(gp.salary ?? gp.pay)} · অবস্থা: <b>{gp.status}</b></p>
                {gp.description && <p style={{ margin: "4px 0", color: C.muted }}>{gp.description}</p>}
              </div>
              {gp.status === "pending" && (
                <div style={{ display: "flex", gap: 8 }}>
                  <Btn tone="green" onClick={() => handleGuestPost(gp.id, true)}>Approve</Btn>
                  <Btn tone="red" onClick={() => handleGuestPost(gp.id, false)}>Reject</Btn>
                </div>
              )}
            </div>
          )) : "কোনো পোস্ট নেই।"}
        </Panel>
      )}

      {adminTab === "drivers" && (
        <Panel title="রেজিস্ট্রেশন করা ড্রাইভার তালিকা">
          {driversList.length ? <div style={cardsGrid}>
            {driversList.map(d => (
              <article key={d.id} style={cardStyle}>
                {d.photo_path && <img src={publicPhoto(d.photo_path)} alt="ড্রাইভার" style={{ width: 68, height: 68, objectFit: "cover", borderRadius: "50%" }} />}
                <h3 style={{ margin: 0 }}>{d.full_name || "নাম নেই"}</h3>
                <p style={{ margin: 0 }}><b>মোবাইল:</b> {d.phone || "নেই"}</p>
                <p style={{ margin: 0 }}><b>ঠিকানা:</b> {d.address || "নেই"}</p>
                <p style={{ margin: 0 }}><b>অবস্থা:</b> {d.account_status || d.moderation_status || d.verification_status || "active"}</p>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <Btn tone="light" onClick={() => openUserInspector(d)} style={{ padding: "7px 11px", fontSize: 13 }}>ডকুমেন্ট ও বিস্তারিত</Btn>
                </div>
                {renderModerationButtons(d)}
              </article>
            ))}
          </div> : "কোনো ড্রাইভার পাওয়া যায়নি।"}
        </Panel>
      )}

      {adminTab === "owners" && (
        <Panel title="রেজিস্ট্রেশন করা ওনার তালিকা">
          {ownersList.length ? <div style={cardsGrid}>
            {ownersList.map(o => (
              <article key={o.id} style={cardStyle}>
                {o.photo_path && <img src={publicPhoto(o.photo_path)} alt="ওনার" style={{ width: 68, height: 68, objectFit: "cover", borderRadius: "50%" }} />}
                <h3 style={{ margin: 0 }}>{o.full_name || "নাম নেই"}</h3>
                <p style={{ margin: 0 }}><b>মোবাইল:</b> {o.phone || "নেই"}</p>
                <p style={{ margin: 0 }}><b>ঠিকানা:</b> {o.address || "নেই"}</p>
                <p style={{ margin: 0 }}><b>অবস্থা:</b> {o.account_status || o.moderation_status || o.verification_status || "active"}</p>
                <Btn tone="light" onClick={() => openUserInspector(o)} style={{ padding: "7px 11px", fontSize: 13 }}>বিস্তারিত দেখুন</Btn>
                {renderModerationButtons(o)}
              </article>
            ))}
          </div> : "কোনো ওনার পাওয়া যায়নি।"}
        </Panel>
      )}

      {adminTab === "reports" && (
        <Panel title="প্রাপ্ত অভিযোগসমূহ">
          {reportsList.length ? reportsList.map(r => (
            <div key={r.id} style={listRow}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <b>অভিযুক্ত: {r.reported_name || r.reported_user_id} ({r.reported_role || "user"})</b>
                <p style={{ margin: "4px 0" }}><b>কারণ:</b> {r.reason} · <b>অবস্থা:</b> {r.status}</p>
                {r.details && <p style={{ margin: "4px 0", color: C.muted }}>{r.details}</p>}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <Btn tone="amber" onClick={() => applyModerationStage(r.reported_user_id, "warning")} style={{ padding: "7px 10px", fontSize: 12 }}>সতর্ক</Btn>
                <Btn tone="red" onClick={() => applyModerationStage(r.reported_user_id, "temp_ban")} style={{ padding: "7px 10px", fontSize: 12 }}>ব্যান্ড</Btn>
                <Btn tone="red" onClick={() => applyModerationStage(r.reported_user_id, "permanent_reject")} style={{ padding: "7px 10px", fontSize: 12 }}>রিজেক্ট</Btn>
                <Btn tone="green" onClick={() => applyModerationStage(r.reported_user_id, "unban")} style={{ padding: "7px 10px", fontSize: 12 }}>খুলে দিন</Btn>
                <Btn tone="light" onClick={() => updateReportStatus(r.id, "reviewed")} style={{ padding: "7px 10px", fontSize: 12 }}>রিভিউড</Btn>
              </div>
            </div>
          )) : "কোনো অভিযোগ নেই।"}
        </Panel>
      )}
    </>}

    <DetailsModal
      isOpen={!!selectedUserCard}
      title={selectedUserCard?.full_name || "বিস্তারিত তথ্য"}
      onClose={() => { setSelectedUserCard(null); setDocLinks({ cv: "", license: "", photo: "" }); }}
    >
      {selectedUserCard && <>
        {docLinks.photo && <img src={docLinks.photo} alt="ছবি" style={{ width: 84, height: 84, objectFit: "cover", borderRadius: "50%" }} />}
        <p style={{ margin: 0 }}><b>নাম:</b> {selectedUserCard.full_name || "নেই"}</p>
        <p style={{ margin: 0 }}><b>রোল:</b> {selectedUserCard.role || "নেই"}</p>
        <p style={{ margin: 0 }}><b>মোবাইল:</b> {selectedUserCard.phone || "নেই"}</p>
        <p style={{ margin: 0 }}><b>ঠিকানা:</b> {selectedUserCard.address || "নেই"}</p>
        {selectedUserCard.details && <>
          <p style={{ margin: 0 }}><b>বয়স:</b> {selectedUserCard.details.age || "নেই"}</p>
          <p style={{ margin: 0 }}><b>অভিজ্ঞতা:</b> {selectedUserCard.details.experience_years || 0} বছর</p>
          <p style={{ margin: 0 }}><b>লাইসেন্স নম্বর:</b> {selectedUserCard.details.license_number || "নেই"}</p>
          <p style={{ margin: 0 }}><b>লাইসেন্স ধরন:</b> {selectedUserCard.details.license_type || "নেই"}</p>
          <p style={{ margin: 0 }}><b>দক্ষতা:</b> {selectedUserCard.details.skills || "নেই"}</p>
          <p style={{ margin: 0 }}><b>বাবা-মা:</b> {selectedUserCard.details.father_name || "-"} / {selectedUserCard.details.mother_name || "-"}</p>
          {docLinks.cv && <p style={{ margin: 0 }}><a href={docLinks.cv} target="_blank" rel="noreferrer">📄 CV ডকুমেন্ট দেখুন</a></p>}
          {docLinks.license && <p style={{ margin: 0 }}><a href={docLinks.license} target="_blank" rel="noreferrer">🪪 লাইসেন্স ডকুমেন্ট দেখুন</a></p>}
          {!docLinks.cv && !docLinks.license && <p style={{ margin: 0, color: C.muted }}>অতিরিক্ত ডকুমেন্ট আপলোড করা নেই।</p>}
        </>}
      </>}
    </DetailsModal>
  </div>;
}

function SideDrawer({ open, onClose, user, role, signOut, driverSection, setDriverSection, ownerSection, setOwnerSection, language, setLanguage, darkMode, setDarkMode }) {
  const navigate = useNavigate();
  const [showHelpInfo, setShowHelpInfo] = useState(false);

  useEffect(() => {
    if (!open) setShowHelpInfo(false);
  }, [open]);

  if (!open) return null;

  const isAdmin = isAdminUser(user);
  const currentRole = role || user?.user_metadata?.role || "driver";
  const isOwner = !!user && currentRole === "owner";

  const goSection = sec => {
    if (!user) {
      navigate("/login");
      onClose();
      return;
    }
    if (sec === "admin" && isAdmin) {
      setOwnerSection("admin");
      setDriverSection("admin");
    } else if (isOwner) {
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
  const menuItemBtn = { display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "10px 12px", borderRadius: 10, border: `1px solid ${borderCol}`, background: subCardBg, color: drawerText, fontWeight: 700, fontSize: 14, cursor: "pointer", textAlign: "left", textDecoration: "none", boxSizing: "border-box" };

  return <div style={{ position: "fixed", inset: 0, background: "#04112288", zIndex: 100, display: "flex" }} onClick={onClose}>
    <aside onClick={e => e.stopPropagation()} style={{ width: "min(84vw, 320px)", height: "100%", background: drawerBg, color: drawerText, padding: 16, overflowY: "auto", display: "flex", flexDirection: "column", gap: 14, boxSizing: "border-box" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: `1px solid ${borderCol}`, paddingBottom: 10 }}>
        <b style={{ fontSize: 17 }}>Chattogram Driver Bazar BD</b>
        <button type="button" onClick={onClose} style={{ border: `1px solid ${borderCol}`, background: subCardBg, color: drawerText, borderRadius: 8, padding: 6, cursor: "pointer" }}><X size={18} /></button>
      </div>

      <div style={{ display: "grid", gap: 8 }}>
        <Link to="/" onClick={onClose} style={menuItemBtn}><HomeIcon size={17} /> {language === "en" ? "Home" : "হোম"}</Link>
        <button type="button" onClick={() => goSection("dashboard")} style={menuItemBtn}><LayoutDashboard size={17} /> {language === "en" ? "Dashboard" : "ড্যাশবোর্ড"}</button>
        <button type="button" onClick={() => goSection("profile")} style={menuItemBtn}><User size={17} /> {language === "en" ? "My Profile" : "আমার প্রোফাইল"}</button>
        <button type="button" onClick={() => goSection("notifications")} style={menuItemBtn}><Bell size={17} /> {language === "en" ? "Notifications" : "নোটিফিকেশন"}</button>
        {user && <button type="button" onClick={async () => { await subscribeUserToPush(user.id, { silent: false }); onClose(); }} style={{ ...menuItemBtn, background: C.green, color: "#fff", border: 0 }}><Bell size={17} /> নোটিফিকেশন চালু করুন</button>}
        {isAdmin && <button type="button" onClick={() => goSection("admin")} style={menuItemBtn}><ShieldCheck size={17} /> {language === "en" ? "Admin Panel" : "অ্যাডমিন প্যানেল"}</button>}
      </div>

      <div style={{ background: subCardBg, border: `1px solid ${borderCol}`, borderRadius: 12, padding: 12, display: "grid", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700 }}><Globe size={15} /> {language === "en" ? "Language" : "ভাষা"}</span>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" onClick={() => setLanguage("bn")} style={{ padding: "5px 9px", borderRadius: 7, border: `1px solid ${borderCol}`, background: language === "bn" ? C.navy2 : drawerBg, color: language === "bn" ? "#fff" : drawerText, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>বাংলা</button>
            <button type="button" onClick={() => setLanguage("en")} style={{ padding: "5px 9px", borderRadius: 7, border: `1px solid ${borderCol}`, background: language === "en" ? C.navy2 : drawerBg, color: language === "en" ? "#fff" : drawerText, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>ইংরেজি</button>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700 }}>{darkMode ? <Moon size={15} /> : <Sun size={15} />} {language === "en" ? "Theme" : "থিম মোড"}</span>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" onClick={() => setDarkMode(false)} style={{ padding: "5px 9px", borderRadius: 7, border: `1px solid ${borderCol}`, background: !darkMode ? C.navy2 : drawerBg, color: !darkMode ? "#fff" : drawerText, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>লাইট</button>
            <button type="button" onClick={() => setDarkMode(true)} style={{ padding: "5px 9px", borderRadius: 7, border: `1px solid ${borderCol}`, background: darkMode ? C.navy2 : drawerBg, color: darkMode ? "#fff" : drawerText, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>ডার্ক</button>
          </div>
        </div>
      </div>

      <div style={{ background: subCardBg, border: `1px solid ${borderCol}`, borderRadius: 12, padding: 12, display: "grid", gap: 8 }}>
        <button type="button" onClick={() => setShowHelpInfo(v => !v)} style={{ ...menuItemBtn, background: drawerBg, padding: "8px 10px" }}><HelpCircle size={16} /> হেল্প ও আমাদের সম্পর্কে</button>
        {showHelpInfo && <div style={{ background: drawerBg, border: `1px solid ${borderCol}`, borderRadius: 9, padding: 10, fontSize: 12 }}>চট্টগ্রাম জেলার চালক ও গাড়ির মালিকদের জন্য নির্ভরযোগ্য প্ল্যাটফর্ম।</div>}
        <a href="mailto:juwelkhan1314@gmail.com" style={{ ...menuItemBtn, background: drawerBg, padding: "8px 10px", fontSize: 12 }}><Mail size={16} /> juwelkhan1314@gmail.com</a>
        <a href="https://wa.me/8801624865301" target="_blank" rel="noreferrer" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "10px 12px", borderRadius: 10, background: "#16A34A", color: "#fff", fontWeight: 800, fontSize: 13, textDecoration: "none" }}><MessageCircle size={17} /> WhatsApp: 01624865301</a>
      </div>

      {user && <button type="button" onClick={() => { onClose(); signOut(); }} style={{ ...menuItemBtn, background: C.red, color: "#fff", border: 0, justifyContent: "center", marginTop: "auto" }}><LogOut size={16} /> লগআউট</button>}
    </aside>
  </div>;
}

function Header({ user, role, driverSection, setDriverSection, ownerSection, setOwnerSection, onOpenDrawer, language, darkMode }) {
  const currentRole = role || user?.user_metadata?.role || "driver";
  const isDriver = !!user && currentRole !== "owner";
  const isOwner = !!user && currentRole === "owner";
  const headerBg = darkMode ? "#0B192C" : "#FFFFFF";
  const headerText = darkMode ? "#E6F1FF" : C.navy;

  return <header style={{ background: headerBg, color: headerText, position: "relative", zIndex: 10, boxShadow: "0 2px 10px #082f5510" }}>
    <div style={{ background: "#07366B", color: "#fff", fontSize: 13 }}>
      <div style={{ maxWidth: 1200, margin: "auto", padding: "8px 22px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
          <span><MapPin size={14} style={{ verticalAlign: "middle", marginRight: 5 }} />চট্টগ্রাম,শহর</span>
          <span><Phone size={14} style={{ verticalAlign: "middle", marginRight: 5 }} />+88 01401314095</span>
        </div>
        <span><Clock3 size={14} style={{ verticalAlign: "middle", marginRight: 5 }} />ওয়েবসাইট সমস্যা হলে যোগাযোগ সকাল ৮টা - রাত ১০টা</span>
      </div>
    </div>

    <div style={{ maxWidth: 1200, margin: "auto", padding: "12px 22px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 15, flexWrap: "wrap" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button type="button" onClick={onOpenDrawer} aria-label="মেনু খুলুন" style={{ border: `1px solid ${darkMode ? "#233554" : C.border}`, background: darkMode ? "#112240" : "#EAF4FF", color: darkMode ? "#E6F1FF" : "#07366B", padding: 10, borderRadius: 9, cursor: "pointer", display: "inline-flex" }}><Menu size={20} /></button>
        <Link to="/" style={{ display: "flex", alignItems: "center", gap: 12, textDecoration: "none", color: darkMode ? "#E6F1FF" : "#07366B" }}>
          <span style={{ width: 84, height: 56, display: "grid", placeItems: "center", position: "relative", color: "#0755A0" }}>
            <CarFront size={54} strokeWidth={1.8} />
            <b style={{ position: "absolute", bottom: 0, fontSize: 10, letterSpacing: 2, background: headerBg, padding: "0 4px" }}>CDB</b>
          </span>
          <span style={{ fontSize: 19, fontWeight: 900, lineHeight: 1.08 }}>
            Chattogram Driver Bazar BD
            <small style={{ display: "block", fontSize: 11, marginTop: 4 }}>চালক ও গাড়ির মালিকের এক প্লাটফর্মে</small>
          </span>
        </Link>
      </div>

      {isDriver ? (
        <nav style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "nowrap", overflowX: "auto" }}>
          <NavLink to="/" style={({ isActive }) => ({ ...navStyle({ isActive }), flexShrink: 0 })}>{language === "en" ? "Home" : "হোম"}</NavLink>
          <Link to="/dashboard" onClick={() => setDriverSection("dashboard")} style={{ textDecoration: "none", flexShrink: 0, color: driverSection === "dashboard" ? "#fff" : headerText, background: driverSection === "dashboard" ? "#0865B8" : "transparent", padding: "8px 12px", borderRadius: 9, fontWeight: 800 }}>{language === "en" ? "Dashboard" : "ড্যাশবোর্ড"}</Link>
          <Link to="/dashboard" onClick={() => setDriverSection("profile")} style={{ textDecoration: "none", flexShrink: 0, color: driverSection === "profile" ? "#fff" : headerText, background: driverSection === "profile" ? "#0865B8" : "transparent", padding: "8px 12px", borderRadius: 9, fontWeight: 800 }}>{language === "en" ? "My Profile" : "আমার প্রোফাইল"}</Link>
          <Link to="/dashboard" onClick={() => setDriverSection("myid")} style={{ textDecoration: "none", flexShrink: 0, color: driverSection === "myid" ? "#fff" : headerText, background: driverSection === "myid" ? "#0865B8" : "transparent", padding: "8px 12px", borderRadius: 9, fontWeight: 800 }}>{language === "en" ? "My ID" : "আমার আইডি"}</Link>
        </nav>
      ) : isOwner ? (
        <nav style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "nowrap", overflowX: "auto" }}>
          <NavLink to="/" style={({ isActive }) => ({ ...navStyle({ isActive }), flexShrink: 0 })}>{language === "en" ? "Home" : "হোম"}</NavLink>
          <Link to="/dashboard" onClick={() => setOwnerSection("dashboard")} style={{ textDecoration: "none", flexShrink: 0, color: ownerSection === "dashboard" ? "#fff" : headerText, background: ownerSection === "dashboard" ? "#0865B8" : "transparent", padding: "8px 12px", borderRadius: 9, fontWeight: 800 }}>{language === "en" ? "Dashboard" : "ড্যাশবোর্ড"}</Link>
          <Link to="/dashboard" onClick={() => setOwnerSection("profile")} style={{ textDecoration: "none", flexShrink: 0, color: ownerSection === "profile" ? "#fff" : headerText, background: ownerSection === "profile" ? "#0865B8" : "transparent", padding: "8px 12px", borderRadius: 9, fontWeight: 800 }}>{language === "en" ? "My Profile" : "আমার প্রোফাইল"}</Link>
          <Link to="/dashboard" onClick={() => setOwnerSection("notifications")} style={{ textDecoration: "none", flexShrink: 0, color: ownerSection === "notifications" ? "#fff" : headerText, background: ownerSection === "notifications" ? "#0865B8" : "transparent", padding: "8px 12px", borderRadius: 9, fontWeight: 800 }}>{language === "en" ? "Notifications" : "নোটিফিকেশন"}</Link>
        </nav>
      ) : (
        <nav style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
          <NavLink to="/" style={navStyle}>⌂ {language === "en" ? "Home" : "হোম"}</NavLink>
          <NavLink to="/drivers" style={navStyle}>{language === "en" ? "Find Drivers" : "ড্রাইভার খুঁজুন"}</NavLink>
          <NavLink to="/jobs" style={navStyle}>{language === "en" ? "Driver Jobs" : "ড্রাইভার চাকরি"}</NavLink>
          <NavLink to="/duties" style={navStyle}>{language === "en" ? "Substitute Duty" : "বদলি ডিউটি"}</NavLink>
          {!user && <>
            <Link to="/login" style={{ ...smallReg, background: "#E6F3FF", padding: "10px 18px", fontSize: 14 }}>♟ {language === "en" ? "Login" : "লগইন"}</Link>
            <Link to="/register?role=driver" style={{ ...smallReg, padding: "10px 14px" }}>{language === "en" ? "Register" : "রেজিস্ট্রেশন"}</Link>
          </>}
        </nav>
      )}
    </div>
  </header>;
}

const navStyle = ({ isActive }) => ({ textDecoration: "none", color: isActive ? C.navy2 : C.muted, fontWeight: 800 });
const smallReg = { textDecoration: "none", fontSize: 12, fontWeight: 800, color: C.navy, background: C.pale, border: `1px solid ${C.border}`, padding: "7px 9px", borderRadius: 8 };

function Home({ user }) {
  const actions = [
    { to: "/drivers", icon: <Search size={39} />, title: "অভিজ্ঞ ড্রাইভার খুঁজুন", desc: "অভিজ্ঞ ও দক্ষ ড্রাইভারের প্রোফাইল দেখুন", cta: "এখনই দেখুন" },
    { to: "/jobs", icon: <BriefcaseBusiness size={39} />, title: "ড্রাইভার চাকরি", desc: "চট্টগ্রাম জেলার চাকরির বিজ্ঞাপন দেখুন", cta: "চাকরি দেখুন" },
    { to: "/duties", icon: <CalendarClock size={39} />, title: "বদলি ডিউটি পোস্ট", desc: "অস্থায়ী ও দৈনিক ডিউটি খুঁজুন", cta: "ডিউটি দেখুন" },
    ...(!user ? [{ to: "/guest-job", icon: <FileText size={39} />, title: "রেজিস্ট্রেশন ছাড়া মালিকের চাকরি পোস্ট", desc: "মালিকের তথ্য যাচাই করে চাকরির পোস্ট দিন", cta: "এখনই পোস্ট করুন" }] : [])
  ];

  return <div style={{ background: "linear-gradient(180deg,#F1F8FF 0%,#FFFFFF 65%,#EAF5FF 100%)" }}>
    <section style={{ maxWidth: 1440, margin: "0 auto", position: "relative", overflow: "hidden", minHeight: 540, display: "flex", alignItems: "center", padding: "35px 3.2%", backgroundColor: "#E8F5FF", backgroundImage: `linear-gradient(90deg,rgba(235,247,255,.98) 0%,rgba(235,247,255,.93) 38%,rgba(235,247,255,.35) 56%,rgba(235,247,255,0) 74%),url('${import.meta.env.BASE_URL}cdb-hero.png')`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: "0 0 22px 22px" }}>
      <div style={{ width: "54%", maxWidth: 670, position: "relative", zIndex: 1 }}>
        <h2 style={{ fontSize: "clamp(20px,2.4vw,30px)", color: "#0B315E", fontWeight: 900, margin: "0 0 12px" }}>চট্টগ্রাম জেলার চালক ও গাড়ির মালিকের জন্য নির্ভরযোগ্য প্ল্যাটফর্ম</h2>
        <h1 style={{ fontSize: "clamp(38px,5vw,74px)", lineHeight: 1.02, letterSpacing: -2, color: "#082D5D", fontWeight: 950, margin: "0 0 16px" }}>Chattogram<br />Driver Bazar BD</h1>
        <div style={{ display: "inline-block", background: "linear-gradient(90deg,#086CC4,#07519A)", color: "#fff", fontSize: "clamp(17px,2vw,24px)", fontWeight: 900, padding: "8px 20px", margin: "0 0 14px", borderRadius: "0 25px 25px 0" }}>আপনার প্রয়োজনের ড্রাইভার ও চাকরি খুঁজুন</div>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 8 }}>
          <Link to="/drivers" style={{ background: "#07396F", color: "#fff", textDecoration: "none", padding: "13px 23px", borderRadius: 30, fontWeight: 900, fontSize: 17, display: "inline-flex", alignItems: "center", gap: 9 }}><Search size={20} /> ড্রাইভার খুঁজুন</Link>
          <Link to="/jobs" style={{ background: "#F8FCFF", color: "#07396F", textDecoration: "none", padding: "12px 23px", borderRadius: 30, fontWeight: 900, fontSize: 17, border: "2px solid #0A4D8A", display: "inline-flex", alignItems: "center", gap: 9 }}><BriefcaseBusiness size={20} /> চাকরি দেখুন</Link>
        </div>
      </div>
    </section>

    <section style={{ maxWidth: 1200, margin: "0 auto", padding: "18px 22px 28px" }}>
      <div style={{ display: "grid", gridTemplateColumns: user ? "repeat(3,minmax(0,1fr))" : "repeat(4,minmax(0,1fr))", gap: 13 }} className="cdb-services">
        {actions.map(a => <Link key={a.to} to={a.to} style={{ textDecoration: "none", background: "#fff", border: "1px solid #D8E8F7", borderRadius: 19, padding: "19px 13px 17px", minHeight: 260, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between", gap: 9, textAlign: "center", color: "#092F61" }}>
          <span style={{ width: 86, height: 86, borderRadius: "50%", background: "#D9EEFF", display: "grid", placeItems: "center", color: "#0755A0" }}>{a.icon}</span>
          <b style={{ fontSize: 20 }}>{a.title}</b>
          <span style={{ fontSize: 15, color: "#25384E" }}>{a.desc}</span>
          <span style={{ background: "#07396F", color: "#fff", padding: "10px 19px", borderRadius: 25, fontSize: 14, fontWeight: 900 }}>{a.cta} →</span>
        </Link>)}
      </div>
    </section>
    <style>{`@media(max-width:700px){.cdb-services{grid-template-columns:repeat(2,minmax(0,1fr))!important}}`}</style>
  </div>;
}

function Footer() {
  return <footer style={{ background: "linear-gradient(180deg,#087BCF 0%,#07366B 20%,#062C58 100%)", color: "#fff", padding: "28px 20px", textAlign: "center", borderTop: "7px solid #35B7F4", marginTop: "auto" }}>
    <div style={{ maxWidth: 1100, margin: "auto", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
      <CarFront size={64} strokeWidth={1.4} />
      <div>
        <div style={{ fontSize: 19, fontWeight: 900 }}>© Chattogram Driver Bazar BD · চট্টগ্রাম জেলা</div>
        <div style={{ fontSize: 16, marginTop: 6 }}>বিশ্বস্ত সংযোগ, নিরাপদ ভবিষ্যৎ</div>
      </div>
      <div style={{ fontSize: 40 }}>🌉</div>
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
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState(false);
  const [loading, setLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState("email");
  const [otp, setOtp] = useState("");
  const [resetSending, setResetSending] = useState(false);

  const isRegister = mode === "register";
  const passwordChecks = [
    { label: "কমপক্ষে ৮ অক্ষর", ok: password.length >= 8 },
    { label: "একটি বড় হাতের ইংরেজি অক্ষর", ok: /[A-Z]/.test(password) },
    { label: "একটি ছোট হাতের ইংরেজি অক্ষর", ok: /[a-z]/.test(password) },
    { label: "একটি সংখ্যা", ok: /[0-9]/.test(password) }
  ];
  const passwordStrong = passwordChecks.every(x => x.ok);

  const friendlyError = message => {
    const m = (message || "").toLowerCase();
    if (m.includes("invalid login credentials")) return "ইমেইল অথবা পাসওয়ার্ড ভুল হয়েছে।";
    if (m.includes("email not confirmed")) return "আপনার ইমেইল এখনো যাচাই করা হয়নি।";
    if (m.includes("already registered")) return "এই ইমেইল দিয়ে আগে থেকেই অ্যাকাউন্ট খোলা আছে।";
    return message || "দুঃখিত, একটি সমস্যা হয়েছে। আবার চেষ্টা করুন।";
  };

  const sendResetCode = async e => {
    e.preventDefault();
    setMsg(""); setErr(false);
    setResetSending(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
      if (error) throw error;
      setForgotStep("otp");
      setMsg("কোড পাঠানো হয়েছে। Inbox ও Spam পরীক্ষা করুন।");
    } catch (e) {
      setMsg(friendlyError(e.message)); setErr(true);
    } finally { setResetSending(false); }
  };

  const verifyResetCode = async e => {
    e.preventDefault();
    setMsg(""); setErr(false);
    setResetSending(true);
    try {
      const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: otp.trim(), type: "recovery" });
      if (error) throw error;
      setForgotStep("password");
      setPassword(""); setConfirmPassword("");
      setMsg("কোড সঠিক। এখন নতুন পাসওয়ার্ড দিন।");
    } catch (e) {
      setMsg(friendlyError(e.message)); setErr(true);
    } finally { setResetSending(false); }
  };

  const saveNewPassword = async e => {
    e.preventDefault();
    setMsg(""); setErr(false);
    if (!passwordStrong || password !== confirmPassword) {
      setMsg("পাসওয়ার্ডের শর্ত পূরণ করুন ও দুইবার একই পাসওয়ার্ড দিন।"); setErr(true); return;
    }
    setResetSending(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      await supabase.auth.signOut();
      setForgotMode(false); setForgotStep("email");
      setMsg("পাসওয়ার্ড পরিবর্তন হয়েছে। এখন লগইন করুন।");
      nav("/login");
    } catch (e) {
      setMsg(friendlyError(e.message)); setErr(true);
    } finally { setResetSending(false); }
  };

  const submit = async e => {
    e.preventDefault();
    setMsg(""); setErr(false);
    if (!isSupabaseConfigured || loading) return;

    if (isRegister) {
      if (!name.trim()) { setMsg("আপনার নাম লিখুন।"); setErr(true); return; }
      if (!isValidBdPhone(phone)) { setMsg("সঠিক মোবাইল নম্বর লিখুন (01XXXXXXXXX)।"); setErr(true); return; }
      if (!passwordStrong) { setMsg("পাসওয়ার্ডের সব শর্ত পূরণ করুন।"); setErr(true); return; }
      if (password !== confirmPassword) { setMsg("দুইবার দেওয়া পাসওয়ার্ড মিলছে না।"); setErr(true); return; }
    }

    setLoading(true);
    try {
      if (isRegister) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}${window.location.pathname}#/login`,
            data: { full_name: name.trim(), phone: phone.trim(), role }
          }
        });
        if (error) throw error;
        if (data.session && data.user) {
          await supabase.from("profiles").upsert({ id: data.user.id, role, full_name: name.trim(), phone: phone.trim() }, { onConflict: "id" });
          await supabase.auth.signOut();
          await refresh();
        }
        nav("/login");
      } else {
        const { data: signInData, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
        if (error) throw error;

        const uId = signInData?.user?.id;
        if (uId && !isAdminUser(signInData.user)) {
          const banMsg = await checkModerationBlockForUser(uId);
          if (banMsg) {
            await supabase.auth.signOut();
            await refresh();
            setMsg(banMsg);
            setErr(true);
            return;
          }
          subscribeUserToPush(uId, { silent: true }).catch(() => {});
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

  const inputStyle = { width: "100%", padding: 12, border: `1px solid ${C.border}`, borderRadius: 9, fontSize: 15, boxSizing: "border-box", background: "#fff" };
  const labelStyle = { display: "grid", gap: 6, fontWeight: 600, color: C.navy, fontSize: 14 };

  if (!isRegister && forgotMode) {
    return <div style={centerPage}>
      <form onSubmit={forgotStep === "email" ? sendResetCode : forgotStep === "otp" ? verifyResetCode : saveNewPassword} style={authBox}>
        <h1 style={{ margin: 0, color: C.navy }}>পাসওয়ার্ড রিসেট</h1>
        {forgotStep === "email" && <>
          <label style={labelStyle}>Gmail ঠিকানা<input type="email" value={email} onChange={e => setEmail(e.target.value)} required style={inputStyle} /></label>
          <Btn type="submit" disabled={resetSending}>{resetSending ? "পাঠানো হচ্ছে..." : "কোড পাঠান"}</Btn>
        </>}
        {forgotStep === "otp" && <>
          <label style={labelStyle}>৬ সংখ্যার কোড<input type="text" maxLength={6} value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} required style={{ ...inputStyle, letterSpacing: 8, textAlign: "center", fontSize: 20 }} /></label>
          <Btn type="submit" disabled={resetSending}>{resetSending ? "যাচাই হচ্ছে..." : "কোড যাচাই করুন"}</Btn>
        </>}
        {forgotStep === "password" && <>
          <label style={labelStyle}>নতুন পাসওয়ার্ড<input type="password" value={password} onChange={e => setPassword(e.target.value)} required style={inputStyle} /></label>
          <label style={labelStyle}>পাসওয়ার্ড আবার লিখুন<input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required style={inputStyle} /></label>
          <Btn type="submit" disabled={resetSending}>{resetSending ? "পরিবর্তন হচ্ছে..." : "পাসওয়ার্ড পরিবর্তন করুন"}</Btn>
        </>}
        <Notice text={msg} error={err} />
        <button type="button" onClick={() => { setForgotMode(false); setMsg(""); }} style={{ border: 0, background: "transparent", color: C.navy2, fontWeight: 700, cursor: "pointer" }}>← লগইনে ফিরে যান</button>
      </form>
    </div>;
  }

  return <div style={centerPage}>
    <form onSubmit={submit} style={authBox}>
      <h1 style={{ marginTop: 0, color: C.navy }}>{isRegister ? "নতুন অ্যাকাউন্ট" : "লগইন"}</h1>
      {isRegister && <>
        <label style={labelStyle}>অ্যাকাউন্টের ধরন
          <select value={role} onChange={e => setRole(e.target.value)} style={inputStyle}>
            <option value="driver">ড্রাইভার</option>
            <option value="owner">গাড়ির মালিক</option>
          </select>
        </label>
        <label style={labelStyle}>আপনার নাম<input value={name} onChange={e => setName(e.target.value)} required style={inputStyle} /></label>
        <label style={labelStyle}>মোবাইল নম্বর<input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="01XXXXXXXXX" required style={inputStyle} /></label>
      </>}
      <label style={labelStyle}>ইমেইল<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="example@gmail.com" required style={inputStyle} /></label>
      <label style={labelStyle}>পাসওয়ার্ড
        <div style={{ position: "relative" }}>
          <input type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} required style={{ ...inputStyle, paddingRight: 75 }} />
          <button type="button" onClick={() => setShowPassword(!showPassword)} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", border: 0, background: "transparent", color: C.navy, cursor: "pointer", fontWeight: 700 }}>{showPassword ? "লুকান" : "দেখুন"}</button>
        </div>
      </label>
      {isRegister && <>
        <div style={{ display: "grid", gap: 4, padding: 10, background: "#F3F8FE", borderRadius: 9, fontSize: 12 }}>
          {passwordChecks.map((x, i) => <div key={i} style={{ color: x.ok ? "#16834A" : "#777" }}>{x.ok ? "✓" : "○"} {x.label}</div>)}
        </div>
        <label style={labelStyle}>পাসওয়ার্ড আবার লিখুন<input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required style={inputStyle} /></label>
      </>}
      <Btn type="submit" disabled={loading}>{loading ? "অপেক্ষা করুন..." : isRegister ? "রেজিস্ট্রেশন করুন" : "লগইন করুন"}</Btn>
      {!isRegister && <button type="button" onClick={() => { setForgotMode(true); setForgotStep("email"); setMsg(""); }} style={{ border: 0, background: "transparent", color: C.navy2, fontWeight: 700, cursor: "pointer", textAlign: "left" }}>পাসওয়ার্ড ভুলে গেছেন? এখানে চাপুন</button>}
      <Notice text={msg} error={err} />
      <p style={{ marginBottom: 0 }}>{isRegister ? <Link to="/login">আগে অ্যাকাউন্ট আছে? লগইন করুন</Link> : <Link to="/register">নতুন অ্যাকাউন্ট খুলুন</Link>}</p>
    </form>
  </div>;
}

const centerPage = { minHeight: "65vh", display: "grid", placeItems: "center", padding: 16 };
const authBox = { background: "#fff", border: `1px solid ${C.border}`, borderRadius: 14, padding: 22, width: "min(100%,430px)", display: "grid", gap: 13 };

function GuestJobPost({ user }) {
  const navigate = useNavigate();
  const [postType, setPostType] = useState("job");
  const [form, setForm] = useState({
    owner_name: "", owner_phone: "", title: "ড্রাইভার", vehicle_type: "কার",
    location: "", start_location: "", destination: "চট্টগ্রাম সিটি", duty_date: "",
    start_time: "", end_time: "", duration_hours: "", salary: "", pay: "",
    morning_duty_time: "", night_duty_time: "", meal_option: "দুপুর লাঞ্চ", description: ""
  });
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState(false);

  useEffect(() => {
    if (user) navigate("/dashboard", { replace: true });
  }, [user, navigate]);

  if (user) return null;

  const handleSubmit = async e => {
    e.preventDefault();
    setMsg(""); setErr(false);
    if (!form.owner_name.trim() || !isValidBdPhone(form.owner_phone) || !form.location.trim()) {
      setMsg("নাম, সঠিক মোবাইল নম্বর (01XXXXXXXXX) এবং এলাকা/কর্মস্থল লিখুন।"); setErr(true); return;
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
      setForm({ ...form, owner_name: "", owner_phone: "", location: "", salary: "", pay: "", description: "" });
    } catch (e) {
      setMsg(e.message || "পোস্ট জমা দেওয়া যায়নি।"); setErr(true);
    } finally { setSubmitting(false); }
  };

  return <div style={mainStyle}>
    <Panel title="রেজিস্ট্রেশন ছাড়া মালিকের চাকরি পোস্ট">
      <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        <button type="button" onClick={() => setPostType("job")} style={{ padding: "9px 14px", borderRadius: 9, border: `1px solid ${C.border}`, background: postType === "job" ? C.navy : "#fff", color: postType === "job" ? "#fff" : C.navy, fontWeight: 700, cursor: "pointer" }}>স্থায়ী চাকরি পোস্ট</button>
        <button type="button" onClick={() => setPostType("substitute_duty")} style={{ padding: "9px 14px", borderRadius: 9, border: `1px solid ${C.border}`, background: postType === "substitute_duty" ? C.navy : "#fff", color: postType === "substitute_duty" ? "#fff" : C.navy, fontWeight: 700, cursor: "pointer" }}>বদলি ডিউটি পোস্ট</button>
      </div>
      <form onSubmit={handleSubmit} style={formGrid}>
        <Field label="মালিকের নাম" value={form.owner_name} onChange={e => setForm({ ...form, owner_name: e.target.value })} required />
        <Field label="মোবাইল নম্বর" type="tel" value={form.owner_phone} onChange={e => setForm({ ...form, owner_phone: e.target.value })} placeholder="01XXXXXXXXX" required />
        {postType === "job" ? <>
          <SelectField label="পদের নাম" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} options={JOB_POSITION_OPTIONS} />
          <SelectField label="গাড়ির ধরন" value={form.vehicle_type} onChange={e => setForm({ ...form, vehicle_type: e.target.value })} options={VEHICLE_TYPE_OPTIONS} />
          <Field label="কর্মস্থল" value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} required />
          <Field label="মাসিক বেতন" type="number" value={form.salary} onChange={e => setForm({ ...form, salary: e.target.value })} />
          <Clock12Picker label="সকালের ডিউটি সময়" value={form.morning_duty_time} onChange={val => setForm({ ...form, morning_duty_time: val })} />
          <Clock12Picker label="রাতের ডিউটি সময়" value={form.night_duty_time} onChange={val => setForm({ ...form, night_duty_time: val })} />
          <SelectField label="খাবার" value={form.meal_option} onChange={e => setForm({ ...form, meal_option: e.target.value })} options={MEAL_OPTIONS} />
        </> : <>
          <SelectField label="গাড়ির ধরন" value={form.vehicle_type} onChange={e => setForm({ ...form, vehicle_type: e.target.value })} options={VEHICLE_TYPE_OPTIONS} />
          <Field label="এলাকা" value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} required />
          <Field label="শুরুর স্থান" value={form.start_location} onChange={e => setForm({ ...form, start_location: e.target.value })} />
          <SelectField label="গন্তব্য" value={form.destination} onChange={e => setForm({ ...form, destination: e.target.value })} options={DESTINATION_OPTIONS} />
          <Field label="ডিউটির তারিখ" type="date" value={form.duty_date} onChange={e => setForm({ ...form, duty_date: e.target.value })} />
          <Clock12Picker label="শুরু" value={form.start_time} onChange={val => setForm({ ...form, start_time: val })} />
          <Clock12Picker label="শেষ" value={form.end_time} onChange={val => setForm({ ...form, end_time: val })} />
          <SelectField label="ঘণ্টা" value={form.duration_hours} onChange={e => setForm({ ...form, duration_hours: e.target.value })} options={DUTY_HOUR_OPTIONS} />
          <Field label="মোট পারিশ্রমিক" type="number" value={form.pay} onChange={e => setForm({ ...form, pay: e.target.value })} />
        </>}
        <Field label="বিস্তারিত বিবরণ" as="textarea" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
        <div style={{ gridColumn: "1/-1" }}><Btn type="submit" disabled={submitting}>{submitting ? "জমা দেওয়া হচ্ছে..." : "পোস্ট জমা দিন"}</Btn></div>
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
      const { data, error } = await supabase.from(table).select("*").eq("status", "open").order("created_at", { ascending: false });
      if (!active) return;
      if (error) { setMsg(error.message); setMsgErr(true); } else setItems(data || []);
      setBusy(false);
    })();
    return () => { active = false; };
  }, [table]);

  const apply = async item => {
    setMsg(""); setMsgErr(false);
    if (!user) { setMsg("আবেদন করতে আগে লগইন করুন।"); setMsgErr(true); return; }
    const appPayload = { listing_type: listingType, listing_id: item.id, driver_id: user.id, message: "" };
    const { error } = await supabase.from("applications").insert(appPayload);
    if (error?.code === "23505") { setMsg("আপনি ইতিমধ্যে এই পোস্টে আবেদন করেছেন।"); setMsgErr(true); }
    else if (error) { setMsg(error.message); setMsgErr(true); }
    else {
      invokeSendPush({ event: "new_application", target_user_id: item.owner_id, title: "নতুন আবেদন এসেছে", message: `${item.title || item.vehicle_type || "পোস্ট"}-এ একটি নতুন আবেদন জমা পড়েছে।`, record: { ...appPayload, owner_id: item.owner_id } });
      setMsg("আবেদন সফলভাবে পাঠানো হয়েছে।");
    }
  };

  return <div style={mainStyle}>
    <h1>{kind === "jobs" ? "ড্রাইভার চাকরি" : "বদলি ডিউটি"}</h1>
    <Notice text={msg} error={msgErr} />
    {busy ? "লোড হচ্ছে..." : items.length === 0 ? "এখনো কোনো পোস্ট নেই।" :
      <div style={cardsGrid}>
        {items.map(x => (
          <article key={x.id} style={cardStyle}>
            <h3>{x.title || `${x.vehicle_type || "গাড়ি"} ডিউটি`}</h3>
            <p><MapPin size={15} /> {x.location || x.start_location || "ঠিকানা উল্লেখ নেই"}</p>
            {x.destination && <p>গন্তব্য: {x.destination}</p>}
            {x.duty_date && <p>তারিখ: {x.duty_date}</p>}
            {(x.start_time || x.end_time) && <p>সময়: {format12HourTime(x.start_time)} {x.start_time && x.end_time ? "-" : ""} {format12HourTime(x.end_time)}</p>}
            <p>বেতন: <b>{money(x.salary ?? x.pay)}</b></p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
              <Btn onClick={() => apply(x)} disabled={!user}>আবেদন করুন</Btn>
              <Btn tone="light" onClick={() => setSelectedPost(x)}>বিস্তারিত</Btn>
              {user && x.owner_id && <Btn tone="light" onClick={() => setReportTarget({ userId: x.owner_id, role: "owner", name: x.title || x.location || "মালিক" })} style={{ color: C.red }}>অভিযোগ করুন</Btn>}
            </div>
          </article>
        ))}
      </div>
    }
    <DetailsModal isOpen={!!selectedPost} title={selectedPost ? (selectedPost.title || `${selectedPost.vehicle_type || "গাড়ি"} ডিউটি`) : "বিস্তারিত"} onClose={() => setSelectedPost(null)}>
      {selectedPost && <PostDetailsBody item={selectedPost} kind={kind} />}
    </DetailsModal>
    <ReportModal target={reportTarget} reporterId={user?.id} onClose={() => setReportTarget(null)} onSubmitted={() => { setMsg("অভিযোগ অ্যাডমিন প্যানেলে পাঠানো হয়েছে।"); setMsgErr(false); }} />
  </div>;
}

function DriverSearch({ user }) {
  const [drivers, setDrivers] = useState([]);
  const [msg, setMsg] = useState("");
  const [reportTarget, setReportTarget] = useState(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.rpc("get_public_driver_profiles");
      if (error) setMsg(error.message);
      else setDrivers(dedupeDrivers(data));
    })();
  }, []);

  return <div style={mainStyle}>
    <h1>অভিজ্ঞ ড্রাইভার খুঁজুন</h1>
    <Notice text={msg} error={!!msg} />
    <div style={cardsGrid}>
      {drivers.map(d => <article key={d.driver_id} style={cardStyle}>
        {d.photo_path && <img src={publicPhoto(d.photo_path)} alt="ড্রাইভার" style={{ width: 82, height: 82, objectFit: "cover", borderRadius: "50%" }} />}
        <h3>{d.full_name || "নাম দেওয়া হয়নি"}</h3>
        <p>{d.experience_years || 0} বছর অভিজ্ঞতা</p>
        <p>{d.skills || "দক্ষতা উল্লেখ নেই"}</p>
        <p><MapPin size={14} /> {d.address || "ঠিকানা নেই"}</p>
        {user && <Btn tone="light" onClick={() => setReportTarget({ userId: d.driver_id, role: "driver", name: d.full_name || "ড্রাইভার" })} style={{ color: C.red }}>অভিযোগ করুন</Btn>}
      </article>)}
    </div>
    <ReportModal target={reportTarget} reporterId={user?.id} onClose={() => setReportTarget(null)} onSubmitted={() => setMsg("অভিযোগ অ্যাডমিন প্যানেলে পাঠানো হয়েছে।")} />
  </div>;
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
  const [ownerContacts, setOwnerContacts] = useState({});
  const [reportTarget, setReportTarget] = useState(null);

  const [profileForm, setProfileForm] = useState({
    full_name: "", father_name: "", mother_name: "", phone: "", age: "",
    experience_years: "", address: "", work_status: "কাজ খুঁজছি",
    license_number: "", license_type: "হালকা (Light)", previous_experience: "",
    skills: [], bio: "", desired_work_types: []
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

  const applyDetailsRowToState = (ddRow, fallbackProfile = profile) => {
    setDetailsData(ddRow);
    setProfileForm(prev => ({
      full_name: fallbackProfile?.full_name || ddRow?.full_name || prev.full_name || user.user_metadata?.full_name || "",
      father_name: ddRow?.father_name ?? prev.father_name ?? "",
      mother_name: ddRow?.mother_name ?? prev.mother_name ?? "",
      phone: fallbackProfile?.phone || ddRow?.phone || prev.phone || user.user_metadata?.phone || "",
      age: ddRow?.age ?? prev.age ?? "",
      experience_years: ddRow?.experience_years ?? prev.experience_years ?? "",
      address: fallbackProfile?.address || ddRow?.address || prev.address ?? "",
      work_status: ddRow?.work_status ?? prev.work_status ?? "কাজ খুঁজছি",
      license_number: ddRow?.license_number ?? prev.license_number ?? "",
      license_type: ddRow?.license_type ?? prev.license_type ?? "হালকা (Light)",
      previous_experience: ddRow?.previous_experience ?? prev.previous_experience ?? "",
      skills: ddRow?.skills ? parseMatchedOptions(ddRow.skills, SKILL_OPTIONS) : prev.skills,
      bio: ddRow?.bio ?? prev.bio ?? "",
      desired_work_types: ddRow?.desired_work_types ? parseMatchedOptions(ddRow.desired_work_types, WORK_TYPE_OPTIONS) : prev.desired_work_types
    }));
  };

  const load = async () => {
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
      setNewJobs(jobList);
      setNewDuties(dutyList);
      setOffersReceived(oRes.data || []);
      applyDetailsRowToState(dd.data || null);

      const jobMap = new Map(jobList.map(x => [x.id, x]));
      const dutyMap = new Map(dutyList.map(x => [x.id, x]));
      const appList = (a.data || []).map(item => ({
        ...item,
        postInfo: item.listing_type === "job" ? jobMap.get(item.listing_id) : dutyMap.get(item.listing_id)
      }));
      setApps(appList);
      setNotices(n.data || []);

      const acceptedApps = appList.filter(item => item.status === "accepted");
      if (acceptedApps.length) {
        const entries = await Promise.all(acceptedApps.map(async item => {
          const { data: cData, error: cErr } = await supabase.rpc("get_accepted_owner_contact", { p_listing_type: item.listing_type, p_listing_id: item.listing_id });
          return !cErr && cData?.[0] ? [item.id, cData[0]] : null;
        }));
        setOwnerContacts(Object.fromEntries(entries.filter(Boolean)));
      } else {
        setOwnerContacts({});
      }
    } catch (e) {
      setMsg(e.message || "তথ্য লোড করা যায়নি।"); setMsgErr(true);
    }
  };

  useEffect(() => {
    setCancelEmail(user?.email || "");
    load();
    const channel = supabase.channel(`driver-live-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, p => {
        if (p.eventType === "INSERT" && p.new) triggerScreenNotification(p.new.title, p.new.message);
        load();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "owner_offers", filter: `driver_id=eq.${user.id}` }, () => load())
      .on("postgres_changes", { event: "*", schema: "public", table: "applications", filter: `driver_id=eq.${user.id}` }, () => load())
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [user.id]);

  useEffect(() => { setSubView(null); setCancelRegOpen(false); }, [section]);

  const handleOfferDecision = async (offerId, status) => {
    const { data: updatedOffer, error } = await supabase.from("owner_offers").update({ status }).eq("id", offerId).select().maybeSingle();
    if (error) { setMsg(error.message); setMsgErr(true); }
    else {
      invokeSendPush({ event: "offer_decision", target_user_id: updatedOffer?.owner_id, title: status === "accepted" ? "অফার গ্রহণ করা হয়েছে" : "অফার বাতিল করা হয়েছে", message: `${updatedOffer?.title || "কাজের অফার"} ${status === "accepted" ? "গ্রহণ" : "বাতিল"} করা হয়েছে।`, record: updatedOffer });
      setMsg(status === "accepted" ? "কাজের অফার গ্রহণ করা হয়েছে।" : "কাজের অফার বাতিল করা হয়েছে।");
      setMsgErr(false);
      await load();
    }
  };

  const toggleArr = (key, val) => setProfileForm(f => {
    const cur = Array.isArray(f[key]) ? f[key] : [];
    return { ...f, [key]: cur.includes(val) ? cur.filter(x => x !== val) : [...cur, val] };
  });

  const handleProfileBoxPhotoChange = async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfilePhotoUploading(true);
    try {
      const photo_path = await uploadFile("driver-photos", user.id, file, "profile");
      const { error } = await supabase.from("profiles").upsert({
        id: user.id, role: "driver",
        full_name: profileForm.full_name || profile?.full_name || "ড্রাইভার",
        phone: profileForm.phone || profile?.phone || null,
        address: profileForm.address || profile?.address || null,
        photo_path
      }, { onConflict: "id" });
      if (error) throw error;
      setMsg("প্রোফাইল ছবি পরিবর্তন হয়েছে।"); setMsgErr(false);
      await refresh(); await load();
    } catch (e) { setMsg(e.message); setMsgErr(true); }
    finally { setProfilePhotoUploading(false); if (profilePhotoInputRef.current) profilePhotoInputRef.current.value = ""; }
  };

  const handleSaveFullProfile = async e => {
    e.preventDefault();
    setSavingProfile(true); setMsg(""); setMsgErr(false);
    try {
      const photoPath = profilePhotoFile ? await uploadFile("driver-photos", user.id, profilePhotoFile, "profile") : (profile?.photo_path || null);
      const cvPath = cvFile ? await uploadFile("driver-private", user.id, cvFile, "cv") : (detailsData?.cv_path || null);
      const licensePath = licenseFile ? await uploadFile("driver-private", user.id, licenseFile, "license") : (detailsData?.license_path || null);

      const { error: pe } = await supabase.from("profiles").upsert({ id: user.id, role: "driver", full_name: profileForm.full_name, phone: profileForm.phone, address: profileForm.address, photo_path: photoPath }, { onConflict: "id" });
      if (pe) throw pe;

      const { error: de } = await supabase.from("driver_details").upsert({
        driver_id: user.id,
        father_name: profileForm.father_name || null,
        mother_name: profileForm.mother_name || null,
        age: profileForm.age !== "" ? Number(profileForm.age) : null,
        experience_years: profileForm.experience_years !== "" ? Number(profileForm.experience_years) : 0,
        work_status: profileForm.work_status || "কাজ খুঁজছি",
        license_number: profileForm.license_number || null,
        license_type: profileForm.license_type || null,
        previous_experience: profileForm.previous_experience || null,
        skills: parseMatchedOptions(profileForm.skills, SKILL_OPTIONS).join("||"),
        bio: profileForm.bio || null,
        desired_work_types: parseMatchedOptions(profileForm.desired_work_types, WORK_TYPE_OPTIONS).join("||"),
        cv_path: cvPath,
        license_path: licensePath
      }, { onConflict: "driver_id" });
      if (de) throw de;

      setProfilePhotoFile(null); setCvFile(null); setLicenseFile(null);
      setMsg("প্রোফাইল সফলভাবে সংরক্ষণ হয়েছে।"); setMsgErr(false);
      await refresh(); await load();
    } catch (e) { setMsg(e.message || "সংরক্ষণ করা যায়নি।"); setMsgErr(true); }
    finally { setSavingProfile(false); }
  };

  const handleDeleteId = async () => {
    if (!window.confirm("আপনি কি আপনার ড্রাইভার আইডি ডিলিট করতে চান?")) return;
    setDeletingId(true);
    try {
      await supabase.from("driver_details").delete().eq("driver_id", user.id);
      await supabase.from("profiles").upsert({ id: user.id, role: "driver", full_name: profile?.full_name || "ড্রাইভার", phone: profile?.phone || null, address: null, photo_path: null }, { onConflict: "id" });
      setMsg("ড্রাইভার আইডি ডিলিট করা হয়েছে।"); setMsgErr(false);
      await refresh(); await load();
    } catch (e) { setMsg(e.message); setMsgErr(true); }
    finally { setDeletingId(false); }
  };

  const sendCancelOtp = async e => {
    e.preventDefault();
    setSendingCancelOtp(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({ email: cancelEmail.trim().toLowerCase(), options: { shouldCreateUser: false } });
      if (error) throw error;
      setCancelStep("otp"); setCancelOtp("");
      setMsg("জিমেইলে ৬ সংখ্যার কোড পাঠানো হয়েছে।"); setMsgErr(false);
    } catch (e) { setMsg(e.message); setMsgErr(true); }
    finally { setSendingCancelOtp(false); }
  };

  const verifyCancelOtpAndCancelReg = async e => {
    e.preventDefault();
    setVerifyingCancelOtp(true);
    try {
      const { error: vErr } = await supabase.auth.verifyOtp({ email: cancelEmail.trim().toLowerCase(), token: cancelOtp.replace(/\D/g, ""), type: "email" });
      if (vErr) throw vErr;
      const { error: rErr } = await supabase.rpc("delete_my_driver_account");
      if (rErr) throw rErr;
      await supabase.auth.signOut(); await refresh(); navigate("/");
    } catch (e) { setMsg(e.message); setMsgErr(true); }
    finally { setVerifyingCancelOtp(false); }
  };

  const applyPost = async (listingType, id) => {
    const matchedPost = (listingType === "job" ? newJobs : newDuties).find(x => x.id === id);
    const payload = { listing_type: listingType, listing_id: id, driver_id: user.id, message: "" };
    const { error } = await supabase.from("applications").insert(payload);
    if (error?.code === "23505") { setMsg("আপনি ইতিমধ্যে আবেদন করেছেন।"); setMsgErr(true); }
    else if (error) { setMsg(error.message); setMsgErr(true); }
    else {
      invokeSendPush({ event: "new_application", target_user_id: matchedPost?.owner_id, title: "নতুন আবেদন এসেছে", message: `${matchedPost?.title || matchedPost?.vehicle_type || "পোস্ট"}-এ নতুন আবেদন এসেছে।`, record: payload });
      setMsg("আবেদন সফলভাবে পাঠানো হয়েছে।"); setMsgErr(false); load();
    }
  };

  const cancelApp = async id => {
    const reason = window.prompt("আবেদন বাতিলের কারণ লিখুন:");
    if (!reason) return;
    await supabase.from("applications").update({ status: "cancelled", cancellation_reason: reason }).eq("id", id);
    load();
  };

  const deleteApp = async id => {
    if (!window.confirm("এই আবেদনটি মুছে ফেলবেন?")) return;
    await supabase.from("applications").delete().eq("id", id);
    load();
  };

  const hasSavedId = !!(detailsData || profile?.photo_path || profile?.address);

  return <div>
    <PushPromptBanner userId={user?.id} darkMode={darkMode} />
    <Notice text={msg} error={msgErr} />

    {section === "admin" && isAdminUser(user) && <AdminPanelView onRefreshAll={load} />}

    {section === "dashboard" && <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>ড্যাশবোর্ড</h1>
        <Btn tone="green" onClick={() => subscribeUserToPush(user?.id, { silent: false })}><Bell size={16} /> নোটিফিকেশন চালু করুন</Btn>
      </div>
      {!subView ? (
        <div style={cardsGrid}>
          <div onClick={() => setSubView("jobs")} style={{ ...cardStyle, cursor: "pointer" }}><h3 style={{ margin: 0, color: C.navy }}>নতুন চাকরি</h3><p style={{ margin: 0, color: C.muted }}>({newJobs.length})</p></div>
          <div onClick={() => setSubView("duties")} style={{ ...cardStyle, cursor: "pointer" }}><h3 style={{ margin: 0, color: C.navy }}>বদলি ডিউটি</h3><p style={{ margin: 0, color: C.muted }}>({newDuties.length})</p></div>
          <div onClick={() => setSubView("apps")} style={{ ...cardStyle, cursor: "pointer" }}><h3 style={{ margin: 0, color: C.navy }}>আমার আবেদন ও অফার</h3><p style={{ margin: 0, color: C.muted }}>আবেদন ({apps.length}) · অফার ({offersReceived.length})</p></div>
          <div onClick={() => setSubView("notices")} style={{ ...cardStyle, cursor: "pointer" }}><h3 style={{ margin: 0, color: C.navy }}>নোটিফিকেশন</h3><p style={{ margin: 0, color: C.muted }}>({notices.length})</p></div>
        </div>
      ) : subView === "jobs" ? (
        <Panel title="নতুন চাকরি" right={<Btn tone="light" onClick={() => setSubView(null)}>সব অপশন</Btn>}>
          <div style={cardsGrid}>{newJobs.map(x => <article key={x.id} style={cardStyle}><h3>{x.title || "চাকরি"}</h3><p><MapPin size={14} /> {x.location}</p><p>বেতন: <b>{money(x.salary)}</b></p><div style={{ display: "flex", gap: 8 }}><Btn onClick={() => applyPost("job", x.id)}>আবেদন করুন</Btn><Btn tone="light" onClick={() => setSelectedPostModal({ item: x, kind: "jobs" })}>বিস্তারিত</Btn></div></article>)}</div>
        </Panel>
      ) : subView === "duties" ? (
        <Panel title="বদলি ডিউটি" right={<Btn tone="light" onClick={() => setSubView(null)}>সব অপশন</Btn>}>
          <div style={cardsGrid}>{newDuties.map(x => <article key={x.id} style={cardStyle}><h3>{x.vehicle_type} বদলি ডিউটি</h3><p><MapPin size={14} /> {x.location}</p><p>পারিশ্রমিক: <b>{money(x.pay)}</b></p><div style={{ display: "flex", gap: 8 }}><Btn onClick={() => applyPost("substitute_duty", x.id)}>আবেদন করুন</Btn><Btn tone="light" onClick={() => setSelectedPostModal({ item: x, kind: "duties" })}>বিস্তারিত</Btn></div></article>)}</div>
        </Panel>
      ) : subView === "apps" ? (
        <Panel title="আমার আবেদন ও কাজের অফার" right={<Btn tone="light" onClick={() => setSubView(null)}>সব অপশন</Btn>}>
          <h3>কাজের অফার</h3>
          {offersReceived.map(o => <div key={o.id} style={listRow}><div><b>{o.title}</b><p style={{ margin: "4px 0" }}>{money(o.proposed_pay)} · {o.status}</p></div>{o.status === "pending" && <div style={{ display: "flex", gap: 7 }}><Btn tone="green" onClick={() => handleOfferDecision(o.id, "accepted")}>গ্রহণ করুন</Btn><Btn tone="red" onClick={() => handleOfferDecision(o.id, "rejected")}>বাতিল করুন</Btn></div>}</div>)}
          <h3 style={{ marginTop: 16 }}>আমার আবেদন</h3>
          {apps.map(a => {
            const oc = a.status === "accepted" ? ownerContacts[a.id] : null;
            return <div key={a.id} style={listRow}>
              <div>
                <b>{a.listing_type === "job" ? "স্থায়ী চাকরি" : "বদলি ডিউটি"}</b>
                <p style={{ margin: "4px 0" }}>অবস্থা: {a.status}</p>
                {oc && <div style={{ background: C.pale, padding: 10, borderRadius: 9, marginTop: 6 }}><b>মালিক:</b> {oc.full_name} · <b>ফোন:</b> {oc.phone} · <b>ঠিকানা:</b> {oc.address}</div>}
              </div>
              <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
                {a.status === "pending" && <Btn tone="red" onClick={() => cancelApp(a.id)}>বাতিল</Btn>}
                <Btn tone="light" onClick={() => deleteApp(a.id)}><Trash2 size={14} /> মুছুন</Btn>
                {a.postInfo?.owner_id && <Btn tone="light" onClick={() => setReportTarget({ userId: a.postInfo.owner_id, role: "owner", name: oc?.full_name || "মালিক" })} style={{ color: C.red }}>অভিযোগ করুন</Btn>}
              </div>
            </div>;
          })}
        </Panel>
      ) : (
        <Panel title="নোটিফিকেশন" right={<Btn tone="light" onClick={() => setSubView(null)}>সব অপশন</Btn>}>
          {notices.length ? notices.map(n => <div key={n.id} style={listRow}><div><b>{n.title}</b><p style={{ margin: "4px 0 0" }}>{n.message}</p></div></div>) : "নতুন নোটিফিকেশন নেই।"}
        </Panel>
      )}
    </>}

    {section === "profile" && <>
      <h1>আমার প্রোফাইল</h1>
      <div style={{ marginBottom: 14, display: "grid", gap: 8, width: "fit-content" }}>
        {profile?.photo_path ? <img src={publicPhoto(profile.photo_path)} alt="ছবি" style={{ width: 92, height: 108, objectFit: "cover", borderRadius: 6 }} /> : <div style={{ width: 92, height: 108, background: "#fff", border: `1px solid ${C.border}`, display: "grid", placeItems: "center", color: C.muted }}>ছবি নেই</div>}
        <input ref={profilePhotoInputRef} type="file" accept="image/*" onChange={handleProfileBoxPhotoChange} style={{ display: "none" }} />
        <Btn tone="light" disabled={profilePhotoUploading} onClick={() => profilePhotoInputRef.current?.click()}><Camera size={14} /> {profilePhotoUploading ? "বদলানো হচ্ছে..." : "ছবি পরিবর্তন"}</Btn>
      </div>
      <form onSubmit={handleSaveFullProfile}>
        <Panel title="প্রোফাইল এডিট">
          <div style={formGrid}>
            <Field label="পূর্ণ নাম" value={profileForm.full_name} onChange={e => setProfileForm(f => ({ ...f, full_name: e.target.value }))} required />
            <Field label="পিতার নাম" value={profileForm.father_name} onChange={e => setProfileForm(f => ({ ...f, father_name: e.target.value }))} />
            <Field label="মাতার নাম" value={profileForm.mother_name} onChange={e => setProfileForm(f => ({ ...f, mother_name: e.target.value }))} />
            <Field label="মোবাইল নম্বর" value={profileForm.phone} onChange={e => setProfileForm(f => ({ ...f, phone: e.target.value }))} />
            <Field label="বয়স" type="number" value={profileForm.age} onChange={e => setProfileForm(f => ({ ...f, age: e.target.value }))} />
            <Field label="অভিজ্ঞতা (বছর)" type="number" value={profileForm.experience_years} onChange={e => setProfileForm(f => ({ ...f, experience_years: e.target.value }))} />
            <Field label="ঠিকানা" value={profileForm.address} onChange={e => setProfileForm(f => ({ ...f, address: e.target.value }))} />
            <Field label="লাইসেন্স নম্বর" value={profileForm.license_number} onChange={e => setProfileForm(f => ({ ...f, license_number: e.target.value }))} />
            <SelectField label="লাইসেন্সের ধরন" value={profileForm.license_type} onChange={e => setProfileForm(f => ({ ...f, license_type: e.target.value }))} options={[{ value: "হালকা (Light)", label: "হালকা (Light)" }, { value: "মধ্যম (Medium)", label: "মধ্যম (Medium)" }, { value: "ভারী (Heavy)", label: "ভারী (Heavy)" }]} />
          </div>
          <div style={{ marginTop: 14 }}>
            <div style={{ fontWeight: 700, color: C.navy, marginBottom: 6 }}>দক্ষতা</div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              {SKILL_OPTIONS.map(s => <label key={s} style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={(profileForm.skills || []).includes(s)} onChange={() => toggleArr("skills", s)} />{s}</label>)}
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <div style={{ fontWeight: 700, color: C.navy, marginBottom: 6 }}>কাজের ধরন</div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              {WORK_TYPE_OPTIONS.map(w => <label key={w} style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={(profileForm.desired_work_types || []).includes(w)} onChange={() => toggleArr("desired_work_types", w)} />{w}</label>)}
            </div>
          </div>
          <div style={{ marginTop: 14 }}><Field label="নিজের পরিচিতি" as="textarea" value={profileForm.bio} onChange={e => setProfileForm(f => ({ ...f, bio: e.target.value }))} /></div>
          <div style={{ ...formGrid, marginTop: 14 }}>
            <label style={{ fontSize: 13, fontWeight: 700 }}>প্রোফাইল ছবি <input type="file" accept="image/*" onChange={e => setProfilePhotoFile(e.target.files?.[0] || null)} /></label>
            <label style={{ fontSize: 13, fontWeight: 700 }}>CV <input type="file" accept=".pdf,image/*" onChange={e => setCvFile(e.target.files?.[0] || null)} /></label>
            <label style={{ fontSize: 13, fontWeight: 700 }}>লাইসেন্স ছবি <input type="file" accept="image/*" onChange={e => setLicenseFile(e.target.files?.[0] || null)} /></label>
          </div>
          <div style={{ marginTop: 16 }}><Btn type="submit" disabled={savingProfile}>{savingProfile ? "সংরক্ষণ হচ্ছে..." : "প্রোফাইল সংরক্ষণ করুন"}</Btn></div>
        </Panel>
      </form>
    </>}

    {section === "myid" && <>
      <h1>আমার আইডি</h1>
      <Panel title="আমার আইডি">
        {hasSavedId ? <div>
          {profile?.photo_path && <img src={publicPhoto(profile.photo_path)} alt="ড্রাইভার" style={{ width: 82, height: 82, objectFit: "cover", borderRadius: "50%" }} />}
          <h3>{profile?.full_name || "নাম নেই"}</h3>
          <p>{detailsData?.experience_years || 0} বছর অভিজ্ঞতা · {parseMatchedOptions(detailsData?.skills, SKILL_OPTIONS).join(", ")}</p>
          <Btn tone="red" disabled={deletingId} onClick={handleDeleteId}><Trash2 size={14} /> {deletingId ? "ডিলিট হচ্ছে..." : "ডিলিট"}</Btn>
        </div> : <p style={{ color: C.muted }}>কোনো আইডি তথ্য নেই।</p>}
      </Panel>
      <Panel title="রেজিস্ট্রেশন বাতিল করে বের হওয়া">
        {!cancelRegOpen ? <Btn tone="red" onClick={() => setCancelRegOpen(true)}><UserX size={15} /> রেজিস্ট্রেশন বাতিল করুন</Btn> : (
          cancelStep === "email" ? (
            <form onSubmit={sendCancelOtp} style={{ display: "grid", gap: 10, maxWidth: 400 }}>
              <Field label="জিমেইল আইডি" type="email" value={cancelEmail} onChange={e => setCancelEmail(e.target.value)} required />
              <Btn type="submit" tone="red" disabled={sendingCancelOtp}>{sendingCancelOtp ? "পাঠানো হচ্ছে..." : "কোড পাঠান"}</Btn>
            </form>
          ) : (
            <form onSubmit={verifyCancelOtpAndCancelReg} style={{ display: "grid", gap: 10, maxWidth: 400 }}>
              <Field label="৬ সংখ্যার কোড" value={cancelOtp} onChange={e => setCancelOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} required />
              <Btn type="submit" tone="red" disabled={verifyingCancelOtp}>{verifyingCancelOtp ? "ভেরিফাই হচ্ছে..." : "ভেরিফাই ও বাতিল"}</Btn>
            </form>
          )
        )}
      </Panel>
    </>}

    <DetailsModal isOpen={!!selectedPostModal} title="বিস্তারিত" onClose={() => setSelectedPostModal(null)}>
      {selectedPostModal && <PostDetailsBody item={selectedPostModal.item} kind={selectedPostModal.kind} />}
    </DetailsModal>
    <ReportModal target={reportTarget} reporterId={user?.id} onClose={() => setReportTarget(null)} onSubmitted={() => { setMsg("অভিযোগ অ্যাডমিন প্যানেলে পাঠানো হয়েছে।"); setMsgErr(false); }} />
  </div>;
}

function OwnerDashboard({ user, profile, refresh, section, darkMode }) {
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
  const [reportTarget, setReportTarget] = useState(null);

  const [job, setJob] = useState({ title: "ড্রাইভার", vehicle_type: "কার", location: "", salary: "", morning_duty_time: "", night_duty_time: "", meal_option: "দুপুর লাঞ্চ", description: "" });
  const [duty, setDuty] = useState({ vehicle_type: "কার", location: "", start_location: "", destination: "চট্টগ্রাম সিটি", duty_date: "", start_time: "", end_time: "", duration_hours: "", pay: "", details: "" });
  const [offer, setOffer] = useState({ driver_id: "", title: "", vehicle_type: "কার", work_type: "daily", location: "", proposed_pay: "", details: "", start_at: "" });

  const [ownerForm, setOwnerForm] = useState({ full_name: "", phone: "", address: "" });
  const [savingOwnerProfile, setSavingOwnerProfile] = useState(false);
  const [ownerPhotoUploading, setOwnerPhotoUploading] = useState(false);
  const ownerPhotoInputRef = useRef(null);

  const [cancelRegOpen, setCancelRegOpen] = useState(false);
  const [cancelStep, setCancelStep] = useState("email");
  const [cancelEmail, setCancelEmail] = useState("");
  const [cancelOtp, setCancelOtp] = useState("");
  const [sendingCancelOtp, setSendingCancelOtp] = useState(false);
  const [verifyingCancelOtp, setVerifyingCancelOtp] = useState(false);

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
    setJobs(jobList);
    setDuties(dutyList);
    setDrivers(dedupeDrivers(p.data));
    setOffers(o.data || []);
    setNotices(n.data || []);
    setApps((allAp.data || []).filter(item => (item.listing_type === "job" && jobList.some(x => x.id === item.listing_id)) || (item.listing_type === "substitute_duty" && dutyList.some(x => x.id === item.listing_id))));
  };

  useEffect(() => {
    setCancelEmail(user?.email || "");
    setOwnerForm({ full_name: profile?.full_name || "", phone: profile?.phone || "", address: profile?.address || "" });
    load();
    const channel = supabase.channel(`owner-live-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, p => {
        if (p.eventType === "INSERT" && p.new) triggerScreenNotification(p.new.title, p.new.message);
        load();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "applications" }, () => load())
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [user.id]);

  useEffect(() => {
    if (profile) setOwnerForm({ full_name: profile.full_name || "", phone: profile.phone || "", address: profile.address || "" });
  }, [profile]);

  const handleOwnerBoxPhotoChange = async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOwnerPhotoUploading(true);
    try {
      const photo_path = await uploadFile("driver-photos", user.id, file, "owner-profile");
      await supabase.from("profiles").upsert({ id: user.id, role: "owner", full_name: ownerForm.full_name || "মালিক", phone: ownerForm.phone || null, address: ownerForm.address || null, photo_path }, { onConflict: "id" });
      setMsg("প্রোফাইল ছবি পরিবর্তন হয়েছে।"); setMsgErr(false);
      await refresh();
    } catch (e) { setMsg(e.message); setMsgErr(true); }
    finally { setOwnerPhotoUploading(false); if (ownerPhotoInputRef.current) ownerPhotoInputRef.current.value = ""; }
  };

  const handleSaveOwnerProfile = async e => {
    e.preventDefault();
    setSavingOwnerProfile(true);
    try {
      const { error } = await supabase.from("profiles").upsert({ id: user.id, role: "owner", full_name: ownerForm.full_name, phone: ownerForm.phone, address: ownerForm.address, photo_path: profile?.photo_path || null }, { onConflict: "id" });
      if (error) throw error;
      setMsg("প্রোফাইল সংরক্ষণ হয়েছে।"); setMsgErr(false);
      await refresh();
    } catch (e) { setMsg(e.message); setMsgErr(true); }
    finally { setSavingOwnerProfile(false); }
  };

  const savePost = async (type, e) => {
    e.preventDefault();
    const table = type === "jobs" ? "jobs" : "substitute_duties";
    const values = type === "jobs"
      ? { title: job.title, vehicle_type: job.vehicle_type, location: job.location, salary: job.salary ? Number(job.salary) : null, morning_duty_time: format12HourTime(job.morning_duty_time) || null, night_duty_time: format12HourTime(job.night_duty_time) || null, meal_option: job.meal_option, description: job.description || null, owner_id: user.id, status: "open" }
      : { ...duty, start_time: format12HourTime(duty.start_time) || null, end_time: format12HourTime(duty.end_time) || null, owner_id: user.id, pay: duty.pay ? Number(duty.pay) : null, duration_hours: duty.duration_hours ? Number(duty.duration_hours) : null, status: "open" };

    const res = editing ? await supabase.from(table).update(values).eq("id", editing.id) : await supabase.from(table).insert(values);
    if (res.error) { setMsg(res.error.message); setMsgErr(true); }
    else {
      if (!editing) invokeSendPush({ event: type === "jobs" ? "new_job_post" : "new_duty_post", title: "নতুন পোস্ট", message: `${values.title || values.vehicle_type} (${values.location}) পোস্ট হয়েছে।`, record: values });
      setMsg("পোস্ট সংরক্ষণ হয়েছে।"); setMsgErr(false); setEditing(null); load();
    }
  };

  const deletePost = async (type, id) => {
    if (!window.confirm("এই পোস্টটি ডিলিট করবেন?")) return;
    await supabase.from("applications").delete().eq("listing_type", type === "jobs" ? "job" : "substitute_duty").eq("listing_id", id);
    await supabase.from(type).delete().eq("id", id);
    load();
  };

  const sendOffer = async e => {
    e.preventDefault();
    const payload = { ...offer, owner_id: user.id, proposed_pay: offer.proposed_pay ? Number(offer.proposed_pay) : null, start_at: offer.start_at || null, status: "pending" };
    const { error } = await supabase.from("owner_offers").insert(payload);
    if (error) { setMsg(error.message); setMsgErr(true); }
    else {
      invokeSendPush({ event: "new_owner_offer", target_user_id: payload.driver_id, title: "নতুন কাজের অফার", message: `${payload.title} অফার পাঠানো হয়েছে।`, record: payload });
      setMsg("অফার পাঠানো হয়েছে।"); setMsgErr(false); setOffer({ ...offer, title: "", proposed_pay: "", details: "" }); load();
    }
  };

  const setAppStatus = async (id, status) => {
    const { data: upd, error } = await supabase.from("applications").update({ status }).eq("id", id).select().maybeSingle();
    if (!error && upd) {
      invokeSendPush({ event: "application_status_updated", target_user_id: upd.driver_id, title: "আবেদনের অবস্থা আপডেট", message: `আপনার আবেদন: ${status}`, record: upd });
      load();
    }
  };

  const reveal = async driverId => {
    const { data, error } = await supabase.rpc("get_driver_private_contact", { p_driver_id: driverId });
    if (error || !data?.[0]) { setMsg(error?.message || "ব্যক্তিগত তথ্য পাওয়া যায়নি।"); setMsgErr(true); return; }
    const info = data[0];
    const files = {};
    for (const key of ["cv_path", "license_path"]) {
      if (info[key]) {
        const url = await resolveStorageUrl(info[key], "driver-private");
        if (url) files[key] = url;
      }
    }
    setPrivateInfo(p => ({ ...p, [driverId]: { ...info, ...files } }));
  };

  const sendCancelOtp = async e => {
    e.preventDefault(); setSendingCancelOtp(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({ email: cancelEmail.trim().toLowerCase(), options: { shouldCreateUser: false } });
      if (error) throw error;
      setCancelStep("otp"); setMsg("কোড পাঠানো হয়েছে।"); setMsgErr(false);
    } catch (e) { setMsg(e.message); setMsgErr(true); }
    finally { setSendingCancelOtp(false); }
  };

  const verifyCancelOtpAndCancelReg = async e => {
    e.preventDefault(); setVerifyingCancelOtp(true);
    try {
      const { error: vErr } = await supabase.auth.verifyOtp({ email: cancelEmail.trim().toLowerCase(), token: cancelOtp.replace(/\D/g, ""), type: "email" });
      if (vErr) throw vErr;
      const { error: rErr } = await supabase.rpc("delete_my_owner_account");
      if (rErr) throw rErr;
      await supabase.auth.signOut(); await refresh(); navigate("/");
    } catch (e) { setMsg(e.message); setMsgErr(true); }
    finally { setVerifyingCancelOtp(false); }
  };

  const driverById = id => drivers.find(d => d.driver_id === id);

  return <div>
    <PushPromptBanner userId={user?.id} darkMode={darkMode} />
    <Notice text={msg} error={msgErr} />

    {section === "admin" && isAdminUser(user) && <AdminPanelView onRefreshAll={load} />}

    {section === "dashboard" && <>
      <Panel title="ড্যাশবোর্ড" right={<div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><Btn tone="green" onClick={() => subscribeUserToPush(user?.id, { silent: false })}><Bell size={16} /> নোটিফিকেশন চালু করুন</Btn><span style={{ color: C.muted }}>{profile?.full_name || "মালিক"}</span></div>}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {[["drivers", "ড্রাইভার খুঁজুন"], ["posts", "আমার পোস্ট"], ["jobs", "স্থায়ী চাকরি পোস্ট"], ["substitute_duties", "বদলি ডিউটি পোস্ট"], ["applications", "ড্রাইভারের আবেদন"], ["offers", "পাঠানো অফার"]].map(([v, l]) => (
            <button key={v} onClick={() => setTab(v)} style={{ padding: "9px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: tab === v ? C.navy : "#fff", color: tab === v ? "#fff" : C.navy, fontWeight: 700, cursor: "pointer" }}>{l}</button>
          ))}
        </div>
      </Panel>

      {tab === "drivers" && <Panel title="ড্রাইভার খুঁজুন">
        <div style={cardsGrid}>{drivers.map(d => <article key={d.driver_id} style={cardStyle}>
          {d.photo_path && <img src={publicPhoto(d.photo_path)} alt="ড্রাইভার" style={{ width: 82, height: 82, objectFit: "cover", borderRadius: "50%" }} />}
          <h3>{d.full_name || "নাম নেই"}</h3>
          <p>{d.experience_years || 0} বছর অভিজ্ঞতা · {d.skills || ""}</p>
          <p><MapPin size={14} /> {d.address || "ঠিকানা নেই"}</p>
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
            <Btn onClick={() => { setOffer({ ...offer, driver_id: d.driver_id }); setTab("sendoffer"); }}>অফার পাঠান</Btn>
            <Btn tone="light" onClick={() => setReportTarget({ userId: d.driver_id, role: "driver", name: d.full_name || "ড্রাইভার" })} style={{ color: C.red }}>অভিযোগ করুন</Btn>
          </div>
        </article>)}</div>
      </Panel>}

      {tab === "posts" && <Panel title="আমার পোস্ট">
        <h3>স্থায়ী চাকরি</h3>
        {jobs.map(x => <div key={x.id} style={listRow}><div><b>{x.title}</b><p style={{ margin: "4px 0" }}>{x.location} · {money(x.salary)}</p></div><div style={{ display: "flex", gap: 7 }}><Btn tone="light" onClick={() => { setEditing({ type: "jobs", id: x.id }); setJob(x); setTab("jobs"); }}>Edit</Btn><Btn tone="red" onClick={() => deletePost("jobs", x.id)}><Trash2 size={15} /> Delete</Btn></div></div>)}
        <h3>বদলি ডিউটি</h3>
        {duties.map(x => <div key={x.id} style={listRow}><div><b>{x.vehicle_type}</b><p style={{ margin: "4px 0" }}>{x.location} · {money(x.pay)}</p></div><div style={{ display: "flex", gap: 7 }}><Btn tone="light" onClick={() => { setEditing({ type: "substitute_duties", id: x.id }); setDuty(x); setTab("substitute_duties"); }}>Edit</Btn><Btn tone="red" onClick={() => deletePost("substitute_duties", x.id)}><Trash2 size={15} /> Delete</Btn></div></div>)}
      </Panel>}

      {tab === "jobs" && <Panel title={editing?.type === "jobs" ? "চাকরি সম্পাদনা" : "স্থায়ী চাকরি পোস্ট"}>
        <form onSubmit={e => savePost("jobs", e)} style={formGrid}>
          <SelectField label="পদের নাম" value={job.title} onChange={e => setJob({ ...job, title: e.target.value })} options={JOB_POSITION_OPTIONS} />
          <SelectField label="গাড়ির ধরন" value={job.vehicle_type} onChange={e => setJob({ ...job, vehicle_type: e.target.value })} options={VEHICLE_TYPE_OPTIONS} />
          <Field label="কর্মস্থল" value={job.location} onChange={e => setJob({ ...job, location: e.target.value })} required />
          <Field label="মাসিক বেতন" type="number" value={job.salary || ""} onChange={e => setJob({ ...job, salary: e.target.value })} />
          <Clock12Picker label="সকাল - ডিউটি সময়" value={job.morning_duty_time || ""} onChange={val => setJob({ ...job, morning_duty_time: val })} />
          <Clock12Picker label="রাত - ডিউটি সময়" value={job.night_duty_time || ""} onChange={val => setJob({ ...job, night_duty_time: val })} />
          <SelectField label="খাবার" value={job.meal_option} onChange={e => setJob({ ...job, meal_option: e.target.value })} options={MEAL_OPTIONS} />
          <Field label="বিস্তারিত" as="textarea" value={job.description || ""} onChange={e => setJob({ ...job, description: e.target.value })} />
          <div style={{ gridColumn: "1/-1" }}><Btn type="submit">{editing ? "সংরক্ষণ" : "চাকরি পোস্ট করুন"}</Btn></div>
        </form>
      </Panel>}

      {tab === "substitute_duties" && <Panel title={editing?.type === "substitute_duties" ? "ডিউটি সম্পাদনা" : "বদলি ডিউটি পোস্ট"}>
        <form onSubmit={e => savePost("substitute_duties", e)} style={formGrid}>
          <SelectField label="গাড়ির ধরন" value={duty.vehicle_type} onChange={e => setDuty({ ...duty, vehicle_type: e.target.value })} options={VEHICLE_TYPE_OPTIONS} />
          <Field label="এলাকা" value={duty.location} onChange={e => setDuty({ ...duty, location: e.target.value })} required />
          <Field label="শুরুর স্থান" value={duty.start_location || ""} onChange={e => setDuty({ ...duty, start_location: e.target.value })} />
          <SelectField label="গন্তব্য" value={duty.destination} onChange={e => setDuty({ ...duty, destination: e.target.value })} options={DESTINATION_OPTIONS} />
          <Field label="ডিউটির তারিখ" type="date" value={duty.duty_date || ""} onChange={e => setDuty({ ...duty, duty_date: e.target.value })} />
          <Clock12Picker label="শুরু" value={duty.start_time || ""} onChange={val => setDuty({ ...duty, start_time: val })} />
          <Clock12Picker label="শেষ" value={duty.end_time || ""} onChange={val => setDuty({ ...duty, end_time: val })} />
          <SelectField label="ঘণ্টা" value={duty.duration_hours || ""} onChange={e => setDuty({ ...duty, duration_hours: e.target.value })} options={DUTY_HOUR_OPTIONS} />
          <Field label="মোট পারিশ্রমিক" type="number" value={duty.pay || ""} onChange={e => setDuty({ ...duty, pay: e.target.value })} />
          <Field label="বিস্তারিত" as="textarea" value={duty.details || ""} onChange={e => setDuty({ ...duty, details: e.target.value })} />
          <div style={{ gridColumn: "1/-1" }}><Btn type="submit">{editing ? "সংরক্ষণ" : "ডিউটি পোস্ট করুন"}</Btn></div>
        </form>
      </Panel>}

      {tab === "sendoffer" && <Panel title="ড্রাইভারকে অফার পাঠান">
        <form onSubmit={sendOffer} style={formGrid}>
          <SelectField label="ড্রাইভার" value={offer.driver_id} onChange={e => setOffer({ ...offer, driver_id: e.target.value })} options={[{ value: "", label: "ড্রাইভার নির্বাচন করুন" }, ...drivers.map(d => ({ value: d.driver_id, label: d.full_name || d.driver_id }))]} />
          <Field label="শিরোনাম" value={offer.title} onChange={e => setOffer({ ...offer, title: e.target.value })} required />
          <Field label="কর্মস্থল" value={offer.location} onChange={e => setOffer({ ...offer, location: e.target.value })} />
          <Field label="প্রস্তাবিত বেতন" type="number" value={offer.proposed_pay || ""} onChange={e => setOffer({ ...offer, proposed_pay: e.target.value })} />
          <Field label="বিস্তারিত" as="textarea" value={offer.details} onChange={e => setOffer({ ...offer, details: e.target.value })} />
          <div style={{ gridColumn: "1/-1" }}><Btn type="submit" disabled={!offer.driver_id}>অফার পাঠান</Btn></div>
        </form>
      </Panel>}

      {tab === "applications" && <Panel title="ড্রাইভারের আবেদন">
        {apps.map(a => {
          const d = driverById(a.driver_id);
          return <div key={a.id} style={listRow}>
            <div>
              <b>{d?.full_name || "ড্রাইভার"}</b>
              <p style={{ margin: "4px 0" }}>{a.listing_type === "job" ? "স্থায়ী চাকরি" : "বদলি ডিউটি"} · অবস্থা: {a.status}</p>
              {a.status === "accepted" && <>
                <Btn tone="light" onClick={() => reveal(a.driver_id)}>ব্যক্তিগত তথ্য দেখুন</Btn>
                {privateInfo[a.driver_id] && <div style={{ background: C.pale, padding: 10, borderRadius: 9, marginTop: 8 }}>
                  <p style={{ margin: 0 }}>নাম: {privateInfo[a.driver_id].full_name} · ফোন: {privateInfo[a.driver_id].phone}</p>
                  {privateInfo[a.driver_id].cv_path && <p style={{ margin: "4px 0 0" }}><a href={privateInfo[a.driver_id].cv_path} target="_blank" rel="noreferrer">CV খুলুন</a></p>}
                  {privateInfo[a.driver_id].license_path && <p style={{ margin: "4px 0 0" }}><a href={privateInfo[a.driver_id].license_path} target="_blank" rel="noreferrer">লাইসেন্স খুলুন</a></p>}
                </div>}
              </>}
            </div>
            <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
              {a.status === "pending" && <><Btn onClick={() => setAppStatus(a.id, "accepted")}>গ্রহণ</Btn><Btn tone="red" onClick={() => setAppStatus(a.id, "rejected")}>প্রত্যাখ্যান</Btn></>}
              <Btn tone="light" onClick={() => setReportTarget({ userId: a.driver_id, role: "driver", name: d?.full_name || "ড্রাইভার" })} style={{ color: C.red }}>অভিযোগ করুন</Btn>
            </div>
          </div>;
        })}
      </Panel>}

      {tab === "offers" && <Panel title="পাঠানো অফার">
        {offers.map(o => <div key={o.id} style={listRow}><div><b>{o.title}</b><p style={{ margin: "4px 0" }}>{money(o.proposed_pay)} · {o.status}</p></div></div>)}
      </Panel>}
    </>}

    {section === "profile" && <>
      <h1>আমার প্রোফাইল</h1>
      <div style={{ marginBottom: 14, display: "grid", gap: 8, width: "fit-content" }}>
        {profile?.photo_path ? <img src={publicPhoto(profile.photo_path)} alt="ছবি" style={{ width: 92, height: 108, objectFit: "cover", borderRadius: 6 }} /> : <div style={{ width: 92, height: 108, background: "#fff", border: `1px solid ${C.border}`, display: "grid", placeItems: "center", color: C.muted }}>ছবি নেই</div>}
        <input ref={ownerPhotoInputRef} type="file" accept="image/*" onChange={handleOwnerBoxPhotoChange} style={{ display: "none" }} />
        <Btn tone="light" disabled={ownerPhotoUploading} onClick={() => ownerPhotoInputRef.current?.click()}><Camera size={14} /> {ownerPhotoUploading ? "বদলানো হচ্ছে..." : "ছবি পরিবর্তন"}</Btn>
      </div>
      <form onSubmit={handleSaveOwnerProfile}>
        <Panel title="মালিকের প্রোফাইল তথ্য">
          <div style={formGrid}>
            <Field label="পূর্ণ নাম" value={ownerForm.full_name} onChange={e => setOwnerForm(f => ({ ...f, full_name: e.target.value }))} required />
            <Field label="মোবাইল নম্বর" value={ownerForm.phone} onChange={e => setOwnerForm(f => ({ ...f, phone: e.target.value }))} />
            <Field label="ঠিকানা" value={ownerForm.address} onChange={e => setOwnerForm(f => ({ ...f, address: e.target.value }))} />
          </div>
          <div style={{ marginTop: 16 }}><Btn type="submit" disabled={savingOwnerProfile}>{savingOwnerProfile ? "সংরক্ষণ হচ্ছে..." : "প্রোফাইল সংরক্ষণ করুন"}</Btn></div>
        </Panel>
      </form>
      <Panel title="রেজিস্ট্রেশন বাতিল করে বের হওয়া">
        {!cancelRegOpen ? <Btn tone="red" onClick={() => setCancelRegOpen(true)}><UserX size={15} /> রেজিস্ট্রেশন বাতিল করুন</Btn> : (
          cancelStep === "email" ? (
            <form onSubmit={sendCancelOtp} style={{ display: "grid", gap: 10, maxWidth: 400 }}>
              <Field label="জিমেইল আইডি" type="email" value={cancelEmail} onChange={e => setCancelEmail(e.target.value)} required />
              <Btn type="submit" tone="red" disabled={sendingCancelOtp}>{sendingCancelOtp ? "পাঠানো হচ্ছে..." : "কোড পাঠান"}</Btn>
            </form>
          ) : (
            <form onSubmit={verifyCancelOtpAndCancelReg} style={{ display: "grid", gap: 10, maxWidth: 400 }}>
              <Field label="৬ সংখ্যার কোড" value={cancelOtp} onChange={e => setCancelOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} required />
              <Btn type="submit" tone="red" disabled={verifyingCancelOtp}>{verifyingCancelOtp ? "ভেরিফাই হচ্ছে..." : "ভেরিফাই ও বাতিল"}</Btn>
            </form>
          )
        )}
      </Panel>
    </>}

    {section === "notifications" && <Panel title="নোটিফিকেশন">
      {notices.length ? notices.map(n => <div key={n.id} style={listRow}><div><b>{n.title}</b><p style={{ margin: "4px 0 0" }}>{n.message}</p></div></div>) : "নতুন নোটিফিকেশন নেই।"}
    </Panel>}

    <ReportModal target={reportTarget} reporterId={user?.id} onClose={() => setReportTarget(null)} onSubmitted={() => { setMsg("অভিযোগ অ্যাডমিন প্যানেলে পাঠানো হয়েছে।"); setMsgErr(false); }} />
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
    if (u && !isAdminUser(u)) {
      const banMsg = await checkModerationBlockForUser(u.id);
      if (banMsg) {
        await supabase.auth.signOut();
        setUser(null); setProfile(null);
        return;
      }
    }
    setUser(u || null);
    if (u) {
      const { data: p } = await supabase.from("profiles").select("*").eq("id", u.id).maybeSingle();
      setProfile(p || { id: u.id, role: u.user_metadata?.role, full_name: u.user_metadata?.full_name, phone: u.user_metadata?.phone });
    } else setProfile(null);
  };

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      const u = data.session?.user || null;
      if (u && !isAdminUser(u)) {
        const banMsg = await checkModerationBlockForUser(u.id);
        if (banMsg) {
          await supabase.auth.signOut();
          if (mounted) { setUser(null); setProfile(null); setLoading(false); }
          return;
        }
      }
      setUser(u);
      if (u) {
        const { data: p } = await supabase.from("profiles").select("*").eq("id", u.id).maybeSingle();
        if (mounted) setProfile(p || { id: u.id, role: u.user_metadata?.role, full_name: u.user_metadata?.full_name, phone: u.user_metadata?.phone });
      }
      if (mounted) setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") { setUser(null); setProfile(null); }
      else if (session?.user) { setUser(session.user); Promise.resolve().then(() => refresh()); }
    });

    return () => { mounted = false; subscription.unsubscribe(); };
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null); setProfile(null);
    setDriverSection("dashboard"); setOwnerSection("dashboard");
    navigate("/");
  };

  if (loading) return <div style={{ padding: 30, textAlign: "center" }}>লোড হচ্ছে...</div>;

  const activeRole = profile?.role || user?.user_metadata?.role || "driver";

  return <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: darkMode ? "#061121" : "#062C58", color: darkMode ? "#E6F1FF" : C.navy, fontFamily: "'Hind Siliguri',Arial,sans-serif" }}>
    <Header user={user} role={profile?.role} driverSection={driverSection} setDriverSection={setDriverSection} ownerSection={ownerSection} setOwnerSection={setOwnerSection} onOpenDrawer={() => setDrawerOpen(true)} language={language} darkMode={darkMode} />
    <SideDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} user={user} role={profile?.role} signOut={signOut} driverSection={driverSection} setDriverSection={setDriverSection} ownerSection={ownerSection} setOwnerSection={setOwnerSection} language={language} setLanguage={setLanguage} darkMode={darkMode} setDarkMode={setDarkMode} />
    <main style={{ flex: "1 0 auto", background: darkMode ? "#0B192C" : C.bg }}>
      <Routes>
        <Route path="/" element={<Home user={user} />} />
        <Route path="/drivers" element={<DriverSearch user={user} />} />
        <Route path="/jobs" element={<ListingPage kind="jobs" user={user} />} />
        <Route path="/duties" element={<ListingPage kind="duties" user={user} />} />
        <Route path="/guest-job" element={<GuestJobPost user={user} />} />
        <Route path="/login" element={<Auth mode="login" refresh={refresh} />} />
        <Route path="/register" element={<Auth mode="register" refresh={refresh} />} />
        <Route path="/dashboard" element={
          user ? <div style={mainStyle}>
            {activeRole === "owner"
              ? <OwnerDashboard user={user} profile={profile} refresh={refresh} section={ownerSection} darkMode={darkMode} />
              : <DriverDashboard user={user} profile={profile} refresh={refresh} section={driverSection} darkMode={darkMode} />}
          </div> : <Auth mode="login" refresh={refresh} />
        } />
        <Route path="*" element={<Home user={user} />} />
      </Routes>
    </main>
    <Footer />
  </div>;
}

const mainStyle = { maxWidth: 1120, margin: "auto", padding: "24px 16px" };
const cardsGrid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(250px,1fr))", gap: 14 };
const cardStyle = { background: "#fff", border: `1px solid ${C.border}`, borderRadius: 13, padding: 16, display: "grid", gap: 8, alignContent: "start" };
const formGrid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 12 };
const listRow = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: `1px solid ${C.border}`, flexWrap: "wrap" };

export default App;
