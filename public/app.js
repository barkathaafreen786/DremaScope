const $ = (selector) => document.querySelector(selector);
const state = { stream: null, image: null, metadata: null };
const consent = $('#consent');
const panel = $('#capture-panel');
const preview = $('#preview');
const video = $('#video');
const canvas = $('#canvas');
const quality = $('#quality-results');
const form = $('#symptom-form');
const result = $('#result');
const voiceButton = $('#voice-btn');
const voiceStatus = $('#voice-status');
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
const authGate = $('#auth-gate');
const authMessage = $('#auth-message');
const userChip = $('#user-chip');
const signoutButton = $('#signout-btn');

function establishSession(profile) {
  sessionStorage.setItem('dermascope-demo-session', JSON.stringify(profile));
  authGate.classList.add('authenticated');
  userChip.textContent = profile.name || profile.email;
  userChip.classList.remove('hidden'); signoutButton.classList.remove('hidden');
  authMessage.textContent = '';
}

function showAuthMode(mode) {
  const signingIn = mode === 'signin';
  $('#signin-form').classList.toggle('hidden', !signingIn);
  $('#signup-form').classList.toggle('hidden', signingIn);
  $('#signin-tab').classList.toggle('active', signingIn);
  $('#signup-tab').classList.toggle('active', !signingIn);
  authMessage.textContent = '';
}

function signIn(event) {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());
  if (values.email !== 'clinician@dermascope.demo' || values.password !== 'DermaDemo2026!') {
    authMessage.className = 'auth-message error'; authMessage.textContent = 'Use the displayed demo credentials, or create a session account.'; return;
  }
  establishSession({ name: 'Demo clinician', email: values.email, role: 'clinician-demo' });
}

function signUp(event) {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());
  if (String(values.password).length < 8) {
    authMessage.className = 'auth-message error'; authMessage.textContent = 'Use at least eight characters.'; return;
  }
  establishSession({ name: String(values.name).trim(), email: String(values.email).trim(), role: 'clinician-demo' });
  event.currentTarget.reset();
}

function signOut() {
  sessionStorage.removeItem('dermascope-demo-session'); clearImage();
  authGate.classList.remove('authenticated'); userChip.classList.add('hidden'); signoutButton.classList.add('hidden');
}

try {
  const savedProfile = JSON.parse(sessionStorage.getItem('dermascope-demo-session'));
  if (savedProfile?.email) establishSession(savedProfile);
} catch { sessionStorage.removeItem('dermascope-demo-session'); }

function requireConsent() {
  if (consent.checked) return true;
  $('#consent-card').scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('#consent-card').animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 220 });
  return false;
}

function stopCamera() {
  if (state.stream) state.stream.getTracks().forEach((track) => track.stop());
  state.stream = null;
}

function showPanel() {
  panel.classList.remove('hidden');
  $('#preview-placeholder').classList.add('hidden');
  panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function openCamera() {
  if (!requireConsent()) return;
  if (!navigator.mediaDevices?.getUserMedia) return showError('Camera unavailable', 'This browser does not expose webcam access. Upload a photograph instead.');
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
    video.srcObject = state.stream;
    video.classList.remove('hidden'); preview.classList.add('hidden'); $('#capture-btn').classList.remove('hidden'); showPanel();
  } catch {
    showError('Camera permission was not granted', 'Allow camera access in your browser, or upload an image instead.');
  }
}

function capture() {
  const width = video.videoWidth; const height = video.videoHeight;
  if (!width || !height) return;
  canvas.width = width; canvas.height = height;
  canvas.getContext('2d').drawImage(video, 0, 0, width, height);
  canvas.toBlob((blob) => loadImage(blob, 'camera-capture.jpg'), 'image/jpeg', .92);
  stopCamera(); video.classList.add('hidden'); $('#capture-btn').classList.add('hidden');
}

function handleFile(event) {
  if (!requireConsent()) { event.target.value = ''; return; }
  const file = event.target.files[0];
  if (!file) return;
  if (!['image/jpeg','image/png','image/webp'].includes(file.type)) return showError('Unsupported format', 'Choose a JPEG, PNG, or WebP image.');
  if (file.size > 10 * 1024 * 1024) return showError('Image is too large', 'Choose an image smaller than 10 MB.');
  loadImage(file, file.name);
}

function loadImage(blob, name) {
  const url = URL.createObjectURL(blob); const image = new Image();
  image.onload = () => {
    if (state.image?.url) URL.revokeObjectURL(state.image.url);
    state.image = { blob, name, url, width: image.naturalWidth, height: image.naturalHeight };
    preview.src = url; preview.classList.remove('hidden'); video.classList.add('hidden'); showPanel(); runClientQuality();
  };
  image.onerror = () => showError('Image could not be read', 'Choose a valid, unmodified image file.');
  image.src = url;
}

function runClientQuality() {
  const { width, height, blob } = state.image;
  const resolutionOK = width >= 640 && height >= 480;
  const aspectOK = width / height > .55 && width / height < 2;
  state.metadata = { width, height, bytes: blob.size, mimeType: blob.type, resolutionOK, aspectOK };
  quality.innerHTML = [
    qualityItem('Resolution', `${width} × ${height}`, resolutionOK),
    qualityItem('File size', `${(blob.size / 1024 / 1024).toFixed(2)} MB`, blob.size <= 10 * 1024 * 1024),
    qualityItem('Clinical checks', 'Server model required', false)
  ].join('');
  form.classList.remove('hidden');
}

function qualityItem(label, value, ok) { return `<div class="quality-item ${ok ? '' : 'warn'}"><strong>${label}</strong><br>${value}</div>`; }

