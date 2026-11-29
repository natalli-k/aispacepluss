import { unzipSync, zipSync, strFromU8, strToU8 } from './vendor/fflate.js';

const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const sheetName = 'xl/worksheets/sheet1.xml';
const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const epoch = Date.UTC(1899, 11, 30);
const dayMs = 86_400_000;
const leapBoundary = Date.UTC(1900, 2, 1);

function element(parent, name) {
  return parent.getElementsByTagNameNS(ns, name)[0];
}

export async function loadLedger() {
  const reply = await fetch(new URL('./ledger-template.xlsx', import.meta.url));
  if (!reply.ok) throw new Error('Ledger template unavailable');
  const zip = unzipSync(new Uint8Array(await reply.arrayBuffer()));
  const template = new DOMParser().parseFromString(strFromU8(zip[sheetName]), 'application/xml');
  const sampleRow = template.getElementsByTagNameNS(ns, 'row')[1];
  const [serial, supplier, number, net, vat, total] = [...sampleRow.children]
    .map(cell => element(cell, 'v').textContent);
  const seed = {
    row: 2, date: new Date(epoch + Number(serial) * dayMs).toISOString().slice(0, 10), supplier, number,
    net: Number(net), vat: Number(vat), total: Number(total),
  };

  return {
    seed,
    create(rows) {
      const sheet = template.cloneNode(true);
      const data = element(sheet, 'sheetData');
      for (const record of rows) {
        const row = sheet.importNode(sampleRow, true);
        row.setAttribute('r', record.row);
        const midnight = Date.parse(record.date + 'T00:00:00Z');
        const date = (midnight - epoch) / dayMs - Number(midnight < leapBoundary);
        const values = [date, record.supplier, record.number, record.net, record.vat, record.total];
        [...row.children].forEach((cell, i) => {
          cell.setAttribute('r', String.fromCharCode(65 + i) + record.row);
          element(cell, 'v').textContent = String(values[i]);
        });
        data.append(row);
      }
      const newSheet = strToU8(new XMLSerializer().serializeToString(sheet));
      return new Blob([zipSync({ ...zip, [sheetName]: newSheet })], { type: mime });
    },
  };
}
