/* =========================================================
   Net Go — نظام إدارة الزبائن والخطوط
   كل البيانات تتحفظ في المتصفح (localStorage)
   ========================================================= */
"use strict";

const KEY_CUSTOMERS = "customers";
const KEY_PROBLEMS = "customerProblems";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ---------------- تخزين ---------------- */

function loadList(key) {
    try {
        const value = JSON.parse(localStorage.getItem(key));
        return Array.isArray(value) ? value : [];
    } catch {
        return [];
    }
}

let customers = loadList(KEY_CUSTOMERS);
let problems = loadList(KEY_PROBLEMS);

function saveCustomers() {
    localStorage.setItem(KEY_CUSTOMERS, JSON.stringify(customers));
}

function saveProblems() {
    localStorage.setItem(KEY_PROBLEMS, JSON.stringify(problems));
}

/* ---------------- أدوات مساعدة ---------------- */

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, ch => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
}

// تحويل الأرقام العربية/الفارسية لإنجليزية وحذف المسافات والرموز
function normalizePhone(value) {
    return String(value ?? "")
        .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
        .replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
        .replace(/[^\d]/g, "");
}

function isValidPhone(phone) {
    return /^\d{7,15}$/.test(phone);
}

// توحيد الاسم للمقارنة: أ/إ/آ = ا ، ة = ه ، ى = ي ، بدون تشكيل
function normalizeName(value) {
    return String(value ?? "")
        .trim()
        .replace(/\s+/g, " ")
        .replace(/[ً-ْـ]/g, "")
        .replace(/[أإآ]/g, "ا")
        .replace(/ة/g, "ه")
        .replace(/ى/g, "ي")
        .toLowerCase();
}

function cleanName(value) {
    return String(value ?? "").trim().replace(/\s+/g, " ");
}

function newId() {
    return Date.now() + Math.floor(Math.random() * 1000);
}

function formatDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (isNaN(date)) return String(value);
    return date.toLocaleString("ar-LY", {
        year: "numeric", month: "short", day: "numeric",
        hour: "2-digit", minute: "2-digit"
    });
}

function getParam(name) {
    return new URLSearchParams(location.search).get(name);
}

/* ---------------- ترحيل البيانات القديمة ---------------- */

function monthKeyNow() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}

(function migrate() {
    let changedC = false;
    let changedP = false;
    const usedIds = new Set();

    customers.forEach((c, i) => {
        if (!c.id || usedIds.has(c.id)) { c.id = Date.now() + i; changedC = true; }
        usedIds.add(c.id);
        if (!Array.isArray(c.phones)) { c.phones = []; changedC = true; }
        const cleaned = [...new Set(c.phones.map(normalizePhone).filter(Boolean))];
        if (cleaned.join() !== c.phones.join()) { c.phones = cleaned; changedC = true; }
        if (!c.createdAt) { c.createdAt = typeof c.id === "number" ? c.id : Date.now(); changedC = true; }
        // الأرقام القديمة اللي ما عندهاش سجل تجديد تحسب مجددة الشهر هذا (عشان ما تنمسحش فجأة)
        if (!c.renewals || typeof c.renewals !== "object") { c.renewals = {}; changedC = true; }
        c.phones.forEach(phone => {
            if (!c.renewals[phone]) { c.renewals[phone] = monthKeyNow(); changedC = true; }
        });
    });

    // حذف أي زبون بدون أرقام (حسب القاعدة: الزبون لازم يكون عنده رقم)
    const before = customers.length;
    customers = customers.filter(c => c.phones.length > 0);
    if (customers.length !== before) changedC = true;

    problems.forEach(p => {
        if (!p.id) { p.id = newId(); changedP = true; }
        if (!p.status) { p.status = "open"; changedP = true; }
        if (p.description === undefined) { p.description = p.notes || ""; changedP = true; }
        if (!p.createdAt) { p.createdAt = p.id; changedP = true; }
    });

    if (changedC) saveCustomers();
    if (changedP) saveProblems();
})();

/* ---------------- استعلامات ---------------- */

function getCustomer(id) {
    return customers.find(c => String(c.id) === String(id));
}

function findByName(name, exceptId = null) {
    const n = normalizeName(name);
    return customers.find(c => normalizeName(c.name) === n && String(c.id) !== String(exceptId));
}

function findByPhone(phone, exceptId = null) {
    const p = normalizePhone(phone);
    return customers.find(c => c.phones.includes(p) && String(c.id) !== String(exceptId));
}

function totalLines() {
    return customers.reduce((sum, c) => sum + c.phones.length, 0);
}

function problemsOf(customerId) {
    return problems.filter(p => String(p.customerId) === String(customerId));
}

function openProblemsCount() {
    return problems.filter(p => p.status !== "solved").length;
}

/* =========================================================
   نظام تجديد الشرائح
   ---------------------------------------------------------
   الفكرة: كل زبون عنده "دفتر تجديد" اسمه renewals
   فيه لكل رقم آخر شهر تجدد فيه، مثلاً:
       renewals = { "0101234567": "2026-12" }
   لو الشهر المسجل مش هو الشهر الحالي → الشريحة تحتاج تجديد.
   لو جا يوم الحذف ولسه ما تجددتش → تنمسح أوتوماتيك.
   ========================================================= */

// قواعد الحذف: بداية الرقم → يوم الحذف في الشهر
// (تبي تزيد قاعدة جديدة؟ زيد سطر هنا بس)
const RENEWAL_RULES = [
    { prefixes: ["010", "011"], deleteDay: 15 },
    { prefixes: ["012"], deleteDay: 30 }
];

// نظام التجديد يبدا يخدم من الشهر هذا (قبله: ما فيش زر تجديد ولا حذف)
const RENEWAL_START_MONTH = "2027-01";

// مفتاح الشهر الحالي بصيغة "2026-12"
function monthKey(date = new Date()) {
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
}

// هل النظام بدا؟ (المقارنة بين "2026-12" و "2027-01" تخدم كنص لأن الصيغة ثابتة)
function renewalActive(date = new Date()) {
    return monthKey(date) >= RENEWAL_START_MONTH;
}

// نلقوا القاعدة اللي تنطبق على الرقم (أو null لو ما فيش)
function getRenewalRule(phone) {
    return RENEWAL_RULES.find(rule => rule.prefixes.some(prefix => phone.startsWith(prefix))) || null;
}

// يوم الحذف في الشهر الحالي. فبراير ما فيهش يوم 30، فناخذو آخر يوم فيه
function deleteDayThisMonth(phone, today = new Date()) {
    const rule = getRenewalRule(phone);
    if (!rule) return null;
    const lastDayOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    return Math.min(rule.deleteDay, lastDayOfMonth);
}

function isRenewed(customer, phone) {
    if (!renewalActive()) return true; // قبل بداية النظام كل الشرائح تحسب مجددة
    return (customer.renewals || {})[phone] === monthKey();
}

function markRenewed(customer, phone) {
    if (!customer.renewals) customer.renewals = {};
    customer.renewals[phone] = monthKey();
}

