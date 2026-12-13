import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyDbjH67wbRKY0dDgqfYS5UtoovNHESI7-k",
    authDomain: "maity-music-login-validation.firebaseapp.com",
    projectId: "maity-music-login-validation",
    storageBucket: "maity-music-login-validation.firebasestorage.app",
    messagingSenderId: "940037165740",
    appId: "1:940037165740:web:0746789cc5a7429813c509"
};
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const message = document.getElementById('message');
const form = document.getElementById('fp-form');
const idInput = document.getElementById('fp-id');
const otpInput = document.getElementById('fp-otp');
const newPass = document.getElementById('fp-new');
const confPass = document.getElementById('fp-confirm');
const sendBtn = document.getElementById('opt-btn');
const verifyBtn = document.getElementById('av');
const resetBtn = document.getElementById('rp');

form.addEventListener('submit', function (e) { e.preventDefault(); });

let msgTimer = null;
let leaveTimer = null;
function showMsg(text, type, ms) {
    clearTimeout(msgTimer);
    clearTimeout(leaveTimer);
    message.className = '';
    void message.offsetWidth;
    message.textContent = text;
    message.className = type === 'error' ? 'error' : 'success';
    msgTimer = setTimeout(function () {
        message.classList.add('leave');
        leaveTimer = setTimeout(function () {
            message.textContent = '';
            message.className = '';
        }, 260);
    }, ms || 2500);
}

// ---------- Email only ----------
function parseEmail(raw) {
    const v = (raw || '').trim().toLowerCase();
    return /^[a-z0-9._%+-]+@gmail\.com$/.test(v) ? v : null;
}

// ---------- SHA-256 hash ----------
async function hashPassword(p) {
    const data = new TextEncoder().encode(p);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
}

// ---------- EmailJS settings ----------
const EMAILJS_PUBLIC_KEY  = 'UtIGTCuB9MVZ6pPbk';
const EMAILJS_SERVICE_ID  = 'service_2tpy7wg';
const EMAILJS_TEMPLATE_ID = 'template_hdvxggu';

window.addEventListener('load', function () {
    if (typeof emailjs !== 'undefined') {
        emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });
    }
});

const OTP_VALID_MS = 5 * 60 * 1000;
const RESEND_SECONDS = 30;
const MAX_TRIES = 5;

let currentEmail = null;
let verified = false;
let resendTimer = null;

function makeOtp() {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return String(a[0] % 1000000).padStart(6, '0');
}

function startResendCountdown() {
    let left = RESEND_SECONDS;
    sendBtn.disabled = true;
    sendBtn.textContent = 'Wait ' + left + 's';
    clearInterval(resendTimer);
    resendTimer = setInterval(function () {
        left--;
        if (left <= 0) {
            clearInterval(resendTimer);
            sendBtn.disabled = false;
            sendBtn.textContent = 'Resend';
        } else {
            sendBtn.textContent = 'Wait ' + left + 's';
        }
    }, 1000);
}

function resetOtpState() {
    clearInterval(resendTimer);
    sendBtn.disabled = false;
    sendBtn.textContent = 'Send OTP';
    currentEmail = null;
    verified = false;
    otpInput.value = '';
}

otpInput.addEventListener('input', function () {
    otpInput.value = otpInput.value.replace(/\D/g, '');
});

idInput.addEventListener('input', function () {
    if (!currentEmail) return;
    const e = parseEmail(idInput.value);
    if (!e || e !== currentEmail) resetOtpState();
});

// ---------- 1) SEND OTP ----------
sendBtn.addEventListener('click', async function (ev) {
    ev.preventDefault();
    const email = parseEmail(idInput.value);
    if (!email) {
        showMsg('Please enter a valid Gmail 📧', 'error', 3000);
        return;
    }
    sendBtn.disabled = true;
    sendBtn.textContent = 'Sending...';
    try {
        const userSnap = await getDoc(doc(db, 'users', email));
        if (!userSnap.exists()) {
            sendBtn.disabled = false;
            sendBtn.textContent = 'Send OTP';
            showMsg('Not registered yet 🎧 Please Sign Up first.', 'error', 3000);
            return;
        }
        const userName = ((userSnap.data().name || '').trim().split(' ')[0]) || 'Music Lover';
        const code = makeOtp();
        await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
            to_email: email,
            to_name: userName,
            otp: code
        });
        await setDoc(doc(db, 'otps', email), {
            code: code,
            purpose: 'reset',
            expires: Date.now() + OTP_VALID_MS,
            tries: 0
        });
        currentEmail = email;
        verified = false;
        startResendCountdown();
        showMsg('OTP sent to ' + email + ' ✅', 'success', 3500);
    } catch (err) {
        sendBtn.disabled = false;
        sendBtn.textContent = 'Send OTP';
        showMsg("Couldn't send OTP 😢 Please try again.", 'error', 3000);
    }
});

// ---------- 2) VERIFY OTP ----------
verifyBtn.addEventListener('click', async function (ev) {
    ev.preventDefault();
    const email = parseEmail(idInput.value);
    if (!email || currentEmail !== email) {
        showMsg('Please tap Send OTP first 📩', 'error', 3000);
        return;
    }
    try {
        const ref = doc(db, 'otps', email);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
            showMsg('Please tap Send OTP first 📩', 'error', 3000);
            return;
        }
        const d = snap.data();
        if (Date.now() > d.expires) {
            await deleteDoc(ref);
            showMsg('OTP expired ⏰ Please send a new one.', 'error', 3000);
            return;
        }
        if (otpInput.value.trim() !== d.code) {
            const tries = (d.tries || 0) + 1;
            if (tries >= MAX_TRIES) {
                await deleteDoc(ref);
                showMsg('Too many wrong tries 🚫 Please send a new OTP.', 'error', 3000);
            } else {
                await updateDoc(ref, { tries: tries });
                showMsg('Wrong OTP 🔑 Please try again.', 'error', 2500);
            }
            return;
        }
        verified = true;
        showMsg('Account verified successfully ✅', 'success', 2500);
    } catch (err) {
        showMsg('Something went wrong 😢 Please try again.', 'error', 3000);
    }
});

// ---------- 3) RESET PASSWORD ----------
resetBtn.addEventListener('click', async function (ev) {
    ev.preventDefault();
    const email = parseEmail(idInput.value);
    if (!email || !verified || currentEmail !== email) {
        showMsg('Please verify your OTP first 🔑', 'error', 3000);
        return;
    }
    const p1 = newPass.value;
    const p2 = confPass.value;
    if (!p1) {
        showMsg('Please enter a new password 🔒', 'error', 3000);
        return;
    }
    if (p1 !== p2) {
        showMsg("Oops! Passwords don't match 🔒 Try again.", 'error', 3000);
        return;
    }
    try {
        const hash = await hashPassword(p1);
        await updateDoc(doc(db, 'users', email), { password: hash });
        await deleteDoc(doc(db, 'otps', email));
        await setDoc(doc(db, 'loginAttempts', email), { count: 0, lockedUntil: 0 });
        resetOtpState();
        showMsg('Password reset successful ✅ Taking you to login...', 'success', 1400);
        setTimeout(function () {
            window.location.href = 'index.html';
        }, 1400);
    } catch (err) {
        showMsg('Something went wrong 😢 Please try again.', 'error', 3000);
    }
});