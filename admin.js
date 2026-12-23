(function () {
  "use strict";

  const CFG = window.PARTY_CONFIG;
  const STORAGE_KEY_STATUS = "xmas_rsvp_status_v1";
  const STORAGE_KEY_RECORD = "xmas_rsvp_my_record_v1";
  const STORAGE_KEY_RECORDS = "xmas_rsvp_all_records_v1";
  const COOKIE_STATUS = "xmas_rsvp_locked";

  const $ = (sel) => document.querySelector(sel);
  let records = [];

  function isCloudConfigured() {
    return Boolean(CFG.CLOUD_WEBHOOK_URL && CFG.CLOUD_WEBHOOK_URL.trim().startsWith("https://"));
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getLocalRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_RECORDS);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function totalBungalowsCount() {
    return CFG.bungalowGroups.reduce((sum, g) => sum + (g.end - g.start + 1), 0);
  }

  async function loadRecords() {
    const local = getLocalRecords();
    const dot = $("#cloud-dot");
    const statusText = $("#cloud-status-text");

    if (!isCloudConfigured()) {
      records = local;
      dot.classList.remove("live");
      statusText.textContent = "Local Preview Mode (paste Google Sheet URL in config.js for Cloud Sync)";
      renderDashboard();
      return;
    }

    statusText.textContent = "Syncing from Cloud Sheet...";
    try {
      const sep = CFG.CLOUD_WEBHOOK_URL.includes("?") ? "&" : "?";
      const res = await fetch(CFG.CLOUD_WEBHOOK_URL + sep + "t=" + Date.now(), {
        method: "GET",
        cache: "no-store"
      });
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.records)) {
        // Merge cloud records with any unsynced local ones by ID
        const byId = new Map();
        data.records.forEach((r) => byId.set(r.id, r));
        local.forEach((r) => { if (!byId.has(r.id)) byId.set(r.id, r); });
        records = Array.from(byId.values());
        dot.classList.add("live");
        statusText.textContent = "Connected to Cloud Sheet (" + data.records.length + " cloud rows)";
      } else {
        throw new Error("Bad response");
      }
    } catch {
      records = local;
      dot.classList.remove("live");
      statusText.textContent = "Cloud unreachable — showing local backup";
    }
    renderDashboard();
  }

  function computeStats(list) {
    const yesRows = list.filter((r) => r.attending === "Yes");
    const noRows = list.filter((r) => r.attending === "No");
    const adults = yesRows.reduce((s, r) => s + Number(r.adults || 0), 0);
    const kids = yesRows.reduce((s, r) => s + Number(r.children || 0), 0);
    const totalGuests = yesRows.reduce((s, r) => s + Number(r.totalGuests || 0), 0);
    const veg = yesRows.reduce((s, r) => s + Number(r.vegCount || 0), 0);
    const nonVeg = yesRows.reduce((s, r) => s + Number(r.nonVegCount || 0), 0);
    const hard = yesRows.reduce((s, r) => s + Number(r.hardDrinkCount || 0), 0);
    const soft = yesRows.reduce((s, r) => s + Number(r.softDrinkCount || 0), 0);
    const bungalowsYes = new Set(
      yesRows.map((r) => String(r.bungalow || "").toUpperCase()).filter((b) => b && b !== "-")
    );
    const bungalowsNo = new Set(
      noRows.map((r) => String(r.bungalow || "").toUpperCase()).filter((b) => b && b !== "-" && !bungalowsYes.has(b))
    );
    return { yesRows, noRows, adults, kids, totalGuests, veg, nonVeg, hard, soft, bungalowsYes, bungalowsNo };
  }

  function renderDashboard() {
    const st = computeStats(records);
    const totalUnits = totalBungalowsCount();

    $("#kpi-yes").textContent = st.bungalowsYes.size;
    $("#kpi-of-total").textContent = "of " + totalUnits + " total";
    $("#kpi-guests").textContent = st.totalGuests;
    $("#kpi-split-ac").textContent = st.adults + " Adults • " + st.kids + " Kids";
    $("#kpi-veg").textContent = st.veg + " / " + st.nonVeg;
    $("#kpi-drink").textContent = st.hard + " / " + st.soft;
    $("#kpi-declined").textContent = st.noRows.length + " declined";

    // Bungalow Status Map
    const map = $("#block-map");
    map.innerHTML = "";
    CFG.bungalowGroups.forEach((group) => {
      const row = document.createElement("div");
      row.className = "block-row";
      let html = '<span class="block-row-label">' + group.id + "</span>";
      for (let i = group.start; i <= group.end; i++) {
        const code = group.prefix + i;
        const cls = st.bungalowsYes.has(code)
          ? " yes"
          : (st.bungalowsNo.has(code) ? " no" : "");
        html += '<span class="unit-pill' + cls + '">' + code + "</span>";
      }
      row.innerHTML = html;
      map.appendChild(row);
    });

    // Gift Box Suggestions
    const sugList = $("#suggestion-list");
    const withSug = records.filter((r) => r.suggestion && String(r.suggestion).trim().length > 0);
    if (withSug.length === 0) {
      sugList.innerHTML = '<p class="empty-msg">No suggestions yet.</p>';
    } else {
      sugList.innerHTML = withSug.map((r) => (
        '<div class="suggestion-entry"><strong>' + escapeHtml(r.bungalow || "Guest") + ":</strong> " +
        escapeHtml(r.suggestion) + "</div>"
      )).join("");
    }

    // Table
    const tbody = $("#rsvp-tbody");
    if (records.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:18px;">No responses recorded yet.</td></tr>';
    } else {
      tbody.innerHTML = records.slice().reverse().map((r) => {
        const time = r.timestamp ? new Date(r.timestamp).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" }) : "-";
        const statusCls = r.attending === "Yes" ? "tag-yes" : "tag-no";
        const food = r.foodPreference === "Both"
          ? "Both (" + r.vegCount + "V/" + r.nonVegCount + "NV)"
          : (r.foodPreference || "-");
        const drink = r.drinkPreference === "Both"
          ? "Both (" + r.hardDrinkCount + "H/" + r.softDrinkCount + "S)"
          : (r.drinkPreference || "-");
        return (
          "<tr>" +
            "<td>" + escapeHtml(time) + "</td>" +
            '<td class="' + statusCls + '">' + escapeHtml(r.attending) + "</td>" +
            "<td><strong>" + escapeHtml(r.bungalow || "-") + "</strong></td>" +
            "<td>" + Number(r.adults || 0) + "</td>" +
            "<td>" + Number(r.children || 0) + "</td>" +
            "<td>" + Number(r.totalGuests || 0) + "</td>" +
            "<td>" + escapeHtml(food) + "</td>" +
            "<td>" + escapeHtml(drink) + "</td>" +
            "<td>" + escapeHtml(r.suggestion || "") + "</td>" +
          "</tr>"
        );
      }).join("");
    }
  }

  function buildRowsForExport() {
    return records.map((r) => ({
      "Submission ID": r.id || "",
      "Timestamp": r.timestamp || "",
      "Attending": r.attending || "",
      "Bungalow": r.bungalow || "-",
      "Block": r.block || "-",
      "Adults": Number(r.adults || 0),
      "Children": Number(r.children || 0),
      "Total Guests": Number(r.totalGuests || 0),
      "Food Preference": r.foodPreference || "-",
      "Veg Count": Number(r.vegCount || 0),
      "Non-Veg Count": Number(r.nonVegCount || 0),
      "Drink Preference": r.drinkPreference || "-",
      "Hard Drink Count": Number(r.hardDrinkCount || 0),
      "Soft Drink Count": Number(r.softDrinkCount || 0),
      "Gift Box Suggestion": r.suggestion || ""
    }));
  }

  function exportExcel() {
    const rows = buildRowsForExport();
    if (typeof window.XLSX === "undefined") {
      exportCSV();
      return;
    }

    const st = computeStats(records);
    const wb = window.XLSX.utils.book_new();

    // Sheet 1: All RSVP responses
    const wsRsvp = window.XLSX.utils.json_to_sheet(rows.length ? rows : [{ Note: "No responses yet" }]);
    window.XLSX.utils.book_append_sheet(wb, wsRsvp, "RSVP Responses");

    // Sheet 2: Summary totals for organizer/caterer
    const summaryRows = [
      { Metric: "Total Bungalows in Society", Value: totalBungalowsCount() },
      { Metric: "Bungalows Attending (Yes)", Value: st.bungalowsYes.size },
      { Metric: "Declined Responses (No)", Value: st.noRows.length },
      { Metric: "Total Adults", Value: st.adults },
      { Metric: "Total Children", Value: st.kids },
      { Metric: "Total Guests", Value: st.totalGuests },
      { Metric: "Veg Guest Count", Value: st.veg },
      { Metric: "Non-Veg Guest Count", Value: st.nonVeg },
      { Metric: "Hard Drink Guest Count", Value: st.hard },
      { Metric: "Soft Drink Guest Count", Value: st.soft }
    ];
    const wsSummary = window.XLSX.utils.json_to_sheet(summaryRows);
    window.XLSX.utils.book_append_sheet(wb, wsSummary, "Summary Totals");

    // Sheet 3: Party Menu Checklist
    const menuRows = [];
    CFG.menuCategories.forEach((cat) => {
      cat.items.forEach((item) => {
        menuRows.push({ Category: cat.name, Item: item.name, Note: item.note || "" });
      });
    });
    const wsMenu = window.XLSX.utils.json_to_sheet(menuRows);
    window.XLSX.utils.book_append_sheet(wb, wsMenu, "Menu Checklist");

    window.XLSX.writeFile(wb, "Christmas_Party_2026_RSVPs.xlsx");
  }

  function exportCSV() {
    const rows = buildRowsForExport();
    if (!rows.length) {
      alert("No responses to export yet.");
      return;
    }
    const headers = Object.keys(rows[0]);
    const csv = [
      headers.join(","),
      ...rows.map((row) => headers.map((h) => '"' + String(row[h]).replace(/"/g, '""') + '"').join(","))
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "Christmas_Party_2026_RSVPs.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function showFeedback(msg) {
    const el = $("#tool-feedback");
    el.textContent = msg;
    el.hidden = false;
    setTimeout(() => { el.hidden = true; }, 3500);
  }

  // Events
  $("#pin-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const entered = $("#pin-input").value.trim();
    if (entered === String(CFG.ADMIN_PIN)) {
      $("#pin-gate").hidden = true;
      $("#dashboard").hidden = false;
      $("#pin-error").hidden = true;
      loadRecords();
    } else {
      $("#pin-error").hidden = false;
    }
  });

  $("#btn-refresh").addEventListener("click", loadRecords);
  $("#btn-export-xlsx").addEventListener("click", exportExcel);
  $("#btn-export-csv").addEventListener("click", exportCSV);

  $("#btn-unlock-device").addEventListener("click", () => {
    localStorage.removeItem(STORAGE_KEY_STATUS);
    localStorage.removeItem(STORAGE_KEY_RECORD);
    document.cookie = COOKIE_STATUS + "=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/";
    showFeedback("This browser is unlocked! You can test the Guest View form again.");
  });

  $("#btn-clear-local").addEventListener("click", () => {
    localStorage.removeItem(STORAGE_KEY_RECORDS);
    loadRecords();
    showFeedback("Local preview cache cleared.");
  });
})();