// كل الشرائح اللي محتاجة تجديد الشهر هذا (مرتبة: الأقرب للحذف أول)
function phonesNeedingRenewal() {
    const list = [];
    customers.forEach(c => c.phones.forEach(phone => {
        if (!isRenewed(c, phone)) list.push({ customer: c, phone, deleteDay: deleteDayThisMonth(phone) });
    }));
    return list.sort((a, b) => (a.deleteDay ?? 99) - (b.deleteDay ?? 99));
}

// زر التجديد أو علامة "مجددة" قدام كل شريحة
function renewalBadge(customer, phone) {
    if (isRenewed(customer, phone)) {
        return `<span class="renew-ok" title="مجددة لشهر ${monthKey()}"><i class="fa-solid fa-circle-check"></i> مجددة</span>`;
    }
    const day = deleteDayThisMonth(phone);
    const left = day ? day - new Date().getDate() : null;
    const warn = day
        ? `<small class="renew-warn ${left <= 3 ? "urgent" : ""}">${left <= 0 ? "تنمسح اليوم" : `تنمسح يوم ${day}`}</small>`
        : "";
    return `<button type="button" class="renew-btn" data-renew="${escapeHtml(phone)}" data-id="${customer.id}">
                <i class="fa-solid fa-rotate"></i> تجديد</button>${warn}`;
}

// لما يضغط زر التجديد
function renewPhone(customerId, phone) {
    const c = getCustomer(customerId);
    if (!c || !c.phones.includes(phone)) return false;
    markRenewed(c, phone);
    saveCustomers();
    toast(`تم تجديد الشريحة ${phone} لهذا الشهر`);
    return true;
}

/*
  الحذف الأوتوماتيكي: يشتغل كل ما يتفتح الموقع.
  - الشريحة اللي ما تجددتش وجا يوم حذفها → تنمسح (مع مشاكلها)
  - لو كانت الشريحة الوحيدة للزبون → الزبون كله ينمسح
  ملاحظة: نستعملو نفس منطق deletePhone/deleteCustomer لكن بدون رسالة تأكيد
*/
function runAutoDelete(today = new Date()) {
    if (!renewalActive(today)) return null; // النظام لسه ما بداش
    const day = today.getDate();
    const removedPhones = [];
    const removedCustomers = [];

    customers.forEach(c => {
        const expired = c.phones.filter(phone => {
            const deleteDay = deleteDayThisMonth(phone, today);
            return deleteDay && day >= deleteDay && !isRenewed(c, phone);
        });
        if (!expired.length) return;

        c.phones = c.phones.filter(phone => !expired.includes(phone));
        expired.forEach(phone => {
            if (c.renewals) delete c.renewals[phone];
            removedPhones.push(phone);
        });
        problems = problems.filter(p => !(String(p.customerId) === String(c.id) && expired.includes(p.phone)));
        if (c.phones.length === 0) removedCustomers.push(c);
    });

    if (!removedPhones.length) return null;

    const goneIds = removedCustomers.map(c => String(c.id));
    customers = customers.filter(c => !goneIds.includes(String(c.id)));
    problems = problems.filter(p => !goneIds.includes(String(p.customerId)));
    saveCustomers();
    saveProblems();
    return { phones: removedPhones, customers: removedCustomers.map(c => c.name) };
}

/*
  البحث المرن:
  - بالاسم: أي اسم فيه الكلمة (محمد يطلع كل محمد)
  - بالرقم: أي رقم فيه الأرقام المكتوبة (092 يطلع كل رقم فيه 092)
  - الأرقام اللي تبدا بنفس البداية تطلع أول (010 ، 011 ، 012 ...)
*/
function searchCustomers(query) {
    const raw = String(query ?? "").trim();
    if (!raw) return [];

    const nameQ = normalizeName(raw);
    const digitQ = normalizePhone(raw);
    const isDigits = digitQ.length > 0 && /^[\d٠-٩۰-۹\s\-+]+$/.test(raw);

    const results = [];

    customers.forEach(c => {
        let score = 0;
        let matchedPhones = [];

        if (isDigits) {
            matchedPhones = c.phones.filter(p => p.includes(digitQ));
            if (matchedPhones.some(p => p.startsWith(digitQ))) score = 3;
            else if (matchedPhones.length) score = 2;
        }

        const n = normalizeName(c.name);
        if (!isDigits && n.includes(nameQ)) {
            score = n.startsWith(nameQ) || n.split(" ").some(w => w.startsWith(nameQ)) ? 3 : 2;
        }

        if (score > 0) {
            // ترتيب الأرقام: اللي تبدا بالبحث أول
            const sortedPhones = [...c.phones].sort((a, b) => {
                const rank = p => (isDigits && p.startsWith(digitQ)) ? 0 : (isDigits && p.includes(digitQ)) ? 1 : 2;
                return rank(a) - rank(b);
            });
            results.push({ customer: c, score, matchedPhones, sortedPhones, isDigits, digitQ, nameQ });
        }
    });

    results.sort((a, b) => b.score - a.score || a.customer.name.localeCompare(b.customer.name, "ar"));
    return results;
}

// تلوين الجزء المطابق
function highlight(text, query) {
    const safe = String(text ?? "");
    if (!query) return escapeHtml(safe);
    const idx = safe.toLowerCase().indexOf(String(query).toLowerCase());
    if (idx === -1) {
        // مطابقة بعد التوحيد (مثلاً أحمد / احمد)
        const n = normalizeName(safe);
        const q = normalizeName(query);
        const j = n.indexOf(q);
        if (j === -1 || n.length !== safe.length) return escapeHtml(safe);
        return escapeHtml(safe.slice(0, j)) + "<mark>" + escapeHtml(safe.slice(j, j + q.length)) + "</mark>" + escapeHtml(safe.slice(j + q.length));
    }
    return escapeHtml(safe.slice(0, idx)) + "<mark>" + escapeHtml(safe.slice(idx, idx + query.length)) + "</mark>" + escapeHtml(safe.slice(idx + query.length));
}

/* ---------------- رسائل وتأكيد ---------------- */

function toast(message, type = "success") {
    let box = $("#toasts");
    if (!box) {
        box = document.createElement("div");
        box.id = "toasts";
        box.setAttribute("aria-live", "polite");
        document.body.appendChild(box);
    }
    const icons = { success: "fa-circle-check", error: "fa-circle-xmark", info: "fa-circle-info", warning: "fa-triangle-exclamation" };
    const el = document.createElement("div");
    el.className = `toast toast-${type}`;
    el.innerHTML = `<i class="fa-solid ${icons[type] || icons.info}"></i><span>${escapeHtml(message)}</span>`;
    box.appendChild(el);
    requestAnimationFrame(() => el.classList.add("show"));
    setTimeout(() => {
        el.classList.remove("show");
        setTimeout(() => el.remove(), 300);
    }, type === "error" ? 4500 : 3000);
}

