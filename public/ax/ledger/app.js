import { extractStatement, sameDocument, StatementError } from './statement.js';
import { loadLedger } from './workbook.js';

const panel = document.getElementById('purchase-ledger');
const form = panel.querySelector('form');
const input = form.querySelector('input[type="file"]');
const submit = form.querySelector('button[type="submit"]');
const sample = panel.querySelector('[data-ledger-sample]');
const status = panel.querySelector('[role="status"]');
const table = panel.querySelector('tbody');
const count = panel.querySelector('[data-ledger-count]');
const download = panel.querySelector('[data-ledger-download]');
const formatter = new Intl.NumberFormat('ko-KR');
const added = [];
let ledger;
let workbookUrl;
let busy = false;

function notice(text, isError = false) {
  status.textContent = text;
  status.classList.toggle('is-error', isError);
  status.hidden = false;
}

function render() {
  const rows = [ledger.seed, ...added];
  table.replaceChildren();
  for (const row of rows) {
    const line = table.insertRow();
    line.classList.toggle('ledger-added', row.row === added.at(-1)?.row);
    [row.row, row.date, row.supplier, row.number, row.net, row.vat, row.total].forEach((value, index) => {
      const cell = line.insertCell();
      cell.textContent = index >= 4 ? formatter.format(value) : value;
    });
  }
  count.textContent = `총 ${rows.length}건 · 단위 원`;
}

async function addStatement(getFile) {
  if (!ledger || busy) return;
  busy = true;
  submit.disabled = sample.disabled = input.disabled = true;
  notice('PDF를 읽고 있습니다.');
  try {
    const record = await extractStatement(await getFile());
    const same = [ledger.seed, ...added].find(row => sameDocument(row, record));
    if (same) {
      const equal = ['date', 'net', 'vat', 'total'].every(key => same[key] === record[key]);
      throw new StatementError(equal
        ? `이미 매입대장 ${same.row}행에 등록된 문서입니다.`
        : '같은 공급자와 문서번호로 등록된 행의 날짜 또는 금액이 다릅니다.');
    }
    const row = { row: added.length + 3, ...record };
    const nextUrl = URL.createObjectURL(ledger.create([...added, row]));
    if (workbookUrl) URL.revokeObjectURL(workbookUrl);
    workbookUrl = nextUrl;
    added.push(row);
    download.href = workbookUrl;
    download.hidden = false;
    render();
    notice(`매입대장 ${row.row}행에 1건을 추가했습니다.`);
  } catch (error) {
    notice(error instanceof StatementError ? error.message : '처리를 완료하지 못했습니다. 페이지를 새로 열어 다시 시도해 주세요.', true);
  } finally {
    busy = false;
    submit.disabled = sample.disabled = input.disabled = false;
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const file = input.files[0];
  if (file) addStatement(() => file);
});

sample.addEventListener('click', () => addStatement(async () => {
  const reply = await fetch(new URL('./sample-statement.pdf', import.meta.url));
  if (!reply.ok) throw new Error('Sample unavailable');
  return reply.blob();
}));

try {
  ledger = await loadLedger();
  render();
  submit.disabled = sample.disabled = input.disabled = false;
} catch {
  count.textContent = '';
  notice('예시 매입대장을 불러오지 못했습니다. 페이지를 새로 열어 주세요.', true);
}