function clearImage() {
  stopCamera();
  if (state.image?.url) URL.revokeObjectURL(state.image.url);
  state.image = null; state.metadata = null; preview.removeAttribute('src'); preview.classList.add('hidden'); video.classList.add('hidden'); panel.classList.add('hidden'); form.classList.add('hidden'); result.classList.add('hidden'); quality.innerHTML = ''; $('#file-input').value = '';
}

function showError(title, message) {
  result.className = 'result-card error';
  result.innerHTML = `<h3>${title}</h3><p>${message}</p>`;
  result.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function applyVoiceContext(transcript) {
  const normalized = transcript.toLowerCase();
  $('#clinical-notes').value = [$('#clinical-notes').value, transcript].filter(Boolean).join(' ').slice(0, 1000);
  const mappings = {
    itching: ['itch', 'itching', 'itchy'],
    pain: ['pain', 'painful', 'tender'],
    bleeding: ['bleed', 'bleeding'],
    worsening: ['worse', 'worsening', 'growing', 'changing'],
    redFlag: ['fever', 'swelling', 'breathing difficulty', 'eye involvement']
  };
  Object.entries(mappings).forEach(([name, words]) => {
    if (words.some((word) => normalized.includes(word))) form.elements[name].checked = true;
  });
}

function startVoiceIntake() {
  if (!SpeechRecognition) {
    voiceStatus.textContent = 'Voice recognition is unavailable in this browser. Type the context instead.';
    return;
  }
  recognition ||= new SpeechRecognition();
  recognition.lang = 'en-IN'; recognition.interimResults = false; recognition.continuous = false;
  recognition.onstart = () => {
    voiceButton.textContent = 'Listening…'; voiceStatus.textContent = 'Speak now. No audio is stored by this page.';
    voiceButton.closest('.voice-intake').classList.add('listening');
  };
  recognition.onresult = (event) => {
    applyVoiceContext(event.results[0][0].transcript);
    voiceStatus.textContent = 'Transcript added. Review and edit it before analysis.';
  };
  recognition.onerror = (event) => { voiceStatus.textContent = `Voice intake stopped: ${event.error}. Type the context instead.`; };
  recognition.onend = () => {
    voiceButton.textContent = 'Start voice intake'; voiceButton.closest('.voice-intake').classList.remove('listening');
  };
  recognition.start();
}

async function submit(event) {
  event.preventDefault();
  if (!state.metadata) return showError('No image selected', 'Capture or upload a photograph before continuing.');
  const symptoms = Object.fromEntries(new FormData(form).entries());
  result.className = 'result-card'; result.innerHTML = '<h3>Checking model readiness…</h3><p>Applying the required safety gates.</p>';
  try {
    const upload = await prepareUpload(state.image.blob);
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: {
        'content-type': upload.type,
        'x-dermascope-consent': String(consent.checked),
        'x-dermascope-mode': 'focal-lesion',
        'x-image-width': String(upload.width),
        'x-image-height': String(upload.height),
        'x-clinical-context': encodeURIComponent(JSON.stringify(symptoms))
      },
      body: upload.blob
    });
    const data = await response.json();
    if (!response.ok) {
      result.className = 'result-card error';
      result.innerHTML = `<h3>${data.title || 'Analysis unavailable'}</h3><p>${data.message}</p><div class="result-meta"><span>Decision: ${data.decision || 'blocked'}</span><span>Safety gate: ${data.gate || 'model readiness'}</span><span>Request: ${data.requestId || 'not recorded'}</span></div>`;
    } else {
      const ranked = Array.isArray(data.screening) ? data.screening.slice(0, 3).map(item => `<span>${item.label}: ${(item.probability * 100).toFixed(1)}%</span>`).join('') : '';
      result.innerHTML = `<h3>${data.decision === 'abstain' ? 'Analysis abstained' : 'Research screening complete'}</h3><p>${data.message || 'The configured model returned a screening result.'}</p><div class="result-meta">${ranked}<span>Model: ${data.model?.version || 'unknown'}</span><span>Decision: ${data.decision || 'predict'}</span></div>`;
    }
  } catch {
    showError('Service unavailable', 'The analysis service could not be reached. No clinical result was produced.');
  }
  result.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function prepareUpload(blob) {
  const bitmap = await createImageBitmap(blob);
  const longest = Math.max(bitmap.width, bitmap.height);
  const scale = Math.min(1, 1600 / longest);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const output = document.createElement('canvas'); output.width = width; output.height = height;
  output.getContext('2d').drawImage(bitmap, 0, 0, width, height); bitmap.close();
  const compressed = await new Promise((resolve) => output.toBlob(resolve, 'image/jpeg', .86));
  if (!compressed) throw new Error('Image compression failed');
  if (compressed.size > 4 * 1024 * 1024) throw new Error('Compressed image still exceeds the upload limit');
  return { blob: compressed, type: 'image/jpeg', width, height };
}

$('#camera-btn').addEventListener('click', openCamera);
$('#capture-btn').addEventListener('click', capture);
$('#file-input').addEventListener('change', handleFile);
$('#replace-btn').addEventListener('click', clearImage);
voiceButton.addEventListener('click', startVoiceIntake);
$('#signin-tab').addEventListener('click', () => showAuthMode('signin'));
$('#signup-tab').addEventListener('click', () => showAuthMode('signup'));
$('#signin-form').addEventListener('submit', signIn);
$('#signup-form').addEventListener('submit', signUp);
signoutButton.addEventListener('click', signOut);
form.addEventListener('submit', submit);
window.addEventListener('beforeunload', stopCamera);