function confirmDialog({ title = "تأكيد", message = "", okText = "تأكيد", cancelText = "إلغاء", danger = false } = {}) {
    return new Promise(resolve => {
        const overlay = document.createElement("div");
        overlay.className = "modal-overlay";
        overlay.innerHTML = `
            <div class="modal" role="dialog" aria-modal="true">
                <div class="modal-icon ${danger ? "danger" : ""}">
                    <i class="fa-solid ${danger ? "fa-trash-can" : "fa-circle-question"}"></i>
                </div>
                <h3>${escapeHtml(title)}</h3>
                <p>${message}</p>
                <div class="modal-actions">
                    <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"}" data-ok>${escapeHtml(okText)}</button>
                    <button type="button" class="btn btn-light" data-cancel>${escapeHtml(cancelText)}</button>
                </div>
            </div>`;
        document.body.appendChild(overlay);
        requestAnimationFrame(() => overlay.classList.add("show"));

        const close = result => {
            overlay.classList.remove("show");
            document.removeEventListener("keydown", onKey);
            setTimeout(() => overlay.remove(), 200);
            resolve(result);
        };
        const onKey = e => {
            if (e.key === "Escape") close(false);
            if (e.key === "Enter") close(true);
        };
        document.addEventListener("keydown", onKey);
        overlay.addEventListener("click", e => { if (e.target === overlay) close(false); });
        $("[data-ok]", overlay).addEventListener("click", () => close(true));
        $("[data-cancel]", overlay).addEventListener("click", () => close(false));
        $("[data-ok]", overlay).focus();
    });
}

function copyPhone(phone) {
    const done = () => toast(`تم نسخ الرقم ${phone}`, "info");
    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(phone).then(done).catch(() => fallbackCopy(phone, done));
    } else {
        fallbackCopy(phone, done);
    }
}

function fallbackCopy(text, done) {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try { document.execCommand("copy"); done(); } catch { toast("ما قدرناش ننسخ الرقم", "error"); }
    area.remove();
}

/* ---------------- قواعد الحذف ---------------- */

// حذف زبون: تنمسح كل بياناته (أرقامه ومشاكله)
async function deleteCustomer(id, { skipConfirm = false } = {}) {
    const c = getCustomer(id);
    if (!c) return false;
    const pCount = problemsOf(c.id).length;

    if (!skipConfirm) {
        const ok = await confirmDialog({
            title: "حذف الزبون",
            message: `حيتم حذف الزبون <b>${escapeHtml(c.name)}</b> وكل بياناته:<br>
                ${c.phones.length} ${c.phones.length === 1 ? "خط" : "خطوط"}${pCount ? ` و ${pCount} ${pCount === 1 ? "مشكلة" : "مشاكل"}` : ""}.`,
            okText: "حذف نهائي",
            danger: true
        });
        if (!ok) return false;
    }

    customers = customers.filter(x => x.id !== c.id);
    problems = problems.filter(p => String(p.customerId) !== String(c.id));
    saveCustomers();
    saveProblems();
    toast(`تم حذف الزبون ${c.name}`);
    return true;
}

/*
  حذف رقم:
  - لو الزبون عنده أكثر من رقم → ينمسح الرقم بس
  - لو هذا رقمه الوحيد → ينمسح الزبون بالكامل
  يرجع: "phone" أو "customer" أو false
*/
async function deletePhone(customerId, phone) {
    const c = getCustomer(customerId);
    if (!c || !c.phones.includes(phone)) return false;

    if (c.phones.length === 1) {
        const ok = await confirmDialog({
            title: "هذا الرقم الوحيد للزبون",
            message: `الرقم <b dir="ltr">${escapeHtml(phone)}</b> هو الخط الوحيد للزبون <b>${escapeHtml(c.name)}</b>.<br>
                حذفه حيمسح الزبون بالكامل من النظام.`,
            okText: "حذف الرقم والزبون",
            danger: true
        });
        if (!ok) return false;
        await deleteCustomer(c.id, { skipConfirm: true });
        return "customer";
    }

    const linked = problems.filter(p => String(p.customerId) === String(c.id) && p.phone === phone).length;
    const ok = await confirmDialog({
        title: "حذف رقم",
        message: `حذف الرقم <b dir="ltr">${escapeHtml(phone)}</b> من الزبون <b>${escapeHtml(c.name)}</b>؟
            ${linked ? `<br>وحتنحذف ${linked} ${linked === 1 ? "مشكلة مسجلة" : "مشاكل مسجلة"} على الرقم هذا.` : ""}`,
        okText: "حذف الرقم",
        danger: true
    });
    if (!ok) return false;

    c.phones = c.phones.filter(p => p !== phone);
    if (c.renewals) delete c.renewals[phone];
    problems = problems.filter(p => !(String(p.customerId) === String(c.id) && p.phone === phone));
    saveCustomers();
    saveProblems();
    toast(`تم حذف الرقم ${phone}`);
    return "phone";
}

/* ---------------- مكوّن اختيار زبون (بحث تلقائي) ---------------- */

function customerPicker(input, onPick) {
    const wrap = input.closest(".picker");
    const list = document.createElement("ul");
    list.className = "picker-list";
    wrap.appendChild(list);
    let items = [];
    let active = -1;

    const render = () => {
        const q = input.value.trim();
        items = q ? searchCustomers(q).slice(0, 8) : [];
        active = -1;
        if (!q) { list.classList.remove("open"); list.innerHTML = ""; return; }
        if (!items.length) {
            list.innerHTML = `<li class="picker-empty">ما فيش زبون بهذا الاسم أو الرقم</li>`;
        } else {
            list.innerHTML = items.map((r, i) => `
                <li data-i="${i}">
                    <span class="picker-name">${r.isDigits ? escapeHtml(r.customer.name) : highlight(r.customer.name, input.value.trim())}</span>
                    <span class="picker-phone" dir="ltr">${r.isDigits ? highlight(r.sortedPhones[0], r.digitQ) : escapeHtml(r.customer.phones[0])}${r.customer.phones.length > 1 ? ` <small>+${r.customer.phones.length - 1}</small>` : ""}</span>
                </li>`).join("");
        }
        list.classList.add("open");
    };

    const pick = i => {
        const r = items[i];
        if (!r) return;
        list.classList.remove("open");
        onPick(r.customer, r);
    };

    input.addEventListener("input", render);
    input.addEventListener("focus", render);
    input.addEventListener("keydown", e => {
        const lis = $$("li[data-i]", list);
        if (!lis.length) return;
        if (e.key === "ArrowDown") { active = (active + 1) % lis.length; e.preventDefault(); }
        else if (e.key === "ArrowUp") { active = (active - 1 + lis.length) % lis.length; e.preventDefault(); }
        else if (e.key === "Enter") { e.preventDefault(); pick(active === -1 ? 0 : active); return; }
        else if (e.key === "Escape") { list.classList.remove("open"); return; }
        else return;
        lis.forEach((li, i) => li.classList.toggle("active", i === active));
    });
    list.addEventListener("mousedown", e => {
        const li = e.target.closest("li[data-i]");
        if (li) { e.preventDefault(); pick(Number(li.dataset.i)); }
    });
    document.addEventListener("click", e => {
        if (!wrap.contains(e.target)) list.classList.remove("open");
    });
}

