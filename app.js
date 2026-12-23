(function () {
  "use strict";

  const CFG = window.PARTY_CONFIG;
  const STORAGE_KEY_STATUS = "xmas_rsvp_status_v1";
  const STORAGE_KEY_RECORD = "xmas_rsvp_my_record_v1";
  const STORAGE_KEY_RECORDS = "xmas_rsvp_all_records_v1";
  const STORAGE_KEY_DEVICE = "xmas_rsvp_device_id_v1";
  const STORAGE_KEY_MOTION = "xmas_rsvp_motion_paused_v1";
  const COOKIE_STATUS = "xmas_rsvp_locked";

  const state = {
    step: 1,
    attending: "Yes",
    activeBlock: "A",
    bungalow: "",
    adults: 1,
    children: 0,
    foodPreference: "",
    vegCount: 0,
    nonVegCount: 0,
    drinkPreference: "",
    hardDrinkCount: 0,
    softDrinkCount: 0,
    suggestion: "",
    giftOpened: false,
    bungalowStatus: new Map(),
    submitting: false
  };

  // --- Helpers ---
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function getDeviceId() {
    let id = localStorage.getItem(STORAGE_KEY_DEVICE);
    if (!id) {
      id = "dev_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem(STORAGE_KEY_DEVICE, id);
    }
    return id;
  }

  function setCookie(name, value, days) {
    const d = new Date();
    d.setTime(d.getTime() + days * 86400000);
    document.cookie = name + "=" + encodeURIComponent(value) + ";expires=" + d.toUTCString() + ";path=/;SameSite=Lax";
  }

  function getCookie(name) {
    const match = document.cookie.match(new RegExp("(^| )" + name + "=([^;]+)"));
    return match ? decodeURIComponent(match[2]) : "";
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

  function saveLocalRecord(record) {
    const all = getLocalRecords();
    all.push(record);
    localStorage.setItem(STORAGE_KEY_RECORDS, JSON.stringify(all));
  }

  function getLockStatus() {
    return localStorage.getItem(STORAGE_KEY_STATUS) || getCookie(COOKIE_STATUS) || "";
  }

  function setLockStatus(status) {
    localStorage.setItem(STORAGE_KEY_STATUS, status);
    setCookie(COOKIE_STATUS, status, 90);
  }

  function totalGuests() {
    return state.adults + state.children;
  }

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

  function popElement(el) {
    if (!el || document.body.classList.contains("motion-paused")) return;
    el.classList.remove("pop");
    void el.offsetWidth;
    el.classList.add("pop");
  }

  // --- Cloud Database Sync (Google Apps Script -> Excel / Sheet) ---
  function recordBungalowStatus(map, code, attending) {
    const clean = String(code || "").toUpperCase().trim();
    if (!clean || clean === "-") return;
    const prev = map.get(clean);
    if (attending === "Yes" || !prev) {
      map.set(clean, attending === "Yes" ? "Yes" : "No");
    }
  }

  async function loadTakenBungalows() {
    const statusMap = new Map();
    getLocalRecords().forEach((r) => {
      recordBungalowStatus(statusMap, r.bungalow, r.attending);
    });

    if (isCloudConfigured()) {
      try {
        const sep = CFG.CLOUD_WEBHOOK_URL.includes("?") ? "&" : "?";
        const res = await fetch(CFG.CLOUD_WEBHOOK_URL + sep + "t=" + Date.now(), {
          method: "GET",
          cache: "no-store"
        });
        const data = await res.json();
        if (data && data.ok && Array.isArray(data.records)) {
          data.records.forEach((r) => {
            recordBungalowStatus(statusMap, r.bungalow, r.attending);
          });
        }
      } catch {
        // Silently keep local data if offline or CORS restricted
      }
    }

    state.bungalowStatus = statusMap;
    if (state.bungalow && state.bungalowStatus.has(state.bungalow)) {
      state.bungalow = "";
    }
    if (state.step === 2) renderBungalowGrid();
  }

  async function pushToCloud(record) {
    if (!isCloudConfigured()) {
      return { synced: false, reason: "local-only" };
    }
    try {
      // text/plain avoids CORS preflight on Google Apps Script web apps
      const res = await fetch(CFG.CLOUD_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(record)
      });
      const data = await res.json();
      if (data && data.duplicate) {
        return { synced: false, duplicate: true, message: data.message };
      }
      return { synced: Boolean(data && data.ok) };
    } catch {
      return { synced: false, reason: "network" };
    }
  }

  // --- Navigation ---
  function showStep(targetStep, direction = "forward") {
    const prev = state.step;
    state.step = targetStep;

    $$(".step-card").forEach((card) => {
      const match = String(card.dataset.step) === String(targetStep);
      card.hidden = !match;
      card.classList.remove("active", "enter-forward", "enter-backward");
      if (match) {
        card.classList.add("active");
        if (prev !== targetStep) {
          card.classList.add(direction === "backward" ? "enter-backward" : "enter-forward");
        }
      }
    });

    const isFormStep = typeof targetStep === "number" && targetStep >= 2 && targetStep <= 6;
    const isDeclineStep = state.attending === "No" && targetStep === 2;
    $("#btn-back").hidden = !isFormStep;
    $("#step-indicator").hidden = !isFormStep || isDeclineStep;

    if (isFormStep && !isDeclineStep) {
      const displayNum = targetStep - 1;
      $("#step-label").textContent = "Step " + displayNum + " of 5";
      $$(".bauble").forEach((b) => {
        const s = Number(b.dataset.for);
        b.classList.toggle("done", s < targetStep);
        b.classList.toggle("active", s === targetStep);
      });
    }

    if (targetStep === 2) {
      if (state.attending === "No") {
        $("#step2-kicker").textContent = "Can't Make It • Location";
        $("#step2-desc").textContent = "Select your bungalow so everyone knows you won't be attending.";
        $("#btn-step2-label").textContent = "Confirm Not Coming";
      } else {
        $("#step2-kicker").textContent = "Step 1 • Location";
        $("#step2-desc").textContent = "Choose your block and tap your bungalow number.";
        $("#btn-step2-label").textContent = "Continue";
      }
      renderBlockTabs();
      renderBungalowGrid();
    } else if (targetStep === 3) {
      $("#badge-bungalow-s3").textContent = "Bungalow " + state.bungalow;
      updateGuestUI();
    } else if (targetStep === 4) {
      const total = totalGuests();
      $("#badge-guests-s4").textContent = total + (total === 1 ? " guest" : " guests");
      syncFoodCountsToTotal();
      updateFoodSplitUI();
    } else if (targetStep === 5) {
      syncDrinkCountsToTotal();
      updateDrinkSplitUI();
    } else if (targetStep === 6) {
      updateSubmitSummary();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // --- Screen 2: Bungalows (A1-A3, B1-B8, C1-C13, D1-D4, E1-E7) ---
  function renderBlockTabs() {
    const tabs = $("#block-tabs");
    tabs.innerHTML = "";
    CFG.bungalowGroups.forEach((group) => {
      const count = group.end - group.start + 1;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "block-tab" + (state.activeBlock === group.id ? " active" : "");
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(state.activeBlock === group.id));
      btn.innerHTML = "<span>" + group.id + "</span><small>" + count + " homes</small>";
      btn.addEventListener("click", () => {
        state.activeBlock = group.id;
        renderBlockTabs();
        renderBungalowGrid();
      });
      tabs.appendChild(btn);
    });
  }

  let activePopEl = null;
  let activePopTimer = null;

  function dismissBungalowPop() {
    if (activePopTimer) {
      clearTimeout(activePopTimer);
      activePopTimer = null;
    }
    if (activePopEl) {
      activePopEl.remove();
      activePopEl = null;
    }
  }

  function showBungalowPop(btn, code, status) {
    dismissBungalowPop();

    // Gentle jingle shake on the tapped bungalow button
    btn.classList.remove("jingle-shake");
    void btn.offsetWidth;
    btn.classList.add("jingle-shake");

    const isDeclined = status === "No";
    const pop = document.createElement("div");
    pop.className = "bungalow-pop" + (isDeclined ? " is-declined" : "");
    pop.setAttribute("role", "status");
    pop.setAttribute("aria-live", "polite");

    const iconSvg = isDeclined
      ? '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"/></svg>'
      : '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10.3 21a2 2 0 0 0 3.4 0"/><path d="M12 2v2"/></svg>';

    const titleText = isDeclined
      ? "Bungalow " + code + " • Not Coming"
      : "Bungalow " + code + " • Already Filled";
    const bodyText = isDeclined
      ? "Already marked not coming by your family member."
      : "Already filled out by your family member!";

    pop.innerHTML =
      '<div class="pop-sparkles" aria-hidden="true"><i>✦</i><i>❄</i><i>★</i><i>✦</i></div>' +
      '<div class="pop-badge-icon" aria-hidden="true">' + iconSvg + "</div>" +
      '<div class="pop-copy"><strong>' + escapeHtml(titleText) + "</strong><span>" + escapeHtml(bodyText) + "</span></div>";

    document.body.appendChild(pop);

    // Position anchored to the tapped bungalow button, clamped within viewport
    const btnRect = btn.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const margin = 12;
    const btnCenterX = btnRect.left + btnRect.width / 2;

    let left = btnCenterX - popRect.width / 2;
    left = Math.max(margin, Math.min(window.innerWidth - popRect.width - margin, left));

    let top = btnRect.top - popRect.height - 12;
    let placedBelow = false;
    if (top < 46) {
      top = btnRect.bottom + 12;
      placedBelow = true;
    }

    const arrowX = Math.max(18, Math.min(popRect.width - 18, btnCenterX - left));
    pop.style.left = left + "px";
    pop.style.top = top + "px";
    pop.style.setProperty("--arrow-x", arrowX + "px");
    if (placedBelow) pop.classList.add("below");

    activePopEl = pop;
    activePopTimer = setTimeout(() => {
      if (!activePopEl) return;
      const el = activePopEl;
      el.classList.add("fade-away");
      setTimeout(() => {
        if (activePopEl === el) activePopEl = null;
        el.remove();
      }, 360);
    }, 3100);
  }

  function renderBungalowGrid() {
    dismissBungalowPop();
    const group = CFG.bungalowGroups.find((g) => g.id === state.activeBlock) || CFG.bungalowGroups[0];
    const grid = $("#bungalow-grid");
    grid.innerHTML = "";

    for (let i = group.start; i <= group.end; i++) {
      const code = group.prefix + i;
      const unitStatus = state.bungalowStatus.get(code) || "";
      const isFilled = unitStatus === "Yes";
      const isDeclined = unitStatus === "No";
      const isTaken = isFilled || isDeclined;
      const isSelected = !isTaken && state.bungalow === code;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bungalow-btn" +
        (isSelected ? " selected" : "") +
        (isFilled ? " taken-yes" : "") +
        (isDeclined ? " taken-no" : "");

      if (isTaken) {
        // Use aria-disabled instead of native disabled so taps can show the festive pop-out message
        btn.setAttribute("aria-disabled", "true");
      }

      if (isFilled) {
        btn.innerHTML = "<span>" + code + "</span><small>Filled</small>";
        btn.setAttribute("aria-label", code + ", already filled out by your family member");
      } else if (isDeclined) {
        btn.innerHTML = "<span>" + code + "</span><small>Not Coming</small>";
        btn.setAttribute("aria-label", code + ", marked not coming by your family member");
      } else {
        btn.innerHTML = "<span>" + code + "</span>";
      }

      btn.setAttribute("aria-pressed", String(isSelected));
      btn.addEventListener("click", () => {
        if (isTaken) {
          showBungalowPop(btn, code, unitStatus);
          return;
        }
        dismissBungalowPop();
        state.bungalow = code;
        $("#bungalow-selected-text").textContent = code;
        $("#bungalow-selected-banner").hidden = false;
        $("#btn-step2-next").disabled = false;
        renderBungalowGrid();
      });
      grid.appendChild(btn);
    }

    if (state.bungalow && !state.bungalowStatus.has(state.bungalow)) {
      $("#bungalow-selected-text").textContent = state.bungalow;
      $("#bungalow-selected-banner").hidden = false;
      $("#btn-step2-next").disabled = false;
    } else {
      $("#bungalow-selected-banner").hidden = true;
      $("#btn-step2-next").disabled = true;
    }
  }

  // --- Screen 3: Adults & Children ---
  function updateGuestUI() {
    $("#count-adults").textContent = state.adults;
    $("#count-children").textContent = state.children;
    const total = totalGuests();
    $("#count-total").textContent = total;
    $("#error-step3").hidden = total >= 1;
    $("#btn-step3-next").disabled = total < 1;
  }

  // --- Screen 4: Food ---
  function syncFoodCountsToTotal() {
    const total = totalGuests();
    if (state.foodPreference === "Veg") {
      state.vegCount = total;
      state.nonVegCount = 0;
    } else if (state.foodPreference === "Non-Veg") {
      state.vegCount = 0;
      state.nonVegCount = total;
    } else if (state.foodPreference === "Both") {
      if (state.vegCount + state.nonVegCount !== total || state.vegCount < 1 || state.nonVegCount < 1) {
        if (total >= 2) {
          state.vegCount = Math.ceil(total / 2);
          state.nonVegCount = total - state.vegCount;
        } else {
          state.vegCount = 1;
          state.nonVegCount = 0;
        }
      }
    }
  }

  function updateFoodSplitUI() {
    const total = totalGuests();
    const showSplit = state.foodPreference === "Both" && total >= 2;
    $("#food-split-panel").hidden = !showSplit;
    $("#food-split-total").textContent = total;
    $("#count-veg").textContent = state.vegCount;
    $("#count-nonveg").textContent = state.nonVegCount;
  }

  // --- Screen 5: Drinks ---
  function syncDrinkCountsToTotal() {
    const total = totalGuests();
    if (state.drinkPreference === "Hard Drink") {
      state.hardDrinkCount = total;
      state.softDrinkCount = 0;
    } else if (state.drinkPreference === "Soft Drink") {
      state.hardDrinkCount = 0;
      state.softDrinkCount = total;
    } else if (state.drinkPreference === "Both") {
      if (state.hardDrinkCount + state.softDrinkCount !== total || state.hardDrinkCount < 1 || state.softDrinkCount < 1) {
        if (total >= 2) {
          const suggestedSoft = state.children > 0 ? Math.min(state.children, total - 1) : Math.floor(total / 2);
          state.softDrinkCount = Math.max(1, suggestedSoft);
          state.hardDrinkCount = total - state.softDrinkCount;
        } else {
          state.hardDrinkCount = 1;
          state.softDrinkCount = 0;
        }
      }
    }
  }

  function updateDrinkSplitUI() {
    const total = totalGuests();
    const showSplit = state.drinkPreference === "Both" && total >= 2;
    $("#drink-split-panel").hidden = !showSplit;
    $("#drink-split-total").textContent = total;
    $("#count-hard").textContent = state.hardDrinkCount;
    $("#count-soft").textContent = state.softDrinkCount;
  }

  // --- Screen 6: Menu & Gift Box ---
  function renderMenu() {
    const container = $("#menu-container");
    container.innerHTML = "";
    CFG.menuCategories.forEach((cat) => {
      const box = document.createElement("div");
      box.className = "glass-panel menu-group";

      const itemsHtml = cat.items.map((item) => {
        let dotClass = "mini-neutral";
        if (item.tag === "veg") dotClass = "mini-veg";
        if (item.tag === "non-veg") dotClass = "mini-nonveg";
        return (
          '<li class="menu-item">' +
            '<span class="menu-item-name"><span class="mini-dot ' + dotClass + '" aria-hidden="true"></span>' + escapeHtml(item.name) + "</span>" +
            '<span class="menu-item-note">' + escapeHtml(item.note || "") + "</span>" +
          "</li>"
        );
      }).join("");

      box.innerHTML =
        '<h3 class="menu-group-title">' + escapeHtml(cat.name) + "</h3>" +
        '<ul class="menu-list">' + itemsHtml + "</ul>";

      container.appendChild(box);
    });
  }

  function toggleGiftBox(forceState) {
    const open = typeof forceState === "boolean" ? forceState : !state.giftOpened;
    state.giftOpened = open;
    const section = $("#gift-section");
    section.classList.toggle("open", open);
    $("#gift-box-btn").setAttribute("aria-expanded", String(open));
    $("#suggestion-card").hidden = !open;
    if (open) {
      setTimeout(() => $("#suggestion-input").focus(), 220);
    }
  }

  function updateSubmitSummary() {
    const total = totalGuests();
    $("#submit-summary").textContent =
      "Bungalow " + state.bungalow + " • " + total + (total === 1 ? " Guest" : " Guests") +
      " • " + state.foodPreference + " • " + state.drinkPreference;
  }

  // --- Ticket Rendering ---
  function renderConfirmedTicket(record, synced) {
    const total = Number(record.totalGuests || 0);
    const foodLine = record.foodPreference === "Both"
      ? "Both (Veg: " + record.vegCount + ", Non-Veg: " + record.nonVegCount + ")"
      : record.foodPreference;
    const drinkLine = record.drinkPreference === "Both"
      ? "Both (Hard: " + record.hardDrinkCount + ", Soft: " + record.softDrinkCount + ")"
      : record.drinkPreference;

    $("#ticket-event-info").textContent = CFG.dateText + " • " + CFG.timeText;

    let html =
      '<div class="ticket-field"><span>Bungalow</span><strong>' + escapeHtml(record.bungalow) + "</strong></div>" +
      '<div class="ticket-field"><span>Total Guests</span><strong>' + total + " (" + record.adults + "A, " + record.children + "C)</strong></div>" +
      '<div class="ticket-field"><span>Food</span><strong>' + escapeHtml(foodLine) + "</strong></div>" +
      '<div class="ticket-field"><span>Drinks</span><strong>' + escapeHtml(drinkLine) + "</strong></div>";

    if (record.suggestion) {
      html += '<div class="ticket-field full"><span>Gift Box Suggestion</span><strong>' + escapeHtml(record.suggestion) + "</strong></div>";
    }

    $("#ticket-details").innerHTML = html;

    const badge = $("#sync-badge");
    if (synced) {
      badge.textContent = "Saved to Cloud Sheet";
      badge.classList.remove("local");
    } else if (isCloudConfigured()) {
      badge.textContent = "Saved locally (offline)";
      badge.classList.add("local");
    } else {
      badge.textContent = "Saved locally (demo mode)";
      badge.classList.add("local");
    }
  }

  // --- Event Binding ---
  function bindEvents() {
    // Hydrate config text
    $("#event-title").textContent = CFG.title;
    $("#event-year").textContent = CFG.year;
    $("#event-tagline").textContent = CFG.tagline;
    $("#meta-date").textContent = CFG.dateText;
    $("#meta-time").textContent = CFG.timeText;

    // Motion pause/play
    const savedMotionPaused = localStorage.getItem(STORAGE_KEY_MOTION) === "1";
    applyMotionPaused(savedMotionPaused);
    $("#btn-motion").addEventListener("click", () => {
      const next = !document.body.classList.contains("motion-paused");
      localStorage.setItem(STORAGE_KEY_MOTION, next ? "1" : "0");
      applyMotionPaused(next);
    });

    // Back button
    $("#btn-back").addEventListener("click", () => {
      dismissBungalowPop();
      if (state.step > 1 && state.step <= 6) {
        showStep(state.step - 1, "backward");
      }
    });

    // Dismiss pop-out bubble on scroll
    window.addEventListener("scroll", dismissBungalowPop, { passive: true });

    // Screen 1: Yes / No (both go to Screen 2 to pick bungalow first)
    $("#btn-rsvp-yes").addEventListener("click", () => {
      state.attending = "Yes";
      state.bungalow = "";
      showStep(2, "forward");
    });

    const dialogNo = $("#dialog-confirm-no");
    $("#btn-rsvp-no").addEventListener("click", () => {
      state.attending = "No";
      state.bungalow = "";
      showStep(2, "forward");
    });
    $("#btn-cancel-no").addEventListener("click", () => dialogNo.close());
    $("#btn-confirm-no").addEventListener("click", () => {
      dialogNo.close();
      handleDeclineConfirmed();
    });

    // Step Next Buttons
    $("#btn-step2-next").addEventListener("click", () => {
      if (!state.bungalow || state.bungalowStatus.has(state.bungalow)) return;
      if (state.attending === "No") {
        $("#dialog-no-body").innerHTML =
          "Once you confirm <strong>No</strong> for <strong>Bungalow " + escapeHtml(state.bungalow) +
          "</strong>, it will show in <strong>red (Not Coming)</strong> for others and you won't be able to enter again from this device.";
        if (typeof dialogNo.showModal === "function") {
          dialogNo.showModal();
        } else {
          handleDeclineConfirmed();
        }
      } else {
        showStep(3, "forward");
      }
    });

    $("#btn-step3-next").addEventListener("click", () => {
      if (totalGuests() >= 1) showStep(4, "forward");
    });

    $("#btn-step4-next").addEventListener("click", () => {
      if (state.foodPreference) showStep(5, "forward");
    });

    $("#btn-step5-next").addEventListener("click", () => {
      if (state.drinkPreference) showStep(6, "forward");
    });

    // Guest Count Steppers
    $$(".stepper-btn[data-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.target;
        const delta = Number(btn.dataset.delta);
        const min = target === "adults" ? 0 : 0;
        const nextVal = Math.max(min, Math.min(25, state[target] + delta));
        state[target] = nextVal;
        updateGuestUI();
        popElement(target === "adults" ? $("#count-adults") : $("#count-children"));
        popElement($("#count-total"));
      });
    });

    // Split Steppers (Veg/Non-Veg & Hard/Soft)
    $$(".stepper-btn[data-split]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kind = btn.dataset.split;
        const delta = Number(btn.dataset.delta);
        const total = totalGuests();
        if (kind === "veg") {
          const next = Math.max(1, Math.min(total - 1, state.vegCount + delta));
          state.vegCount = next;
          state.nonVegCount = total - next;
          updateFoodSplitUI();
          popElement($("#count-veg"));
        } else if (kind === "nonveg") {
          const next = Math.max(1, Math.min(total - 1, state.nonVegCount + delta));
          state.nonVegCount = next;
          state.vegCount = total - next;
          updateFoodSplitUI();
          popElement($("#count-nonveg"));
        } else if (kind === "hard") {
          const next = Math.max(1, Math.min(total - 1, state.hardDrinkCount + delta));
          state.hardDrinkCount = next;
          state.softDrinkCount = total - next;
          updateDrinkSplitUI();
          popElement($("#count-hard"));
        } else if (kind === "soft") {
          const next = Math.max(1, Math.min(total - 1, state.softDrinkCount + delta));
          state.softDrinkCount = next;
          state.hardDrinkCount = total - next;
          updateDrinkSplitUI();
          popElement($("#count-soft"));
        }
      });
    });

    // Food Choice Cards
    $$(".choice-card[data-food]").forEach((card) => {
      card.addEventListener("click", () => {
        state.foodPreference = card.dataset.food;
        $$(".choice-card[data-food]").forEach((c) => {
          const sel = c === card;
          c.classList.toggle("selected", sel);
          c.setAttribute("aria-checked", String(sel));
        });
        syncFoodCountsToTotal();
        updateFoodSplitUI();
        $("#btn-step4-next").disabled = false;
      });
    });

    // Drink Choice Cards
    $$(".choice-card[data-drink]").forEach((card) => {
      card.addEventListener("click", () => {
        state.drinkPreference = card.dataset.drink;
        $$(".choice-card[data-drink]").forEach((c) => {
          const sel = c === card;
          c.classList.toggle("selected", sel);
          c.setAttribute("aria-checked", String(sel));
        });
        syncDrinkCountsToTotal();
        updateDrinkSplitUI();
        $("#btn-step5-next").disabled = false;
      });
    });

    // Gift Box Toggle
    $("#gift-box-btn").addEventListener("click", () => toggleGiftBox());
    $("#btn-close-gift").addEventListener("click", () => toggleGiftBox(false));

    $("#suggestion-input").addEventListener("input", (e) => {
      state.suggestion = e.target.value.trim();
      $("#char-count").textContent = e.target.value.length + " / 400";
    });

    // Final Submit
    $("#btn-submit").addEventListener("click", handleSubmitRSVP);
  }

  function renderDeclinedCard(bungalow) {
    const el = $("#declined-text");
    if (!el) return;
    if (bungalow && bungalow !== "-") {
      el.innerHTML =
        "Thank you for letting us know! <strong>Bungalow " + escapeHtml(bungalow) +
        "</strong> has been marked as <strong>Not Coming</strong> and you won't need to fill the form again.";
    } else {
      el.textContent =
        "Thank you for letting us know. Your response has been recorded and you won't need to fill the form again.";
    }
  }

  async function handleDeclineConfirmed() {
    const code = state.bungalow || "-";
    const record = {
      id: "rsvp_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6),
      timestamp: new Date().toISOString(),
      attending: "No",
      bungalow: code,
      block: code !== "-" ? code.charAt(0) : "-",
      adults: 0,
      children: 0,
      totalGuests: 0,
      foodPreference: "-",
      vegCount: 0,
      nonVegCount: 0,
      drinkPreference: "-",
      hardDrinkCount: 0,
      softDrinkCount: 0,
      suggestion: "",
      deviceId: getDeviceId()
    };

    if (code !== "-") state.bungalowStatus.set(code, "No");
    renderDeclinedCard(code);
    setLockStatus("declined");
    saveLocalRecord(record);
    localStorage.setItem(STORAGE_KEY_RECORD, JSON.stringify({ record, synced: false }));
    showStep("declined", "forward");
    const result = await pushToCloud(record);
    localStorage.setItem(STORAGE_KEY_RECORD, JSON.stringify({ record, synced: result.synced }));
  }

  async function handleSubmitRSVP() {
    if (state.submitting) return;
    state.submitting = true;
    const submitBtn = $("#btn-submit");
    const errEl = $("#error-step6");
    errEl.hidden = true;
    submitBtn.disabled = true;
    submitBtn.querySelector(".btn-label").textContent = "Saving RSVP...";
    submitBtn.querySelector(".spinner").hidden = false;

    syncFoodCountsToTotal();
    syncDrinkCountsToTotal();

    const record = {
      id: "rsvp_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6),
      timestamp: new Date().toISOString(),
      attending: "Yes",
      bungalow: state.bungalow,
      block: state.bungalow.charAt(0),
      adults: state.adults,
      children: state.children,
      totalGuests: totalGuests(),
      foodPreference: state.foodPreference,
      vegCount: state.vegCount,
      nonVegCount: state.nonVegCount,
      drinkPreference: state.drinkPreference,
      hardDrinkCount: state.hardDrinkCount,
      softDrinkCount: state.softDrinkCount,
      suggestion: $("#suggestion-input").value.trim(),
      deviceId: getDeviceId()
    };

    const cloudRes = await pushToCloud(record);
    if (cloudRes.duplicate) {
      state.submitting = false;
      submitBtn.disabled = false;
      submitBtn.querySelector(".btn-label").textContent = "Confirm My RSVP";
      submitBtn.querySelector(".spinner").hidden = true;
      errEl.textContent = cloudRes.message || "This bungalow has already submitted an RSVP.";
      errEl.hidden = false;
      state.bungalowStatus.set(state.bungalow, "Yes");
      return;
    }

    saveLocalRecord(record);
    setLockStatus("submitted");
    localStorage.setItem(STORAGE_KEY_RECORD, JSON.stringify({ record, synced: cloudRes.synced }));
    state.bungalowStatus.set(state.bungalow, "Yes");

    renderConfirmedTicket(record, cloudRes.synced);
    showStep("confirmed", "forward");
    launchConfetti();
    state.submitting = false;
  }

  // --- Snow & Motion Engine ---
  let snowRaf = null;
  let snowflakes = [];

  function applyMotionPaused(paused) {
    document.body.classList.toggle("motion-paused", paused);
    $("#icon-motion-pause").hidden = paused;
    $("#icon-motion-play").hidden = !paused;
    $("#btn-motion").setAttribute("aria-label", paused ? "Play snow and lights" : "Pause snow and lights");
  }

  function initSnow() {
    const canvas = $("#snow-canvas");
    const ctx = canvas.getContext("2d");
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = width < 500 ? 48 : 80;
      snowflakes = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 2.6 + 0.9,
        vy: Math.random() * 0.9 + 0.35,
        vx: Math.random() * 0.4 - 0.2,
        phase: Math.random() * Math.PI * 2,
        alpha: Math.random() * 0.55 + 0.25
      }));
    }

    function drawStatic() {
      ctx.clearRect(0, 0, width, height);
      snowflakes.forEach((f) => {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 250, 240, " + f.alpha + ")";
        ctx.fill();
      });
    }

    function frame() {
      if (!document.body.classList.contains("motion-paused") && !prefersReduced) {
        ctx.clearRect(0, 0, width, height);
        for (const f of snowflakes) {
          f.phase += 0.012;
          f.y += f.vy;
          f.x += f.vx + Math.sin(f.phase) * 0.35;
          if (f.y > height + 8) { f.y = -8; f.x = Math.random() * width; }
          if (f.x > width + 8) f.x = -8;
          if (f.x < -8) f.x = width + 8;

          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255, 250, 240, " + f.alpha + ")";
          ctx.fill();
        }
      }
      snowRaf = requestAnimationFrame(frame);
    }

    window.addEventListener("resize", () => {
      resize();
      if (prefersReduced || document.body.classList.contains("motion-paused")) drawStatic();
    });

    resize();
    if (prefersReduced) {
      drawStatic();
    } else {
      frame();
    }
  }

  function launchConfetti() {
    if (document.body.classList.contains("motion-paused") ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const canvas = $("#confetti-canvas");
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ["#f5c86b", "#e03c4e", "#2ab673", "#fff5d6", "#ff8e9b"];
    const pieces = Array.from({ length: 75 }, () => ({
      x: w / 2 + (Math.random() - 0.5) * 60,
      y: h * 0.32,
      vx: (Math.random() - 0.5) * 11,
      vy: Math.random() * -11 - 3,
      size: Math.random() * 7 + 4,
      rot: Math.random() * 360,
      vrot: (Math.random() - 0.5) * 10,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1
    }));

    const start = performance.now();
    function tick(now) {
      const elapsed = now - start;
      ctx.clearRect(0, 0, w, h);
      let alive = 0;
      for (const p of pieces) {
        p.vy += 0.24;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        if (elapsed > 1800) p.alpha -= 0.025;
        if (p.alpha > 0 && p.y < h + 20) {
          alive++;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.translate(p.x, p.y);
          ctx.rotate((p.rot * Math.PI) / 180);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.6);
          ctx.restore();
        }
      }
      if (alive > 0 && elapsed < 3600) {
        requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    }
    requestAnimationFrame(tick);
  }

  // --- Init ---
  function init() {
    renderMenu();
    bindEvents();
    initSnow();
    loadTakenBungalows();

    // Enforce lockout if this device already responded
    const status = getLockStatus();
    if (status === "declined") {
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_RECORD) || "{}");
        if (saved && saved.record) renderDeclinedCard(saved.record.bungalow);
      } catch {
        // Keep default thank-you copy
      }
      showStep("declined", "forward");
    } else if (status === "submitted") {
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_RECORD) || "{}");
        if (saved && saved.record) {
          renderConfirmedTicket(saved.record, Boolean(saved.synced));
          showStep("confirmed", "forward");
          return;
        }
      } catch {
        // Fallback to declined lock if storage got corrupted
      }
      showStep("declined", "forward");
    } else {
      showStep(1, "forward");
    }
  }

  init();
})();
