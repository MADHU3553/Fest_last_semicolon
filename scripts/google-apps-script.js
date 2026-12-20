// Paste this into Google Sheets -> Extensions -> Apps Script -> Deploy -> Web app (Execute as: Me, Who has access: Anyone)
// Then set the deployed Web app URL as GOOGLE_SHEET_WEBHOOK_URL in Render Environment Variables.

const HEADERS = [
  'Updated At', 'Event', 'Rank', 'Player #', 'Name', 'Registration',
  'College', 'Branch', 'Email', 'Mobile', 'Set', 'Status',
  'Score', 'Correct', 'Accuracy %', 'Total Seconds', 'Penalty Seconds',
  'Timed Out', 'Started At', 'Completed At', 'Answers'
];

function doPost(e) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);

  const payload = JSON.parse(e.postData.contents || '{}');
  const rows = Array.isArray(payload.rows) ? payload.rows : [];
  if (!rows.length) return ContentService.createTextOutput(JSON.stringify({ ok: true, count: 0 })).setMimeType(ContentService.MimeType.JSON);

  const lastRow = sheet.getLastRow();
  const regIndex = {};
  if (lastRow > 1) {
    const existingRegs = sheet.getRange(2, 6, lastRow - 1, 1).getValues();
    for (let i = 0; i < existingRegs.length; i++) {
      const key = String(existingRegs[i][0] || '').trim().toUpperCase();
      if (key) regIndex[key] = i + 2;
    }
  }

  for (const r of rows) {
    const values = [
      r.updatedAt || new Date().toISOString(), r.event || 'update', r.rank || '', r.playerNo || '',
      r.name || '', r.reg || '', r.college || '', r.branch || '', r.email || '', r.mobile || '',
      r.set || '', r.status || '', r.score ?? 0, r.correct ?? 0, r.accuracy ?? 0,
      r.seconds ?? 0, r.penaltySec ?? 0, r.timedOut ? 'YES' : 'NO',
      r.startedAt || '', r.completedAt || '', r.answers || ''
    ];
    const key = String(r.reg || '').trim().toUpperCase();
    if (key && regIndex[key]) {
      sheet.getRange(regIndex[key], 1, 1, HEADERS.length).setValues([values]);
    } else {
      sheet.appendRow(values);
      if (key) regIndex[key] = sheet.getLastRow();
    }
  }

  return ContentService.createTextOutput(JSON.stringify({ ok: true, count: rows.length })).setMimeType(ContentService.MimeType.JSON);
}