/* ---------------- الهيدر والقائمة ---------------- */

function initLayout() {
    const page = document.body.dataset.page;
    $$(".main-nav a").forEach(a => {
        if (a.dataset.page === page) a.classList.add("active");
    });

    const btn = $("#menuBtn");
    const nav = $("#mainNav");
    if (btn && nav) {
        btn.addEventListener("click", () => {
            const open = nav.classList.toggle("open");
            btn.setAttribute("aria-expanded", open);
            btn.innerHTML = open ? '<i class="fa-solid fa-xmark"></i>' : '<i class="fa-solid fa-bars"></i>';
        });
    }

    const openBadge = $("#navProblemsBadge");
    if (openBadge) {
        const n = openProblemsCount();
        openBadge.textContent = n;
        openBadge.hidden = n === 0;
    }

    const year = $("#year");
    if (year) year.textContent = new Date().getFullYear();
}

/* =========================================================
   الصفحة الرئيسية
   ========================================================= */

function initHome() {
    window.refreshPage = initHome;
    $("#customerCount").textContent = customers.length;
    $("#lineCount").textContent = totalLines();
    $("#openProblemCount").textContent = openProblemsCount();
    const last = [...customers].sort((a, b) => b.createdAt - a.createdAt)[0];
    $("#lastCustomer").textContent = last ? last.name : "لا يوجد";

    const quick = $("#quickSearch");
    $("#quickSearchForm").addEventListener("submit", e => {
        e.preventDefault();
        location.href = "search.html?q=" + encodeURIComponent(quick.value.trim());
    });

    // الشرائح اللي تحتاج تجديد الشهر هذا
    const due = phonesNeedingRenewal();
    $("#dueStat").textContent = due.length;
    const renewBox = $("#renewList");
    if (!due.length) {
        renewBox.innerHTML = `<div class="empty small"><i class="fa-solid fa-circle-check"></i> كل الشرائح مجددة للشهر هذا</div>`;
    } else {
        renewBox.innerHTML = due.slice(0, 8).map(d => `
            <div class="mini-row">
                <span class="avatar">${escapeHtml(d.customer.name.charAt(0))}</span>
                <span class="mini-main"><b>${escapeHtml(d.customer.name)}</b> <span class="muted" dir="ltr">${escapeHtml(d.phone)}</span></span>
                <span class="renew-slot">${renewalBadge(d.customer, d.phone)}</span>
            </div>`).join("")
            + (due.length > 8 ? `<a class="panel-link" style="display:block;text-align:center;margin-top:8px" href="customers.html?due=1">عرض الكل (${due.length})</a>` : "");
    }

    // آخر المشاكل المفتوحة
    const box = $("#recentProblems");
    const open = problems.filter(p => p.status !== "solved").sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
    if (!open.length) {
        box.innerHTML = `<div class="empty small"><i class="fa-regular fa-face-smile"></i> ما فيش مشاكل مفتوحة حالياً</div>`;
    } else {
        box.innerHTML = open.map(p => {
            const c = getCustomer(p.customerId);
            return `<a class="mini-row" href="problems.html?customer=${encodeURIComponent(p.customerId)}">
                <span class="dot open"></span>
                <span class="mini-main"><b>${escapeHtml(p.type || "مشكلة")}</b> — ${escapeHtml(c ? c.name : p.customerName)}</span>
                <span class="mini-sub" dir="ltr">${escapeHtml(p.phone || "")}</span>
            </a>`;
        }).join("");
    }

    // آخر الزبائن
    const cBox = $("#recentCustomers");
    const recent = [...customers].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
    if (!recent.length) {
        cBox.innerHTML = `<div class="empty small">ما فيش زبائن لسه. <a href="add.html">ضيف أول زبون</a></div>`;
    } else {
        cBox.innerHTML = recent.map(c => `
            <a class="mini-row" href="edit.html?id=${encodeURIComponent(c.id)}">
                <span class="avatar">${escapeHtml(c.name.charAt(0))}</span>
                <span class="mini-main"><b>${escapeHtml(c.name)}</b></span>
                <span class="mini-sub">${c.phones.length} ${c.phones.length === 1 ? "خط" : "خطوط"}</span>
            </a>`).join("");
    }
}

/* =========================================================
   إضافة زبون
   ========================================================= */

function phoneRow(value = "", removable = true) {
    const div = document.createElement("div");
    div.className = "phone-row";
    div.innerHTML = `
        <span class="phone-icon"><i class="fa-solid fa-sim-card"></i></span>
        <input type="tel" inputmode="numeric" class="phone-input" dir="ltr" placeholder="09xxxxxxxx" value="${escapeHtml(value)}">
        ${removable ? `<button type="button" class="icon-btn danger remove-row" title="حذف الخانة"><i class="fa-solid fa-xmark"></i></button>` : ""}`;
    return div;
}

function readPhones(container) {
    return $$(".phone-input", container).map(i => normalizePhone(i.value)).filter(Boolean);
}

// التحقق من الأرقام: الصيغة + التكرار + أرقام زبائن ثانيين
function validatePhones(phones, exceptId = null) {
    if (!phones.length) return "أضف رقم خط واحد على الأقل";
    const bad = phones.find(p => !isValidPhone(p));
    if (bad) return `الرقم ${bad} مش صحيح (لازم يكون من 7 لـ 15 رقم)`;
    const dup = phones.find((p, i) => phones.indexOf(p) !== i);
    if (dup) return `الرقم ${dup} مكتوب أكثر من مرة`;
    for (const p of phones) {
        const owner = findByPhone(p, exceptId);
        if (owner) return `الرقم ${p} مسجل باسم الزبون «${owner.name}»`;
    }
    return null;
}

