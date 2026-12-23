/**
 * Google Apps Script — Cloud Spreadsheet Database for Christmas Party RSVP
 * ------------------------------------------------------------------------
 * Stores every RSVP directly as a row in Google Sheets (which opens and
 * downloads natively as Microsoft Excel .xlsx format anytime!).
 *
 * SETUP:
 * 1. Create a new Google Sheet (e.g. "Christmas Party 2026 RSVPs").
 * 2. Go to Extensions -> Apps Script.
 * 3. Replace the default code with this entire file and click Save.
 * 4. Click Deploy -> New deployment -> Select type: Web app.
 * 5. Execute as: "Me", Who has access: "Anyone".
 * 6. Click Deploy, authorize permissions, and copy the Web App URL.
 * 7. Paste that URL into CLOUD_WEBHOOK_URL in config.js.
 */

const SHEET_NAME = "RSVPs";
const SUMMARY_SHEET_NAME = "Summary";

const HEADERS = [
  "Submission ID",
  "Timestamp",
  "Attending",
  "Bungalow",
  "Block",
  "Adults",
  "Children",
  "Total Guests",
  "Food Preference",
  "Veg Count",
  "Non-Veg Count",
  "Drink Preference",
  "Hard Drink Count",
  "Soft Drink Count",
  "Suggestions (Gift Box)",
  "Device ID"
];

function getOrCreateSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange.setFontWeight("bold");
    headerRange.setBackground("#133D33");
    headerRange.setFontColor("#FFF8E7");
    sheet.setFrozenRows(1);
    sheet.autoResizeColumns(1, HEADERS.length);
  }

  let summary = ss.getSheetByName(SUMMARY_SHEET_NAME);
  if (!summary) {
    summary = ss.insertSheet(SUMMARY_SHEET_NAME);
    const rows = [
      ["Christmas Party 2026 — Live Summary", "Value"],
      ["Total Responses", '=COUNTA(RSVPs!A2:A)'],
      ["Attending (Yes)", '=COUNTIF(RSVPs!C2:C,"Yes")'],
      ["Not Attending (No)", '=COUNTIF(RSVPs!C2:C,"No")'],
      ["Total Adults", '=SUMIF(RSVPs!C2:C,"Yes",RSVPs!F2:F)'],
      ["Total Children", '=SUMIF(RSVPs!C2:C,"Yes",RSVPs!G2:G)'],
      ["Total Guests (Adults + Kids)", '=SUMIF(RSVPs!C2:C,"Yes",RSVPs!H2:H)'],
      ["Veg Bungalows", '=COUNTIFS(RSVPs!C2:C,"Yes",RSVPs!I2:I,"Veg")'],
      ["Non-Veg Bungalows", '=COUNTIFS(RSVPs!C2:C,"Yes",RSVPs!I2:I,"Non-Veg")'],
      ["Both (Veg + Non-Veg)", '=COUNTIFS(RSVPs!C2:C,"Yes",RSVPs!I2:I,"Both")'],
      ["Total Veg Headcount", '=SUMIF(RSVPs!C2:C,"Yes",RSVPs!J2:J)'],
      ["Total Non-Veg Headcount", '=SUMIF(RSVPs!C2:C,"Yes",RSVPs!K2:K)'],
      ["Hard Drink Bungalows", '=COUNTIFS(RSVPs!C2:C,"Yes",RSVPs!L2:L,"Hard Drink")'],
      ["Soft Drink Bungalows", '=COUNTIFS(RSVPs!C2:C,"Yes",RSVPs!L2:L,"Soft Drink")'],
      ["Both (Hard + Soft)", '=COUNTIFS(RSVPs!C2:C,"Yes",RSVPs!L2:L,"Both")'],
      ["Total Hard Drink Headcount", '=SUMIF(RSVPs!C2:C,"Yes",RSVPs!M2:M)'],
      ["Total Soft Drink Headcount", '=SUMIF(RSVPs!C2:C,"Yes",RSVPs!N2:N)']
    ];
    summary.getRange(1, 1, rows.length, 2).setValues(rows);
    summary.getRange("A1:B1").setFontWeight("bold").setBackground("#C4283B").setFontColor("#FFFFFF");
    summary.setColumnWidth(1, 260);
    summary.setColumnWidth(2, 120);
  }

  return { ss, sheet, summary };
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const { sheet } = getOrCreateSheets();
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    const data = JSON.parse(raw);

    // Prevent duplicate responses for the same bungalow (both Yes and No)
    const bungalow = String(data.bungalow || "").toUpperCase().trim();
    if (bungalow && bungalow !== "-") {
      const lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        const existing = sheet.getRange(2, 4, lastRow - 1, 1).getValues();
        for (let i = 0; i < existing.length; i++) {
          if (String(existing[i][0]).toUpperCase().trim() === bungalow) {
            return jsonOutput({
              ok: false,
              duplicate: true,
              message: "Bungalow " + bungalow + " has already submitted a response."
            });
          }
        }
      }
    }

    const row = [
      data.id || Utilities.getUuid(),
      data.timestamp || new Date().toISOString(),
      data.attending || "No",
      bungalow || "-",
      bungalow ? bungalow.charAt(0) : "-",
      Number(data.adults || 0),
      Number(data.children || 0),
      Number(data.totalGuests || 0),
      data.foodPreference || "-",
      Number(data.vegCount || 0),
      Number(data.nonVegCount || 0),
      data.drinkPreference || "-",
      Number(data.hardDrinkCount || 0),
      Number(data.softDrinkCount || 0),
      data.suggestion || "",
      data.deviceId || ""
    ];

    sheet.appendRow(row);

    return jsonOutput({ ok: true, id: row[0] });
  } catch (err) {
    return jsonOutput({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  try {
    const { sheet } = getOrCreateSheets();
    const values = sheet.getDataRange().getValues();
    if (values.length <= 1) {
      return jsonOutput({ ok: true, records: [] });
    }
    const records = [];
    for (let i = 1; i < values.length; i++) {
      const r = values[i];
      records.push({
        id: String(r[0] || ""),
        timestamp: r[1] ? new Date(r[1]).toISOString() : "",
        attending: String(r[2] || ""),
        bungalow: String(r[3] || ""),
        block: String(r[4] || ""),
        adults: Number(r[5] || 0),
        children: Number(r[6] || 0),
        totalGuests: Number(r[7] || 0),
        foodPreference: String(r[8] || ""),
        vegCount: Number(r[9] || 0),
        nonVegCount: Number(r[10] || 0),
        drinkPreference: String(r[11] || ""),
        hardDrinkCount: Number(r[12] || 0),
        softDrinkCount: Number(r[13] || 0),
        suggestion: String(r[14] || ""),
        deviceId: String(r[15] || "")
      });
    }
    return jsonOutput({ ok: true, records: records });
  } catch (err) {
    return jsonOutput({ ok: false, error: String(err) });
  }
}

function jsonOutput(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
