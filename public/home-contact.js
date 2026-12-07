const form = document.querySelector('#home-inquiry');
const field = form.elements.field;
const offer = form.elements.offer;
const reply = form.elements.reply;
const submit = form.querySelector('[type="submit"]');
const feedback = form.querySelector('.contact-feedback');
const copyFallback = form.querySelector('[data-copy-fallback]');
const recipient = 'contact@aispacepluss.com';

function selectKnownValue(control, value) {
  if ([...control.options].some(option => option.value === value)) control.value = value;
}

function getEndpoint(value) {
  if (!value) return null;
  try {
    const url = new URL(value, location.origin);
    return url.protocol === 'https:' || url.origin === location.origin ? url : null;
  } catch {
    return null;
  }
}

const endpoint = getEndpoint(form.dataset.endpoint);
const params = new URLSearchParams(location.search);
selectKnownValue(field, params.get('field'));
// 무료 진단·파일럿은 AX 문의에만 해당하므로, 다른 분야를 고르면 일반 문의로 되돌립니다.
const axOnly = ['diagnostic', 'pilot'];
function keepOfferValid() {
  if (field.value !== 'ax' && axOnly.includes(offer.value)) offer.value = 'general';
}
selectKnownValue(offer, params.get('offer'));
keepOfferValid();
field.addEventListener('change', keepOfferValid);

document.querySelectorAll('[data-contact-offer]').forEach(link => {
  link.addEventListener('click', () => {
    selectKnownValue(field, link.dataset.contactField || 'ax');
    selectKnownValue(offer, link.dataset.contactOffer);
  });
});

function inquiry() {
  const name = form.elements.name;
  name.setCustomValidity(name.value.trim() ? '' : '성함 또는 회사명을 입력해 주세요.');
  const contact = reply.value.trim();
  const phone = /^[+\d() .-]+$/.test(contact) && /^\d{7,15}$/.test(contact.replace(/\D/g, ''));
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
  reply.setCustomValidity(phone || email ? '' : '회신받을 전화번호 또는 이메일을 입력해 주세요.');
  if (!form.reportValidity()) return null;
  const topic = field.selectedOptions[0].text;
  const request = offer.selectedOptions[0].text;
  const subject = `[공간더하기 문의] ${topic}`;
  const note = form.elements.note.value.trim();
  const body = [
    `관심 분야: ${topic}`, `문의 유형: ${request}`, `성함 또는 회사명: ${name.value.trim()}`,
    `회신 연락처: ${contact}`, ...(note ? [`메모: ${note}`] : []),
  ].join('\n');
  return { topic, request, contact, name: name.value.trim(), note, subject, body };
}

form.addEventListener('input', event => {
  if (event.target === reply || event.target === form.elements.name) event.target.setCustomValidity('');
  copyFallback.hidden = true;
  feedback.textContent = '';
});

form.querySelector('[data-compose]').addEventListener('click', () => {
  const data = inquiry();
  if (!data) return;
  feedback.textContent = '메일 앱에서 내용을 확인하고 보내기를 눌러 주세요.';
  location.href = `mailto:${recipient}?subject=${encodeURIComponent(data.subject)}&body=${encodeURIComponent(data.body)}`;
});

form.querySelector('[data-copy]').addEventListener('click', async () => {
  const data = inquiry();
  if (!data) return;
  const text = `받는 사람: ${recipient}\n제목: ${data.subject}\n\n${data.body}`;
  try {
    await navigator.clipboard.writeText(text);
    feedback.textContent = '문의 내용을 복사했습니다. 메일에 붙여넣어 보내 주세요.';
  } catch {
    const preview = copyFallback.querySelector('textarea');
    copyFallback.hidden = false;
    preview.value = text;
    preview.focus();
    preview.select();
    feedback.textContent = '선택된 문의 내용을 복사해 메일에 붙여넣어 주세요.';
  }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!endpoint || submit.disabled) return;
  const data = inquiry();
  if (!data) return;
  submit.disabled = true;
  feedback.textContent = '문의를 보내고 있습니다.';
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subject: data.subject, field: data.topic, request: data.request, name: data.name,
        contact: data.contact, message: data.note,
      }),
      signal: AbortSignal.timeout(12000),
    });
    const acknowledgement = await response.json();
    if (!response.ok || acknowledgement.ok !== true) throw new Error('문의 수신 미확인');
    form.reset();
    copyFallback.hidden = true;
    feedback.textContent = '문의가 접수되었습니다. 남겨 주신 연락처로 회신드리겠습니다.';
  } catch {
    feedback.textContent = '문의가 접수되었는지 확인하지 못했습니다. 잠시 뒤 다시 시도하거나 메일로 보내 주세요.';
  } finally {
    submit.disabled = false;
  }
});

submit.hidden = !endpoint;
form.querySelector('[data-contact-mode]').hidden = Boolean(endpoint);
form.hidden = false;