function initAdd() {
    const form = $("#customerForm");
    const nameInput = $("#customerName");
    const container = $("#phoneContainer");
    const notice = $("#nameNotice");

    container.appendChild(phoneRow("", false));

    $("#addPhone").addEventListener("click", () => {
        const row = phoneRow();
        container.appendChild(row);
        $(".phone-input", row).focus();
    });

    container.addEventListener("click", e => {
        const btn = e.target.closest(".remove-row");
        if (btn) btn.closest(".phone-row").remove();
    });

    // تنبيه مباشر لو الاسم موجود
    const checkName = () => {
        const existing = findByName(nameInput.value);
        if (!existing || !nameInput.value.trim()) {
            notice.hidden = true;
            nameInput.classList.remove("is-warning");
            return null;
        }
        nameInput.classList.add("is-warning");
        notice.hidden = false;
        notice.innerHTML = `
            <i class="fa-solid fa-triangle-exclamation"></i>
            <div>
                <b>هذا الاسم مضاف بالفعل.</b>
                الزبون «${escapeHtml(existing.name)}» مسجل عنده
                ${existing.phones.length} ${existing.phones.length === 1 ? "خط" : "خطوط"}:
                <span dir="ltr">${existing.phones.map(escapeHtml).join(" ، ")}</span>.
                <br>لا يمكن إضافته كزبون جديد، يمكنك إضافة رقم الخط فقط.
                <div class="notice-actions">
                    <button type="button" class="btn btn-primary btn-sm" id="addToExisting">
                        <i class="fa-solid fa-plus"></i> إضافة الأرقام لـ ${escapeHtml(existing.name)}
                    </button>
                    <a class="btn btn-light btn-sm" href="edit.html?id=${encodeURIComponent(existing.id)}">فتح بياناته</a>
                </div>
            </div>`;
        $("#addToExisting").addEventListener("click", () => addPhonesToExisting(existing));
        return existing;
    };

    nameInput.addEventListener("input", checkName);

    const addPhonesToExisting = existing => {
        const phones = readPhones(container);
        const newOnes = phones.filter(p => !existing.phones.includes(p));
        if (!phones.length) { toast("اكتب رقم الخط اللي تبي تضيفه", "warning"); return; }
        if (!newOnes.length) { toast("الأرقام هذي مسجلة فعلاً لنفس الزبون", "info"); return; }
        const err = validatePhones(newOnes, existing.id);
        if (err) { toast(err, "error"); return; }
        existing.phones.push(...newOnes);
        newOnes.forEach(phone => markRenewed(existing, phone)); // الرقم الجديد يبدا مجدد
        saveCustomers();
        toast(`تمت إضافة ${newOnes.length} ${newOnes.length === 1 ? "خط" : "خطوط"} للزبون ${existing.name}`);
        resetForm();
    };

    const resetForm = () => {
        form.reset();
        container.innerHTML = "";
        container.appendChild(phoneRow("", false));
        notice.hidden = true;
        nameInput.classList.remove("is-warning");
        nameInput.focus();
    };

    form.addEventListener("submit", e => {
        e.preventDefault();
        const name = cleanName(nameInput.value);
        const phones = readPhones(container);

        if (!name) { toast("يرجى كتابة اسم الزبون", "error"); nameInput.focus(); return; }

        // ممنوع يتسجل كزبون جديد لو الاسم موجود
        const existing = checkName();
        if (existing) {
            toast("هذا الاسم مضاف بالفعل، يمكنك إضافة رقم الخط فقط", "error");
            notice.scrollIntoView({ behavior: "smooth", block: "center" });
            return;
        }

        const err = validatePhones(phones);
        if (err) { toast(err, "error"); return; }

        const customer = { id: newId(), name, phones, createdAt: Date.now(), renewals: {} };
        phones.forEach(phone => markRenewed(customer, phone)); // الأرقام الجديدة تبدا مجددة
        customers.push(customer);
        saveCustomers();
        toast(`تمت إضافة الزبون ${name} بنجاح`);
        resetForm();
    });
}

/* =========================================================
   البحث
   ========================================================= */

function resultCard(r, query) {
    const c = r.customer;
    const open = problemsOf(c.id).filter(p => p.status !== "solved").length;
    return `
        <article class="result-card">
            <div class="result-head">
                <span class="avatar lg">${escapeHtml(c.name.charAt(0))}</span>
                <div>
                    <h3>${r.isDigits ? escapeHtml(c.name) : highlight(c.name, query)}</h3>
                    <p class="muted">${c.phones.length} ${c.phones.length === 1 ? "خط" : "خطوط"}
                        ${open ? ` · <span class="badge badge-warning">${open} مشكلة مفتوحة</span>` : ""}</p>
                </div>
                <div class="result-actions">
                    <a class="btn btn-light btn-sm" href="edit.html?id=${encodeURIComponent(c.id)}"><i class="fa-solid fa-pen"></i> تعديل</a>
                    <a class="btn btn-light btn-sm" href="problems.html?customer=${encodeURIComponent(c.id)}"><i class="fa-solid fa-screwdriver-wrench"></i> مشاكله</a>
                </div>
            </div>
            <ul class="phone-list">
                ${r.sortedPhones.map(p => {
                    const hit = r.isDigits && p.includes(r.digitQ);
                    return `<li class="${hit ? "hit" : ""}">
                        <span class="phone-number" dir="ltr">${r.isDigits ? highlight(p, r.digitQ) : escapeHtml(p)}</span>
                        <span class="renew-slot">${renewalBadge(c, p)}</span>
                        <span class="phone-actions">
                            <a href="tel:${escapeHtml(p)}" class="icon-btn" title="اتصال"><i class="fa-solid fa-phone"></i></a>
                            <button type="button" class="icon-btn" data-copy="${escapeHtml(p)}" title="نسخ"><i class="fa-regular fa-copy"></i></button>
                        </span>
                    </li>`;
                }).join("")}
            </ul>
        </article>`;
}

function initSearch() {
    const input = $("#searchInput");
    const box = $("#searchResult");
    const info = $("#searchInfo");

    const run = () => {
        const q = input.value.trim();
        const url = new URL(location);
        if (q) url.searchParams.set("q", q); else url.searchParams.delete("q");
        history.replaceState(null, "", url);

        if (!q) {
            info.textContent = "";
            box.innerHTML = `<div class="empty"><i class="fa-solid fa-magnifying-glass"></i>
                اكتب اسم الزبون أو جزء من رقمه، والنتائج تطلع وانت تكتب</div>`;
            return;
        }
        const results = searchCustomers(q);
        if (!results.length) {
            info.textContent = "";
            box.innerHTML = `<div class="empty"><i class="fa-regular fa-face-frown"></i> ما فيش زبون بهذا الاسم أو الرقم</div>`;
            return;
        }
        const isDigits = results[0].isDigits;
        const lines = isDigits ? results.reduce((s, r) => s + r.matchedPhones.length, 0) : 0;
        info.innerHTML = isDigits
            ? `<b>${lines}</b> رقم فيه «<span dir="ltr">${escapeHtml(normalizePhone(q))}</span>» عند <b>${results.length}</b> زبون`
            : `<b>${results.length}</b> زبون اسمه فيه «${escapeHtml(q)}»`;
        box.innerHTML = results.map(r => resultCard(r, q)).join("");
    };

    window.refreshPage = run; // بعد التجديد نعيدو عرض النتائج
    input.value = getParam("q") || "";
    input.addEventListener("input", run);
    box.addEventListener("click", e => {
        const b = e.target.closest("[data-copy]");
        if (b) copyPhone(b.dataset.copy);
    });
    run();
    input.focus();
}

/* =========================================================
   كل الزبائن
   ========================================================= */

