export class StatementError extends Error {}

function field(lines, labels, pattern, label) {
  const expression = new RegExp(`^\\s*(?:${labels})(?:\\s*[:：]\\s*|\\s+)(${pattern})\\s*$`, 'u');
  const matches = new Set(lines.map(line => expression.exec(line)?.[1]?.trim()).filter(Boolean));
  if (matches.size !== 1) throw new StatementError(`${label}을(를) 한 값으로 읽지 못했습니다.`);
  return matches.values().next().value;
}

function amount(lines, labels, label) {
  const value = field(lines, labels, '(?:₩\\s*)?(?:[0-9]{1,3}(?:,[0-9]{3}){1,3}|[0-9]{1,12})(?:\\s*원)?', label);
  return Number(value.replace(/\D/g, ''));
}

function parseLines(lines) {
  if (!lines.join('').trim()) throw new StatementError('텍스트를 읽을 수 없습니다. 텍스트가 있는 PDF를 선택해 주세요.');
  if (!lines.some(line => /거래\s*명세\s*서/.test(line))) throw new StatementError('거래명세서 제목을 찾지 못했습니다.');

  const day = field(lines, '거래\\s*일자|작성\\s*일자|거래일', '\\d{4}\\s*[-./년]\\s*\\d{1,2}\\s*[-./월]\\s*\\d{1,2}\\s*일?\\.?', '거래일자');
  const [year, month, date] = day.match(/\d+/g);
  const isoDay = `${year}-${month.padStart(2, '0')}-${date.padStart(2, '0')}`;
  const parsed = new Date(isoDay + 'T00:00:00Z');
  if (Number(year) < 1900 || Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== isoDay) {
    throw new StatementError('거래일자가 올바르지 않습니다.');
  }

  const supplier = field(lines, '공급자\\s*상호|공급자|거래처명', '.{2,80}', '공급자 상호');
  if (/^[=+@-]|:|\s{3,}/.test(supplier)) throw new StatementError('공급자 상호가 다른 항목과 붙어 있어 확인이 필요합니다.');
  const number = field(lines, '문서\\s*번호|명세서\\s*번호', '[A-Za-z0-9][A-Za-z0-9._/-]{0,39}', '문서번호');
  const net = amount(lines, '공급가액\\s*합계|공급가액', '공급가액');
  const vat = amount(lines, '부가\\s*세\\s*합계|부가\\s*세|세액\\s*합계', '부가세');
  const total = amount(lines, '총\\s*합계|합계\\s*금액|거래\\s*합계', '합계금액');
  if (net + vat !== total) throw new StatementError('공급가액과 부가세를 더한 값이 PDF 합계와 다릅니다.');
  return { date: isoDay, supplier, number, net, vat, total };
}

function documentLines(items) {
  const words = items.flatMap(item => item.str?.trim()
    ? [{ text: item.str.trim(), x: item.transform[4], y: item.transform[5], width: item.width }]
    : []);
  words.sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const word of words) {
    const last = lines.at(-1);
    if (last && Math.abs(last[0].y - word.y) < 2) last.push(word);
    else lines.push([word]);
  }
  return lines.map(line => line.sort((a, b) => a.x - b.x)
    .reduce((result, word, i) => {
      if (!i) return word.text;
      const previous = line[i - 1];
      const gap = word.x - previous.x - previous.width;
      return result + (gap > 26 ? '   ' : ' ') + word.text;
    }, '').normalize('NFKC'));
}

export async function extractStatement(file) {
  if (file.size > 5 * 1024 * 1024) throw new StatementError('5 MB 이하의 PDF를 선택해 주세요.');
  const data = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(data.subarray(0, 5)) !== '%PDF-') {
    throw new StatementError('거래명세서 PDF를 선택해 주세요.');
  }
  const { getDocument, GlobalWorkerOptions } = await import('./vendor/pdf.js');
  GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.js', import.meta.url).href;
  const loading = getDocument({ data, stopAtErrors: true, useWasm: false, disableFontFace: true });
  try {
    const pdf = await loading.promise;
    if (pdf.numPages !== 1) throw new StatementError('거래명세서 PDF 한 페이지만 올려 주세요.');
    const page = await pdf.getPage(1);
    return parseLines(documentLines((await page.getTextContent()).items));
  } catch (error) {
    if (error instanceof StatementError) throw error;
    if (error.name === 'PasswordException') throw new StatementError('암호가 설정된 PDF는 읽을 수 없습니다.');
    throw new StatementError('PDF 내용을 읽을 수 없습니다.');
  } finally {
    await loading.destroy().catch(() => {});
  }
}

export function sameDocument(a, b) {
  const key = value => value.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  return key(a.supplier) === key(b.supplier) && key(a.number) === key(b.number);
}
