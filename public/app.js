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

async function submit(event) {
  event.preventDefault();
  if (!state.metadata) return showError('No image selected', 'Capture or upload a photograph before continuing.');
  const symptoms = Object.fromEntries(new FormData(form).entries());
  result.className = 'result-card'; result.innerHTML = '<h3>Checking model readiness…</h3><p>Applying the required safety gates.</p>';
  try {
    const response = await fetch('/api/analyze', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ consent: consent.checked, mode: 'facial', image: state.metadata, symptoms }) });
    const data = await response.json();
    if (!response.ok) {
      result.className = 'result-card error';
      result.innerHTML = `<h3>${data.title || 'Analysis unavailable'}</h3><p>${data.message}</p><div class="result-meta"><span>Decision: ${data.decision || 'blocked'}</span><span>Safety gate: ${data.gate || 'model readiness'}</span><span>Request: ${data.requestId || 'not recorded'}</span></div>`;
    } else {
      result.innerHTML = `<h3>Analysis complete</h3><p>${data.message}</p>`;
    }
  } catch {
    showError('Service unavailable', 'The analysis service could not be reached. No clinical result was produced.');
  }
  result.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

$('#camera-btn').addEventListener('click', openCamera);
$('#capture-btn').addEventListener('click', capture);
$('#file-input').addEventListener('change', handleFile);
$('#replace-btn').addEventListener('click', clearImage);
form.addEventListener('submit', submit);
window.addEventListener('beforeunload', stopCamera);