function initCustomers() {
    const table = $("#customerTable");
    const filter = $("#customerFilter");
    const count = $("#customersCount");

    const dueBtn = $("#dueFilter");
    let onlyDue = getParam("due") === "1";

    const render = () => {
        const q = filter.value.trim();
        let rows;
        if (q) rows = searchCustomers(q);
        else rows = [...customers].sort((a, b) => b.createdAt - a.createdAt)
            .map(c => ({ customer: c, sortedPhones: c.phones, isDigits: false }));

        // فلتر "تحتاج تجديد": نخلو بس الزبائن اللي عندهم شريحة ما تجددتش
        const dueCount = phonesNeedingRenewal().length;
        $("#dueCount").textContent = dueCount;
        dueBtn.classList.toggle("active", onlyDue);
        if (onlyDue) rows = rows.filter(r => r.customer.phones.some(p => !isRenewed(r.customer, p)));

        count.textContent = q ? `${rows.length} من ${customers.length}` : customers.length;

        if (!customers.length) {
            table.innerHTML = `<tr><td colspan="5"><div class="empty"><i class="fa-solid fa-users"></i>
                ما فيش زبائن لسه. <a href="add.html">ضيف أول زبون</a></div></td></tr>`;
            return;
        }
        if (!rows.length) {
            table.innerHTML = `<tr><td colspan="5"><div class="empty">ما فيش نتائج</div></td></tr>`;
            return;
        }

        table.innerHTML = rows.map((r, i) => {
            const c = r.customer;
            const open = problemsOf(c.id).filter(p => p.status !== "solved").length;
            return `
            <tr>
                <td class="num" data-label="#">${i + 1}</td>
                <td data-label="الزبون">
                    <div class="cell-name">
                        <span class="avatar">${escapeHtml(c.name.charAt(0))}</span>
                        <span>${r.isDigits ? escapeHtml(c.name) : highlight(c.name, q)}</span>
                    </div>
                </td>
                <td data-label="الخطوط">
                    <div class="chips">
                        ${r.sortedPhones.map(p => `
                            <span class="chip ${r.isDigits && p.includes(r.digitQ) ? "hit" : ""} ${isRenewed(c, p) ? "" : "due"}">
                                <span dir="ltr">${r.isDigits ? highlight(p, r.digitQ) : escapeHtml(p)}</span>
                                ${renewalBadge(c, p)}
                                <button type="button" class="chip-x" data-del-phone="${escapeHtml(p)}" data-id="${c.id}"
                                    title="${c.phones.length === 1 ? "الرقم الوحيد — حذفه يحذف الزبون" : "حذف الرقم"}">
                                    <i class="fa-solid fa-xmark"></i></button>
                            </span>`).join("")}
                    </div>
                </td>
                <td data-label="المشاكل">
                    ${open ? `<a class="badge badge-warning" href="problems.html?customer=${c.id}">${open} مفتوحة</a>` : `<span class="muted">—</span>`}
                </td>
                <td data-label="إجراءات" class="actions">
                    <a class="icon-btn" href="edit.html?id=${c.id}" title="تعديل"><i class="fa-solid fa-pen"></i></a>
                    <a class="icon-btn" href="problems.html?customer=${c.id}" title="تسجيل مشكلة"><i class="fa-solid fa-screwdriver-wrench"></i></a>
                    <button type="button" class="icon-btn danger" data-del-customer="${c.id}" title="حذف الزبون"><i class="fa-solid fa-trash-can"></i></button>
                </td>
            </tr>`;
        }).join("");
    };

    table.addEventListener("click", async e => {
        const phoneBtn = e.target.closest("[data-del-phone]");
        if (phoneBtn) {
            if (await deletePhone(phoneBtn.dataset.id, phoneBtn.dataset.delPhone)) { render(); initLayout(); }
            return;
        }
        const custBtn = e.target.closest("[data-del-customer]");
        if (custBtn) {
            if (await deleteCustomer(custBtn.dataset.delCustomer)) { render(); initLayout(); }
        }
    });

    dueBtn.addEventListener("click", () => { onlyDue = !onlyDue; render(); });
    window.refreshPage = render;
    filter.value = getParam("q") || "";
    filter.addEventListener("input", render);
    render();
}

/* =========================================================
   تعديل زبون
   ========================================================= */

function initEdit() {
    const pickerInput = $("#editSearch");
    const form = $("#editForm");
    const nameInput = $("#editName");
    const phoneBox = $("#editPhones");
    const empty = $("#editEmpty");
    let current = null;

    const load = c => {
        current = c;
        pickerInput.value = "";
        empty.hidden = true;
        form.hidden = false;
        $("#editTitle").textContent = c.name;
        $("#editMeta").textContent = `${c.phones.length} ${c.phones.length === 1 ? "خط" : "خطوط"} · أضيف ${formatDate(c.createdAt)}`;
        nameInput.value = c.name;
        phoneBox.innerHTML = "";
        c.phones.forEach(p => {
            const row = phoneRow(p);
            row.dataset.original = p;
            const slot = document.createElement("span");
            slot.className = "renew-slot";
            slot.innerHTML = renewalBadge(c, p);
            row.insertBefore(slot, $(".remove-row", row));
            phoneBox.appendChild(row);
        });
        $("#editProblemsLink").href = `problems.html?customer=${c.id}`;
        const url = new URL(location);
        url.searchParams.set("id", c.id);
        history.replaceState(null, "", url);
    };

    const unload = () => {
        current = null;
        form.hidden = true;
        empty.hidden = false;
        const url = new URL(location);
        url.searchParams.delete("id");
        history.replaceState(null, "", url);
    };

    customerPicker(pickerInput, load);
    window.refreshPage = () => { if (current) load(getCustomer(current.id)); };

    $("#addEditPhone").addEventListener("click", () => {
        const row = phoneRow();
        phoneBox.appendChild(row);
        $(".phone-input", row).focus();
    });

    // حذف رقم من شاشة التعديل
    phoneBox.addEventListener("click", async e => {
        const btn = e.target.closest(".remove-row");
        if (!btn || !current) return;
        const row = btn.closest(".phone-row");
        const original = row.dataset.original;

        if (!original) { row.remove(); return; } // خانة جديدة لسه ما تحفظتش

        const result = await deletePhone(current.id, original);
        if (result === "customer") { unload(); initLayout(); }
        else if (result === "phone") { load(getCustomer(current.id)); initLayout(); }
    });

    $("#deleteCustomerBtn").addEventListener("click", async () => {
        if (current && await deleteCustomer(current.id)) { unload(); initLayout(); }
    });

    form.addEventListener("submit", e => {
        e.preventDefault();
        if (!current) return;

        const name = cleanName(nameInput.value);
        if (!name) { toast("اسم الزبون ما ينفعش يكون فاضي", "error"); return; }

        // ممنوع يتغير الاسم لاسم زبون ثاني
        const nameOwner = findByName(name, current.id);
        if (nameOwner) { toast(`الاسم «${nameOwner.name}» مستخدم لزبون ثاني`, "error"); return; }

        const rows = $$(".phone-row", phoneBox);
        const phones = rows.map(r => normalizePhone($(".phone-input", r).value)).filter(Boolean);

        if (!phones.length) {
            toast("الزبون لازم يكون عنده رقم واحد على الأقل. لو تبي تمسحه استعمل زر حذف الزبون", "error");
            return;
        }

        // ممنوع يتغير الرقم لرقم زبون ثاني
        const err = validatePhones(phones, current.id);
        if (err) { toast(err, "error"); return; }

        // تحديث رقم الخط في المشاكل لو الرقم اتعدل
        rows.forEach(r => {
            const before = r.dataset.original;
            const after = normalizePhone($(".phone-input", r).value);
            if (before && after && before !== after) {
                problems.forEach(p => {
                    if (String(p.customerId) === String(current.id) && p.phone === before) p.phone = after;
                });
            }
        });

        // نحافظو على حالة تجديد كل رقم حتى لو اتعدل
        const oldRenewals = current.renewals || {};
        const newRenewals = {};
        rows.forEach(r => {
            const before = r.dataset.original;
            const after = normalizePhone($(".phone-input", r).value);
            if (!after) return;
            newRenewals[after] = (before && oldRenewals[before]) || monthKey();
        });

        current.name = name;
        current.phones = phones;
        current.renewals = newRenewals;
        problems.forEach(p => { if (String(p.customerId) === String(current.id)) p.customerName = name; });
        saveCustomers();
        saveProblems();
        toast("تم حفظ التعديلات بنجاح");
        load(current);
    });

    const id = getParam("id");
    const c = id && getCustomer(id);
    if (c) load(c); else unload();
}

/* =========================================================
   مشاكل الزبائن
   ========================================================= */

function initProblems() {
    const form = $("#problemForm");
    const pickerInput = $("#problemCustomerSearch");
    const selectedBox = $("#selectedCustomer");
    const pickerWrap = $("#problemPicker");
    const phoneSelect = $("#problemPhone");
    const typeSelect = $("#problemType");
    const desc = $("#problemDescription");
    const list = $("#problemList");
    const filterInput = $("#problemFilter");
    let selected = null;
    let statusFilter = "all";
    let customerFilter = getParam("customer");

    /* --- اختيار الزبون --- */
    const select = (c, match) => {
        selected = c;
        pickerWrap.hidden = true;
        selectedBox.hidden = false;
        selectedBox.innerHTML = `
            <span class="avatar">${escapeHtml(c.name.charAt(0))}</span>
            <div><b>${escapeHtml(c.name)}</b><small>${c.phones.length} ${c.phones.length === 1 ? "خط" : "خطوط"}</small></div>
            <button type="button" class="btn btn-light btn-sm" id="changeCustomer">تغيير</button>`;
        $("#changeCustomer").addEventListener("click", unselect);
        phoneSelect.disabled = false;
        phoneSelect.innerHTML = c.phones.map(p => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join("")
            + `<option value="">غير مرتبطة بخط معين</option>`;
        if (match && match.isDigits && match.sortedPhones[0]) phoneSelect.value = match.sortedPhones[0];
        desc.focus();
    };

    const unselect = () => {
        selected = null;
        selectedBox.hidden = true;
        pickerWrap.hidden = false;
        pickerInput.value = "";
        phoneSelect.disabled = true;
        phoneSelect.innerHTML = `<option value="">اختار الزبون أول</option>`;
        pickerInput.focus();
    };

    customerPicker(pickerInput, select);

    form.addEventListener("submit", e => {
        e.preventDefault();
        if (!selected) { toast("اختار الزبون اللي تخصه المشكلة", "error"); pickerInput.focus(); return; }
        const type = typeSelect.value;
        const description = desc.value.trim();
        if (!type) { toast("اختار نوع المشكلة", "error"); typeSelect.focus(); return; }
        if (!description) { toast("اكتب شن المشكلة", "error"); desc.focus(); return; }

        problems.push({
            id: newId(),
            customerId: selected.id,
            customerName: selected.name,
            phone: phoneSelect.value,
            type,
            description,
            status: "open",
            createdAt: Date.now()
        });
        saveProblems();
        toast(`تم تسجيل المشكلة للزبون ${selected.name}`);
        typeSelect.value = "";
        desc.value = "";
        render();
        initLayout();
    });

    /* --- عرض كل المشاكل --- */
    const render = () => {
        const q = filterInput.value.trim();
        const qName = normalizeName(q);
        const qDigits = normalizePhone(q);

        let rows = problems.filter(p => {
            if (customerFilter && String(p.customerId) !== String(customerFilter)) return false;
            if (!q) return true;
            const c = getCustomer(p.customerId);
            const name = c ? c.name : p.customerName;
            return normalizeName(name).includes(qName)
                || (qDigits && String(p.phone || "").includes(qDigits))
                || normalizeName(p.description || p.notes).includes(qName)
                || normalizeName(p.type).includes(qName);
        });

        const counts = {
            all: rows.length,
            open: rows.filter(p => p.status !== "solved").length,
            solved: rows.filter(p => p.status === "solved").length
        };
        $$(".tab[data-status]").forEach(t => {
            t.classList.toggle("active", t.dataset.status === statusFilter);
            $(".count", t).textContent = counts[t.dataset.status];
        });

        if (statusFilter === "open") rows = rows.filter(p => p.status !== "solved");
        if (statusFilter === "solved") rows = rows.filter(p => p.status === "solved");

        rows.sort((a, b) => (a.status === "solved") - (b.status === "solved") || b.createdAt - a.createdAt);

        // شارة فلتر الزبون
        const chip = $("#customerFilterChip");
        const fc = customerFilter && getCustomer(customerFilter);
        if (fc) {
            chip.hidden = false;
            chip.innerHTML = `<i class="fa-solid fa-user"></i> مشاكل: <b>${escapeHtml(fc.name)}</b>
                <button type="button" class="chip-x" id="clearCustomerFilter" title="عرض كل المشاكل"><i class="fa-solid fa-xmark"></i></button>`;
            $("#clearCustomerFilter").addEventListener("click", () => {
                customerFilter = null;
                const url = new URL(location);
                url.searchParams.delete("customer");
                history.replaceState(null, "", url);
                render();
            });
        } else {
            chip.hidden = true;
        }

        if (!problems.length) {
            list.innerHTML = `<div class="empty"><i class="fa-regular fa-circle-check"></i> ما فيش مشاكل مسجلة</div>`;
            return;
        }
        if (!rows.length) {
            list.innerHTML = `<div class="empty">ما فيش مشاكل مطابقة</div>`;
            return;
        }

        list.innerHTML = rows.map(p => {
            const c = getCustomer(p.customerId);
            const name = c ? c.name : (p.customerName || "زبون محذوف");
            const solved = p.status === "solved";
            const text = p.description || p.notes || "";
            return `
            <article class="problem-card ${solved ? "solved" : ""}">
                <div class="problem-top">
                    <span class="badge ${solved ? "badge-success" : "badge-warning"}">
                        <i class="fa-solid ${solved ? "fa-circle-check" : "fa-clock"}"></i>
                        ${solved ? "تم الحل" : "مفتوحة"}
                    </span>
                    <span class="problem-type">${escapeHtml(p.type || "مشكلة")}</span>
                    <span class="problem-date">${escapeHtml(formatDate(p.createdAt) || p.date || "")}</span>
                </div>
                ${text ? `<p class="problem-text">${escapeHtml(text)}</p>` : ""}
                <div class="problem-bottom">
                    <button type="button" class="link-btn" data-filter-customer="${escapeHtml(p.customerId)}">
                        <span class="avatar sm">${escapeHtml(name.charAt(0))}</span> ${escapeHtml(name)}
                    </button>
                    ${p.phone ? `<span class="chip" dir="ltr"><i class="fa-solid fa-sim-card"></i> ${escapeHtml(p.phone)}</span>` : ""}
                    ${solved && p.solvedAt ? `<span class="muted small">اتحلت ${escapeHtml(formatDate(p.solvedAt))}</span>` : ""}
                    <span class="spacer"></span>
                    <button type="button" class="btn btn-sm ${solved ? "btn-light" : "btn-success"}" data-toggle="${p.id}">
                        <i class="fa-solid ${solved ? "fa-rotate-left" : "fa-check"}"></i> ${solved ? "إعادة فتح" : "تم الحل"}
                    </button>
                    <button type="button" class="icon-btn danger" data-del="${p.id}" title="حذف المشكلة"><i class="fa-solid fa-trash-can"></i></button>
                </div>
            </article>`;
        }).join("");
    };

    list.addEventListener("click", async e => {
        const t = e.target.closest("[data-toggle]");
        if (t) {
            const p = problems.find(x => String(x.id) === t.dataset.toggle);
            if (!p) return;
            if (p.status === "solved") { p.status = "open"; delete p.solvedAt; toast("تمت إعادة فتح المشكلة", "info"); }
            else { p.status = "solved"; p.solvedAt = Date.now(); toast("تم تحديد المشكلة كمحلولة"); }
            saveProblems();
            render();
            initLayout();
            return;
        }
        const d = e.target.closest("[data-del]");
        if (d) {
            const ok = await confirmDialog({ title: "حذف المشكلة", message: "تبي تحذف سجل المشكلة هذي نهائياً؟", okText: "حذف", danger: true });
            if (!ok) return;
            problems = problems.filter(x => String(x.id) !== d.dataset.del);
            saveProblems();
            toast("تم حذف المشكلة");
            render();
            initLayout();
            return;
        }
        const f = e.target.closest("[data-filter-customer]");
        if (f) {
            customerFilter = f.dataset.filterCustomer;
            const url = new URL(location);
            url.searchParams.set("customer", customerFilter);
            history.replaceState(null, "", url);
            const c = getCustomer(customerFilter);
            if (c && !selected) select(c);
            render();
            list.closest(".panel").scrollIntoView({ behavior: "smooth" });
        }
    });

    $$(".tab[data-status]").forEach(t => t.addEventListener("click", () => {
        statusFilter = t.dataset.status;
        render();
    }));
    filterInput.addEventListener("input", render);

    // لو جاي من صفحة زبون معين، يختاره تلقائياً
    const pre = customerFilter && getCustomer(customerFilter);
    if (pre) select(pre); else unselect();
    render();
}

/* =========================================================
   الإعدادات
   ========================================================= */

function initSettings() {
    const rulesBox = $("#renewalRules");
    if (rulesBox) {
        rulesBox.innerHTML = RENEWAL_RULES.map(r => `
            <li><span dir="ltr">${r.prefixes.join(" / ")}</span> ← تنمسح يوم <b>${r.deleteDay}</b> لو ما تجددتش</li>`).join("")
            + `<li class="muted">باقي الأرقام: يطلعلها زر التجديد، لكن ما تنمسحش أوتوماتيك</li>`
            + `<li class="muted">النظام يبدا يخدم من يوم 1 — ${RENEWAL_START_MONTH}</li>`;
    }

    const stats = () => {
        $("#settingsCustomerCount").textContent = customers.length;
        $("#settingsLineCount").textContent = totalLines();
        $("#settingsProblemCount").textContent = problems.length;
    };
    stats();

    $("#exportBackup").addEventListener("click", () => {
        const data = {
            systemName: "Net Go",
            version: "2.0",
            backupDate: new Date().toISOString(),
            customers,
            customerProblems: problems
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `netgo-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        toast("تم تنزيل النسخة الاحتياطية");
    });

    $("#importBackup").addEventListener("change", e => {
        const file = e.target.files[0];
        e.target.value = "";
        if (!file) return;
        if (!file.name.toLowerCase().endsWith(".json")) { toast("اختار ملف نسخة احتياطية (.json)", "error"); return; }

        const reader = new FileReader();
        reader.onload = async ev => {
            let backup;
            try { backup = JSON.parse(ev.target.result); }
            catch { toast("الملف هذا مش نسخة احتياطية صحيحة", "error"); return; }

            if (!backup || !Array.isArray(backup.customers)) { toast("الملف هذا مش نسخة احتياطية صحيحة", "error"); return; }

            const ok = await confirmDialog({
                title: "استرجاع نسخة احتياطية",
                message: `الملف فيه <b>${backup.customers.length}</b> زبون و <b>${(backup.customerProblems || []).length}</b> مشكلة.<br>
                    الاسترجاع حيستبدل كل البيانات الحالية.`,
                okText: "استرجاع"
            });
            if (!ok) return;

            customers = backup.customers;
            problems = Array.isArray(backup.customerProblems) ? backup.customerProblems : [];
            saveCustomers();
            saveProblems();
            toast("تم استرجاع البيانات بنجاح");
            setTimeout(() => location.reload(), 800);
        };
        reader.readAsText(file);
    });

    $("#deleteAllData").addEventListener("click", async () => {
        const ok = await confirmDialog({
            title: "حذف كل البيانات",
            message: "حيتم حذف <b>كل الزبائن والخطوط والمشاكل</b> من الجهاز هذا.<br>ننصحك تاخذ نسخة احتياطية قبل.",
            okText: "حذف الكل",
            danger: true
        });
        if (!ok) return;
        customers = [];
        problems = [];
        saveCustomers();
        saveProblems();
        stats();
        initLayout();
        toast("تم حذف كل البيانات");
    });
}

/* ---------------- تشغيل ---------------- */

document.addEventListener("DOMContentLoaded", () => {
    // 1) أول حاجة: نمسحو الشرائح اللي فات موعد تجديدها
    const removed = runAutoDelete();

    // 2) زر "تجديد" في أي صفحة (event delegation: مستمع واحد لكل الأزرار)
    document.addEventListener("click", e => {
        const btn = e.target.closest("[data-renew]");
        if (!btn) return;
        if (renewPhone(btn.dataset.id, btn.dataset.renew) && window.refreshPage) window.refreshPage();
    });

    initLayout();
    const pages = {
        home: initHome,
        add: initAdd,
        search: initSearch,
        customers: initCustomers,
        edit: initEdit,
        problems: initProblems,
        settings: initSettings
    };
    const init = pages[document.body.dataset.page];
    if (init) init();

    if (removed) {
        const extra = removed.customers.length ? ` وانحذف ${removed.customers.length} زبون (${removed.customers.join("، ")})` : "";
        toast(`انحذفت ${removed.phones.length} شريحة لعدم التجديد${extra}`, "warning");
    }
});
