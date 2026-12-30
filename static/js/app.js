(function () {
    "use strict";

    /* =====================================================
       MOUNT AERO SHARDS BACKGROUND
       ===================================================== */

    const bgEl = document.getElementById("aeroShardsBg");
    if (bgEl && typeof window.mountAeroShards === "function") {
        window.mountAeroShards(bgEl, {
            shardColor: "#896ABD",
            accentColor: "#A855F7",
            backgroundColor: "transparent",
            placement: "full",
            material: "glass",
            markers: "plus",
            count: 1300,
            depthOfField: 0.75,
            vignette: 0.3,
            mouseInteraction: true,
            pulseOnClick: true,
            holdToGather: true
        });
    }

    /* =====================================================
       MOUNT TARGET CURSOR (desktop fine pointers only)
       ===================================================== */

    if (typeof window.mountTargetCursor === "function") {
        window.mountTargetCursor({
            targetSelector:
                ".cursor-target, button, a, input, textarea, select, .chip, .swatch, .stat-card, .note-card, .preview-note, .home-tag, .home-navbar, .empty-state",
            cursorColor: "#ffffff",
            cursorColorOnTarget: "#e9d5ff",
            spinDuration: 2,
            hoverDuration: 0.18,
            parallaxOn: true,
            hideDefaultCursor: true,
            size: 36,
            cornerSize: 12,
            thickness: 3,
            padding: 6,
            matchRadius: true,
            dotSize: 4,
            blendMode: "difference",
            showLabel: true,
            clickEffect: true
        });
    }

    /* =====================================================
       STATE
       ===================================================== */

    let notes = [];
    let activeColorFilter = "all";
    let searchQuery = "";
    let editingId = null;
    let selectedSwatch = "yellow";
    let isNavigating = false;
    let isClosingModal = false;
    let activeSuggestionIdx = -1;
    let currentSuggestions = [];

    // Dashboard state
    let dashPeriod = "week"; // "week" | "month" | "year"
    let dashOffset = 0; // 0 = current, -1 = previous, ...
    let dashChartType = "bar"; // "bar" | "line"
    let trendChartInstance = null;
    let colorChartInstance = null;

    const COLOR_META = {
        yellow: { name: "Amber", hex: "#f4d35e" },
        mint: { name: "Mint", hex: "#93dcc4" },
        blush: { name: "Blush", hex: "#f2a8b3" },
        sky: { name: "Sky", hex: "#8fc8ec" },
        lavender: { name: "Lavender", hex: "#cba9e6" },
        peach: { name: "Peach", hex: "#f5b168" }
    };

    /* =====================================================
       DOM ELEMENTS
       ===================================================== */

    const homePage = document.getElementById("homePage");
    const workspacePage = document.getElementById("workspacePage");
    const dashboardPage = document.getElementById("dashboardPage");
    const archivePage = document.getElementById("archivePage");
    const openWorkspaceBtn = document.getElementById("openWorkspaceBtn");
    const backHomeBtn = document.getElementById("backHomeBtn");
    const openDashboardBtn = document.getElementById("openDashboardBtn");
    const backBoardBtn = document.getElementById("backBoardBtn");
    const openArchiveFromDashBtn = document.getElementById("openArchiveFromDashBtn");
    const openArchiveBtn = document.getElementById("openArchiveBtn");
    const openArchiveBtnLabel = document.getElementById("openArchiveBtnLabel");
    const archiveCtaSub = document.getElementById("archiveCtaSub");
    const backDashFromArchiveBtn = document.getElementById("backDashFromArchiveBtn");
    const backWallFromArchiveBtn = document.getElementById("backWallFromArchiveBtn");
    const weekRangeTextEl = document.getElementById("weekRangeText");

    // Archive DOM
    const archiveTotalAmountEl = document.getElementById("archiveTotalAmount");
    const archiveStickerCountEl = document.getElementById("archiveStickerCount");
    const archiveWeekCountEl = document.getElementById("archiveWeekCount");
    const archiveSearchWrap = document.getElementById("archiveSearchWrap");
    const archiveSearchInput = document.getElementById("archiveSearchInput");
    const archiveSearchClearBtn = document.getElementById("archiveSearchClearBtn");
    const archiveSearchSuggestionsEl = document.getElementById("archiveSearchSuggestions");
    const archiveColorFilters = document.getElementById("archiveColorFilters");
    const archiveGroupsEl = document.getElementById("archiveGroups");
    const archiveEmptyStateEl = document.getElementById("archiveEmptyState");

    let archiveColorFilter = "all";
    let archiveSearchQuery = "";
    let archiveSuggestions = [];
    let activeArchiveSugIdx = -1;
    let lastKnownWeekKey = "";

    const searchWrap = document.getElementById("searchWrap");
    const searchClearBtn = document.getElementById("searchClearBtn");
    const searchSuggestionsEl = document.getElementById("searchSuggestions");

    // Dashboard DOM
    const periodTabs = document.getElementById("periodTabs");
    const prevPeriodBtn = document.getElementById("prevPeriodBtn");
    const nextPeriodBtn = document.getElementById("nextPeriodBtn");
    const periodLabelEl = document.getElementById("periodLabel");
    const kpiTotalLabelEl = document.getElementById("kpiTotalLabel");
    const kpiTotalValueEl = document.getElementById("kpiTotalValue");
    const kpiTotalDeltaEl = document.getElementById("kpiTotalDelta");
    const kpiAvgValueEl = document.getElementById("kpiAvgValue");
    const kpiAvgMetaEl = document.getElementById("kpiAvgMeta");
    const kpiPeakValueEl = document.getElementById("kpiPeakValue");
    const kpiPeakMetaEl = document.getElementById("kpiPeakMeta");
    const kpiCountValueEl = document.getElementById("kpiCountValue");
    const kpiCountMetaEl = document.getElementById("kpiCountMeta");
    const trendChartTitleEl = document.getElementById("trendChartTitle");
    const chartTypeToggle = document.getElementById("chartTypeToggle");
    const trendChartCanvas = document.getElementById("trendChart");
    const colorChartCanvas = document.getElementById("colorChart");
    const donutTotalEl = document.getElementById("donutTotal");
    const colorLegendEl = document.getElementById("colorLegend");
    const topNotesCountEl = document.getElementById("topNotesCount");
    const topNotesListEl = document.getElementById("topNotesList");
    const topItemsCountEl = document.getElementById("topItemsCount");
    const topItemsListEl = document.getElementById("topItemsList");
    const insightListEl = document.getElementById("insightList");

    const totalAmountEl = document.getElementById("totalAmount");
    const todayAmountEl = document.getElementById("todayAmount");
    const entryCountEl = document.getElementById("entryCount");

    const noteGrid = document.getElementById("noteGrid");
    const emptyState = document.getElementById("emptyState");
    const emptyStateTitle = document.getElementById("emptyStateTitle");
    const emptyStateBody = document.getElementById("emptyStateBody");
    const emptyStateBtn = document.getElementById("emptyStateBtn");
    const fabBar = document.getElementById("fabBar");

    const searchInput = document.getElementById("searchInput");
    const colorFilters = document.getElementById("colorFilters");
    const newNoteBtn = document.getElementById("newNoteBtn");

    const noteModalOverlay = document.getElementById("noteModalOverlay");
    const noteModalTitle = document.getElementById("noteModalTitle");
    const noteForm = document.getElementById("noteForm");
    const noteDateInput = document.getElementById("noteDate");
    const noteLinesInput = document.getElementById("noteLines");
    const liveItemCountEl = document.getElementById("liveItemCount");
    const liveTotalEl = document.getElementById("liveTotal");
    const swatchPicker = document.getElementById("swatchPicker");
    const closeNoteModalBtn = document.getElementById("closeNoteModal");
    const cancelNoteBtn = document.getElementById("cancelNoteBtn");
    const saveNoteBtn = document.getElementById("saveNoteBtn");
    const saveNoteLabel = document.getElementById("saveNoteLabel");
    const toastStack = document.getElementById("toastStack");

    /* =====================================================
       LINE-BY-LINE EXPENSE PARSER (matches app.py)
       ===================================================== */

    const TRAILING_AMOUNT_RE =
        /^(.*?)(?:[\s:=\-–—]+)?(?:₹|\$|€|£|rs\.?|inr)?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*$/i;
    const LEADING_AMOUNT_RE =
        /^(?:₹|\$|€|£|rs\.?|inr)?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s+(.*\S)\s*$/i;
    const ONLY_AMOUNT_RE =
        /^(?:₹|\$|€|£|rs\.?|inr)?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*$/i;

    function cleanNumber(wholeStr, fracStr) {
        const raw = wholeStr.replace(/,/g, "") + (fracStr !== undefined ? "." + fracStr : "");
        const val = Number(raw);
        if (!Number.isFinite(val) || val < 0) return null;
        return Math.round(val * 100) / 100;
    }

    function parseExpenseLines(rawLines) {
        const items = [];
        let total = 0;

        String(rawLines || "")
            .split(/\r?\n/)
            .forEach(raw => {
                const line = raw.trim();
                if (!line) return;

                const mOnly = line.match(ONLY_AMOUNT_RE);
                if (mOnly) {
                    const amount = cleanNumber(mOnly[1], mOnly[2]);
                    if (amount !== null) total += amount;
                    items.push({ label: "", amount });
                    return;
                }

                const mTrail = line.match(TRAILING_AMOUNT_RE);
                if (mTrail) {
                    const label = mTrail[1].trim().replace(/[:=\-–—\s]+$/, "").trim();
                    const amount = cleanNumber(mTrail[2], mTrail[3]);
                    if (amount !== null) total += amount;
                    items.push({ label, amount });
                    return;
                }

                const mLead = line.match(LEADING_AMOUNT_RE);
                if (mLead) {
                    const amount = cleanNumber(mLead[1], mLead[2]);
                    const label = mLead[3].trim();
                    if (amount !== null) total += amount;
                    items.push({ label, amount });
                    return;
                }

                items.push({ label: line, amount: null });
            });

        return { items, total: Math.round(total * 100) / 100 };
    }

    /* =====================================================
       API CLIENT
       ===================================================== */

    async function apiRequest(url, options = {}, timeoutMs = 12000) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const response = await fetch(url, {
                ...options,
                headers: {
                    "Content-Type": "application/json",
                    ...(options.headers || {})
                },
                signal: controller.signal
            });

            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(data.error || `Request failed (${response.status})`);
            }

            return data;
        } catch (error) {
            if (error.name === "AbortError") {
                throw new Error("Server timed out. Check if Flask is running.");
            }
            throw error;
        } finally {
            clearTimeout(timer);
        }
    }

    /* =====================================================
       NAVIGATION WITH SMOOTH FADE-IN / FADE-OUT
       ===================================================== */

    function transitionPage(fromEl, toEl, onBeforeShow) {
        if (isNavigating || !fromEl || !toEl) return;
        isNavigating = true;

        fromEl.classList.remove("is-active");
        fromEl.classList.add("is-leaving");

        setTimeout(() => {
            fromEl.hidden = true;
            fromEl.classList.remove("is-leaving");

            if (typeof onBeforeShow === "function") onBeforeShow();
            toEl.classList.remove("is-leaving", "is-active");
            toEl.hidden = false;
            window.scrollTo({ top: 0, behavior: "instant" });

            // Force reflow so fade-in starts cleanly from opacity 0
            void toEl.offsetWidth;
            requestAnimationFrame(() => {
                toEl.classList.add("is-active");
                if (window.initAllStarBorders) window.initAllStarBorders();
                isNavigating = false;
            });
        }, 280);
    }

    openWorkspaceBtn.addEventListener("click", () => {
        transitionPage(homePage, workspacePage, () => render());
    });

    backHomeBtn.addEventListener("click", () => {
        hideSuggestions();
        transitionPage(workspacePage, homePage);
    });

    openDashboardBtn.addEventListener("click", () => {
        hideSuggestions();
        transitionPage(workspacePage, dashboardPage, () => renderDashboard());
    });

    backBoardBtn.addEventListener("click", () => {
        transitionPage(dashboardPage, workspacePage, () => render());
    });

    function openArchiveView() {
        hideArchiveSuggestions();
        transitionPage(dashboardPage, archivePage, () => renderArchive());
    }

    openArchiveFromDashBtn.addEventListener("click", openArchiveView);
    openArchiveBtn.addEventListener("click", openArchiveView);

    backDashFromArchiveBtn.addEventListener("click", () => {
        hideArchiveSuggestions();
        transitionPage(archivePage, dashboardPage, () => renderDashboard());
    });

    backWallFromArchiveBtn.addEventListener("click", () => {
        hideArchiveSuggestions();
        transitionPage(archivePage, workspacePage, () => render());
    });

    /* =====================================================
       HELPERS
       ===================================================== */

    function makeId() {
        return "n_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
    }

    function todayISO() {
        const d = new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
    }

    function formatDisplayDate(iso) {
        if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
        const [y, m, d] = iso.split("-").map(Number);
        const dt = new Date(y, m - 1, d);
        return dt.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric"
        });
    }

    function formatWeekday(iso) {
        if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
        if (iso === todayISO()) return "Today";
        const [y, m, d] = iso.split("-").map(Number);
        const dt = new Date(y, m - 1, d);
        return dt.toLocaleDateString(undefined, { weekday: "long" });
    }

    function matchesSearch(item, q) {
        if (!q) return true;
        const iso = String(item.date || "").toLowerCase();
        const pretty = formatDisplayDate(item.date).toLowerCase();
        const weekday = formatWeekday(item.date).toLowerCase();
        const lines = String(item.lines || "").toLowerCase();
        return iso.includes(q) || pretty.includes(q) || weekday.includes(q) || lines.includes(q);
    }

    function rotationForId(id) {
        let hash = 0;
        for (let i = 0; i < id.length; i++) {
            hash = (hash * 31 + id.charCodeAt(i)) | 0;
        }
        const sign = (hash & 1) === 0 ? 1 : -1;
        const mag = 0.8 + (Math.abs(hash >> 1) % 18) / 10;
        return (sign * mag).toFixed(2);
    }

    function formatAmount(value) {
        const num = Number(value);
        if (!Number.isFinite(num)) return "0";
        const isWhole = Math.abs(num - Math.round(num)) < 1e-9;
        return num.toLocaleString(undefined, {
            minimumFractionDigits: isWhole ? 0 : 2,
            maximumFractionDigits: isWhole ? 0 : 2
        });
    }

    function escapeHtml(str) {
        const div = document.createElement("div");
        div.textContent = String(str ?? "");
        return div.innerHTML;
    }

    function showToast(message) {
        const toast = document.createElement("div");
        toast.className = "toast";
        toast.textContent = message;
        toastStack.appendChild(toast);
        setTimeout(() => {
            toast.classList.add("is-leaving");
            setTimeout(() => toast.remove(), 260);
        }, 2200);
    }

    /* =====================================================
       WEEKLY BOUNDARY HELPERS (Monday -> Sunday)
       ===================================================== */

    function getWeekBoundsForDateObj(dateObj) {
        const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
        const dow = (d.getDay() + 6) % 7; // Monday = 0, Sunday = 6
        const start = new Date(d);
        start.setDate(d.getDate() - dow);
        const end = new Date(start);
        end.setDate(start.getDate() + 6);
        return {
            startISO: toISO(start),
            endISO: toISO(end),
            start,
            end
        };
    }

    function getCurrentWeekBounds() {
        return getWeekBoundsForDateObj(new Date());
    }

    function formatShortRange(start, end) {
        const sameYear = start.getFullYear() === end.getFullYear();
        const s = start.toLocaleDateString(undefined, { month: "short", day: "numeric" });
        const e = end.toLocaleDateString(undefined, sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
        return `${s} – ${e}`;
    }

    function labelForWeekStart(startISO) {
        const curr = getCurrentWeekBounds();
        if (startISO === curr.startISO) return "This Week";
        const prevDate = new Date(curr.start);
        prevDate.setDate(curr.start.getDate() - 7);
        const prev = getWeekBoundsForDateObj(prevDate);
        if (startISO === prev.startISO) return "Last Week";
        const w = getWeekBoundsForDateObj(parseLocalDate(startISO));
        return `${formatShortRange(w.start, w.end)}, ${w.end.getFullYear()}`;
    }

    function getCurrentWeekNotes() {
        const week = getCurrentWeekBounds();
        return notes.filter(item => item.date >= week.startISO && item.date <= week.endISO);
    }

    /* =====================================================
       FILTER, STATS & RENDER (MAIN WALL = CURRENT WEEK ONLY)
       ===================================================== */

    function getFilteredNotes() {
        const weekNotes = getCurrentWeekNotes();
        const q = searchQuery.toLowerCase();
        return weekNotes
            .filter(item => activeColorFilter === "all" || item.color === activeColorFilter)
            .filter(item => matchesSearch(item, q))
            .sort((a, b) => {
                const dateDiff = String(b.date || "").localeCompare(String(a.date || ""));
                if (dateDiff !== 0) return dateDiff;
                return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
            });
    }

    function updateStats() {
        const week = getCurrentWeekBounds();
        lastKnownWeekKey = week.startISO;
        if (weekRangeTextEl) {
            weekRangeTextEl.textContent = `Week: ${formatShortRange(week.start, week.end)}`;
        }
        const weekNotes = getCurrentWeekNotes();
        const today = todayISO();
        let weekTotal = 0;
        let todayTotal = 0;
        weekNotes.forEach(item => {
            const val = Number(item.total || 0);
            if (!Number.isFinite(val)) return;
            weekTotal += val;
            if (item.date === today) todayTotal += val;
        });
        totalAmountEl.textContent = formatAmount(weekTotal);
        todayAmountEl.textContent = formatAmount(todayTotal);
        entryCountEl.textContent = String(weekNotes.length);
    }

    function render() {
        updateStats();
        const weekNotes = getCurrentWeekNotes();
        const filtered = getFilteredNotes();
        noteGrid.innerHTML = "";

        if (filtered.length === 0) {
            emptyState.hidden = false;
            if (weekNotes.length === 0) {
                emptyStateTitle.textContent = "Clean week ahead";
                emptyStateBody.textContent =
                    notes.length > 0
                        ? "This week's wall is clean. Past weeks are safely saved in Dashboard → View All Data."
                        : "Pick a date and write your expenses line by line.";
                emptyStateBtn.hidden = false;
                fabBar.hidden = true;
            } else {
                emptyStateTitle.textContent = "No matching notes";
                emptyStateBody.textContent = "Try another keyword or clear the color filter.";
                emptyStateBtn.hidden = true;
                fabBar.hidden = false;
            }
            if (window.initAllStarBorders) window.initAllStarBorders();
            return;
        }

        emptyState.hidden = true;
        fabBar.hidden = false;
        const fragment = document.createDocumentFragment();
        filtered.forEach((item, index) => fragment.appendChild(buildStickerCard(item, index)));
        noteGrid.appendChild(fragment);
        if (window.initAllStarBorders) window.initAllStarBorders();
    }

    function buildStickerCard(item, index = 0) {
        const card = document.createElement("article");
        card.className = "note-card cursor-target";
        card.dataset.id = item.id;
        card.dataset.color = item.color || "yellow";
        card.style.setProperty("--rot", rotationForId(item.id) + "deg");
        card.style.setProperty("--stagger", Math.min(index * 45, 270) + "ms");

        const items = Array.isArray(item.items) ? item.items : parseExpenseLines(item.lines).items;
        const linesHtml = items.length
            ? `<ul class="note-lines">${items
                  .map(line => {
                      const label = line.label ? escapeHtml(line.label) : "Item";
                      const amount = line.amount !== null && line.amount !== undefined
                          ? `<span class="note-line__amount">${escapeHtml(formatAmount(line.amount))}</span>`
                          : "";
                      return `<li class="note-line"><span class="note-line__label">${label}</span>${amount}</li>`;
                  })
                  .join("")}</ul>`
            : `<p class="note-empty-lines">No items listed yet</p>`;

        const dateLabel = formatDisplayDate(item.date) || item.date || "";
        const weekdayLabel = formatWeekday(item.date);

        card.innerHTML = `
            <div class="note-pin" aria-hidden="true"></div>
            <div class="note-head">
                <div class="note-title-wrap">
                    <h3 class="note-title">${escapeHtml(dateLabel)}</h3>
                    ${weekdayLabel ? `<span class="note-date">${escapeHtml(weekdayLabel)}</span>` : ""}
                </div>
                <div class="note-actions">
                    <button class="icon-btn cursor-target" data-action="edit" data-cursor-label="Edit" type="button" aria-label="Edit note">✎</button>
                    <button class="icon-btn cursor-target" data-action="delete" data-cursor-label="Delete" type="button" aria-label="Delete note">🗑</button>
                </div>
            </div>
            ${linesHtml}
            <div class="note-total-row">
                <span class="note-total-row__label">Total</span>
                <strong class="note-total-row__value">${escapeHtml(formatAmount(item.total))}</strong>
            </div>
        `;
        return card;
    }

    /* =====================================================
       LIVE AUTO-TOTAL PREVIEW IN MODAL
       ===================================================== */

    function updateLivePreview() {
        const { items, total } = parseExpenseLines(noteLinesInput.value);
        liveItemCountEl.textContent = items.length === 1 ? "1 item" : `${items.length} items`;
        liveTotalEl.textContent = formatAmount(total);
    }

    noteLinesInput.addEventListener("input", updateLivePreview);

    /* =====================================================
       MODAL & SWATCHES
       ===================================================== */

    function setSelectedSwatch(color) {
        selectedSwatch = color;
        swatchPicker.querySelectorAll(".swatch").forEach(btn => {
            btn.setAttribute("aria-checked", btn.dataset.swatch === color ? "true" : "false");
        });
    }

    swatchPicker.addEventListener("click", event => {
        const btn = event.target.closest(".swatch");
        if (btn) setSelectedSwatch(btn.dataset.swatch);
    });

    function openNoteModal(mode, item = null) {
        if (isClosingModal) return;
        editingId = mode === "edit" && item ? item.id : null;
        noteModalTitle.textContent = mode === "edit" ? "Edit expense" : "Add expense";
        saveNoteLabel.textContent = mode === "edit" ? "Update Note" : "Save Note";
        noteDateInput.value = mode === "edit" && item && item.date ? item.date : todayISO();
        noteLinesInput.value = mode === "edit" && item ? item.lines || "" : "";
        setSelectedSwatch(mode === "edit" && item ? item.color : "yellow");
        updateLivePreview();
        noteModalOverlay.classList.remove("is-closing", "is-open");
        noteModalOverlay.hidden = false;
        void noteModalOverlay.offsetWidth;
        requestAnimationFrame(() => {
            noteModalOverlay.classList.add("is-open");
            if (window.initAllStarBorders) window.initAllStarBorders();
        });
        setTimeout(() => noteLinesInput.focus(), 140);
    }

    function closeNoteModal() {
        if (noteModalOverlay.hidden || isClosingModal) return;
        isClosingModal = true;
        noteModalOverlay.classList.remove("is-open");
        noteModalOverlay.classList.add("is-closing");
        setTimeout(() => {
            noteModalOverlay.hidden = true;
            noteModalOverlay.classList.remove("is-closing");
            editingId = null;
            noteForm.reset();
            updateLivePreview();
            isClosingModal = false;
        }, 280);
    }

    newNoteBtn.addEventListener("click", () => openNoteModal("create"));
    emptyStateBtn.addEventListener("click", () => openNoteModal("create"));
    closeNoteModalBtn.addEventListener("click", closeNoteModal);
    cancelNoteBtn.addEventListener("click", closeNoteModal);

    noteModalOverlay.addEventListener("click", event => {
        if (event.target === noteModalOverlay) closeNoteModal();
    });

    /* =====================================================
       CRUD OPERATIONS
       ===================================================== */

    noteForm.addEventListener("submit", async event => {
        event.preventDefault();

        const date = noteDateInput.value || todayISO();
        const lines = noteLinesInput.value;

        const isNew = !editingId;
        const now = Date.now();
        const existing = editingId ? notes.find(n => n.id === editingId) : null;

        if (editingId && !existing) {
            showToast("Note not found. Please refresh.");
            return;
        }

        const payload = isNew
            ? { id: makeId(), date, lines, color: selectedSwatch, createdAt: now, updatedAt: now }
            : { ...existing, date, lines, color: selectedSwatch, updatedAt: now };

        saveNoteBtn.disabled = true;
        saveNoteLabel.textContent = "Saving...";

        try {
            const saved = await apiRequest(
                isNew ? "/api/notes" : `/api/notes/${encodeURIComponent(payload.id)}`,
                { method: isNew ? "POST" : "PUT", body: JSON.stringify(payload) }
            );

            if (isNew) {
                notes.push(saved);
            } else {
                notes = notes.map(item => (item.id === saved.id ? saved : item));
            }

            render();
            if (!dashboardPage.hidden) renderDashboard();
            if (!archivePage.hidden) renderArchive();
            closeNoteModal();
            showToast(isNew ? `Pinned ${formatDisplayDate(saved.date)} (${formatAmount(saved.total)})` : "Note updated");
        } catch (error) {
            showToast(error.message || "Could not save note.");
        } finally {
            saveNoteBtn.disabled = false;
            saveNoteLabel.textContent = isNew ? "Save Note" : "Update Note";
        }
    });

    async function handleCardAction(event) {
        const button = event.target.closest("[data-action]");
        if (!button) return;

        const card = event.target.closest(".note-card");
        if (!card) return;

        const id = card.dataset.id;
        const item = notes.find(n => n.id === id);
        if (!item) return;

        if (button.dataset.action === "edit") {
            openNoteModal("edit", item);
            return;
        }

        if (button.dataset.action === "delete") {
            if (!confirm(`Delete expenses for ${formatDisplayDate(item.date)}?`)) return;

            button.disabled = true;
            card.classList.add("is-removing");

            try {
                await apiRequest(`/api/notes/${encodeURIComponent(id)}`, { method: "DELETE" });
                setTimeout(() => {
                    notes = notes.filter(n => n.id !== id);
                    render();
                    if (!dashboardPage.hidden) renderDashboard();
                    if (!archivePage.hidden) renderArchive();
                    showToast("Note deleted");
                }, 180);
            } catch (error) {
                card.classList.remove("is-removing");
                button.disabled = false;
                showToast(error.message || "Could not delete note.");
            }
        }
    }

    noteGrid.addEventListener("click", handleCardAction);
    archiveGroupsEl.addEventListener("click", handleCardAction);

    /* =====================================================
       SEARCH, FILTERS & SHORTCUTS
       ===================================================== */

    /* =====================================================
       SEARCH WITH LIVE SUGGESTIONS (from 1st letter!)
       ===================================================== */

    function highlightMatch(text, query) {
        const safeText = String(text ?? "");
        if (!query) return escapeHtml(safeText);
        const lower = safeText.toLowerCase();
        const q = query.toLowerCase();
        const idx = lower.indexOf(q);
        if (idx === -1) return escapeHtml(safeText);
        return (
            escapeHtml(safeText.slice(0, idx)) +
            "<mark>" +
            escapeHtml(safeText.slice(idx, idx + q.length)) +
            "</mark>" +
            escapeHtml(safeText.slice(idx + q.length))
        );
    }

    function buildSuggestions(query, sourceNotes = getCurrentWeekNotes()) {
        const q = query.trim().toLowerCase();
        if (!q) return [];

        const results = [];
        const seen = new Set();

        // 1. Matching dates first (primary search!)
        sourceNotes.forEach(note => {
            const iso = String(note.date || "");
            const pretty = formatDisplayDate(iso);
            const weekday = formatWeekday(iso);
            if (
                iso.toLowerCase().includes(q) ||
                pretty.toLowerCase().includes(q) ||
                weekday.toLowerCase().includes(q)
            ) {
                const key = "date:" + iso;
                if (!seen.has(key)) {
                    seen.add(key);
                    results.push({
                        type: "Date",
                        value: iso,
                        label: `${pretty} (${weekday})`,
                        meta: formatAmount(note.total)
                    });
                }
            }
        });

        // 2. Matching individual expense line items
        sourceNotes.forEach(note => {
            const items = Array.isArray(note.items) ? note.items : parseExpenseLines(note.lines).items;
            items.forEach(item => {
                const lbl = String(item.label || "").trim();
                if (lbl && lbl.toLowerCase().includes(q)) {
                    const key = "item:" + lbl.toLowerCase();
                    if (!seen.has(key)) {
                        seen.add(key);
                        results.push({
                            type: "Item",
                            value: lbl,
                            label: lbl,
                            meta: item.amount != null ? formatAmount(item.amount) : formatDisplayDate(note.date)
                        });
                    }
                }
            });
        });

        return results.slice(0, 8);
    }

    function hideSuggestions() {
        searchSuggestionsEl.hidden = true;
        searchInput.setAttribute("aria-expanded", "false");
        activeSuggestionIdx = -1;
        currentSuggestions = [];
    }

    function renderSuggestions() {
        const q = searchInput.value.trim();
        searchClearBtn.hidden = !q;

        if (!q) {
            hideSuggestions();
            return;
        }

        currentSuggestions = buildSuggestions(q);
        activeSuggestionIdx = -1;
        searchSuggestionsEl.innerHTML = "";

        if (currentSuggestions.length === 0) {
            searchSuggestionsEl.innerHTML = `<div class="suggestion-empty">No suggestions for "${escapeHtml(q)}"</div>`;
            searchSuggestionsEl.hidden = false;
            searchInput.setAttribute("aria-expanded", "true");
            return;
        }

        const frag = document.createDocumentFragment();
        currentSuggestions.forEach((sug, idx) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "suggestion-item cursor-target";
            btn.setAttribute("role", "option");
            btn.dataset.index = String(idx);
            btn.innerHTML = `
                <span class="suggestion-item__left">
                    <span class="suggestion-item__tag">${escapeHtml(sug.type)}</span>
                    <span class="suggestion-item__text">${highlightMatch(sug.label, q)}</span>
                </span>
                <span class="suggestion-item__meta">${escapeHtml(sug.meta)}</span>
            `;
            frag.appendChild(btn);
        });

        searchSuggestionsEl.appendChild(frag);
        searchSuggestionsEl.hidden = false;
        searchInput.setAttribute("aria-expanded", "true");
    }

    function applySuggestion(sug) {
        if (!sug) return;
        searchInput.value = sug.value;
        searchQuery = sug.value.trim();
        searchClearBtn.hidden = !searchQuery;
        hideSuggestions();
        render();
    }

    function updateSuggestionHighlight() {
        searchSuggestionsEl.querySelectorAll(".suggestion-item").forEach((el, idx) => {
            el.classList.toggle("is-selected", idx === activeSuggestionIdx);
        });
    }

    searchInput.addEventListener("input", event => {
        searchQuery = event.target.value.trim();
        renderSuggestions();
        render();
    });

    searchInput.addEventListener("focus", () => {
        if (searchInput.value.trim()) renderSuggestions();
    });

    searchInput.addEventListener("keydown", event => {
        if (searchSuggestionsEl.hidden || currentSuggestions.length === 0) return;

        if (event.key === "ArrowDown") {
            event.preventDefault();
            activeSuggestionIdx = (activeSuggestionIdx + 1) % currentSuggestions.length;
            updateSuggestionHighlight();
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            activeSuggestionIdx =
                activeSuggestionIdx <= 0 ? currentSuggestions.length - 1 : activeSuggestionIdx - 1;
            updateSuggestionHighlight();
        } else if (event.key === "Enter" && activeSuggestionIdx >= 0) {
            event.preventDefault();
            applySuggestion(currentSuggestions[activeSuggestionIdx]);
        } else if (event.key === "Escape") {
            hideSuggestions();
        }
    });

    searchSuggestionsEl.addEventListener("click", event => {
        const item = event.target.closest(".suggestion-item");
        if (!item) return;
        const idx = Number(item.dataset.index);
        applySuggestion(currentSuggestions[idx]);
    });

    searchClearBtn.addEventListener("click", () => {
        searchInput.value = "";
        searchQuery = "";
        searchClearBtn.hidden = true;
        hideSuggestions();
        render();
        searchInput.focus();
    });

    document.addEventListener("click", event => {
        if (searchWrap && !searchWrap.contains(event.target)) {
            hideSuggestions();
        }
        if (archiveSearchWrap && !archiveSearchWrap.contains(event.target)) {
            hideArchiveSuggestions();
        }
    });

    /* =====================================================
       ARCHIVE PAGE ("VIEW ALL DATA" — WEEK BY WEEK)
       ===================================================== */

    function hideArchiveSuggestions() {
        archiveSearchSuggestionsEl.hidden = true;
        archiveSearchInput.setAttribute("aria-expanded", "false");
        activeArchiveSugIdx = -1;
        archiveSuggestions = [];
    }

    function renderArchiveSuggestions() {
        const q = archiveSearchInput.value.trim();
        archiveSearchClearBtn.hidden = !q;

        if (!q) {
            hideArchiveSuggestions();
            return;
        }

        archiveSuggestions = buildSuggestions(q, notes);
        activeArchiveSugIdx = -1;
        archiveSearchSuggestionsEl.innerHTML = "";

        if (archiveSuggestions.length === 0) {
            archiveSearchSuggestionsEl.innerHTML = `<div class="suggestion-empty">No suggestions for "${escapeHtml(q)}"</div>`;
            archiveSearchSuggestionsEl.hidden = false;
            archiveSearchInput.setAttribute("aria-expanded", "true");
            return;
        }

        const frag = document.createDocumentFragment();
        archiveSuggestions.forEach((sug, idx) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "suggestion-item cursor-target";
            btn.setAttribute("role", "option");
            btn.dataset.index = String(idx);
            btn.innerHTML = `
                <span class="suggestion-item__left">
                    <span class="suggestion-item__tag">${escapeHtml(sug.type)}</span>
                    <span class="suggestion-item__text">${highlightMatch(sug.label, q)}</span>
                </span>
                <span class="suggestion-item__meta">${escapeHtml(sug.meta)}</span>
            `;
            frag.appendChild(btn);
        });
        archiveSearchSuggestionsEl.appendChild(frag);
        archiveSearchSuggestionsEl.hidden = false;
        archiveSearchInput.setAttribute("aria-expanded", "true");
    }

    function applyArchiveSuggestion(sug) {
        if (!sug) return;
        archiveSearchInput.value = sug.value;
        archiveSearchQuery = sug.value.trim();
        archiveSearchClearBtn.hidden = !archiveSearchQuery;
        hideArchiveSuggestions();
        renderArchive();
    }

    archiveSearchInput.addEventListener("input", event => {
        archiveSearchQuery = event.target.value.trim();
        renderArchiveSuggestions();
        renderArchive();
    });

    archiveSearchInput.addEventListener("focus", () => {
        if (archiveSearchInput.value.trim()) renderArchiveSuggestions();
    });

    archiveSearchInput.addEventListener("keydown", event => {
        if (archiveSearchSuggestionsEl.hidden || archiveSuggestions.length === 0) return;
        if (event.key === "ArrowDown") {
            event.preventDefault();
            activeArchiveSugIdx = (activeArchiveSugIdx + 1) % archiveSuggestions.length;
            archiveSearchSuggestionsEl.querySelectorAll(".suggestion-item").forEach((el, i) => {
                el.classList.toggle("is-selected", i === activeArchiveSugIdx);
            });
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            activeArchiveSugIdx = activeArchiveSugIdx <= 0 ? archiveSuggestions.length - 1 : activeArchiveSugIdx - 1;
            archiveSearchSuggestionsEl.querySelectorAll(".suggestion-item").forEach((el, i) => {
                el.classList.toggle("is-selected", i === activeArchiveSugIdx);
            });
        } else if (event.key === "Enter" && activeArchiveSugIdx >= 0) {
            event.preventDefault();
            applyArchiveSuggestion(archiveSuggestions[activeArchiveSugIdx]);
        } else if (event.key === "Escape") {
            hideArchiveSuggestions();
        }
    });

    archiveSearchSuggestionsEl.addEventListener("click", event => {
        const item = event.target.closest(".suggestion-item");
        if (!item) return;
        applyArchiveSuggestion(archiveSuggestions[Number(item.dataset.index)]);
    });

    archiveSearchClearBtn.addEventListener("click", () => {
        archiveSearchInput.value = "";
        archiveSearchQuery = "";
        archiveSearchClearBtn.hidden = true;
        hideArchiveSuggestions();
        renderArchive();
        archiveSearchInput.focus();
    });

    archiveColorFilters.addEventListener("click", event => {
        const chip = event.target.closest(".chip");
        if (!chip) return;
        archiveColorFilter = chip.dataset.color;
        archiveColorFilters.querySelectorAll(".chip").forEach(item => item.classList.remove("is-active"));
        chip.classList.add("is-active");
        renderArchive();
    });

    function renderArchive() {
        const q = archiveSearchQuery.toLowerCase();
        const filtered = notes
            .filter(item => archiveColorFilter === "all" || item.color === archiveColorFilter)
            .filter(item => matchesSearch(item, q))
            .sort((a, b) => {
                const dateDiff = String(b.date || "").localeCompare(String(a.date || ""));
                if (dateDiff !== 0) return dateDiff;
                return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
            });

        const allTotal = notes.reduce((s, n) => s + Number(n.total || 0), 0);
        const allWeeks = new Set(notes.map(n => getWeekBoundsForDateObj(parseLocalDate(n.date)).startISO));
        archiveTotalAmountEl.textContent = formatAmount(allTotal);
        archiveStickerCountEl.textContent = String(notes.length);
        archiveWeekCountEl.textContent = String(allWeeks.size);

        archiveGroupsEl.innerHTML = "";
        if (filtered.length === 0) {
            archiveEmptyStateEl.hidden = false;
            return;
        }
        archiveEmptyStateEl.hidden = true;

        // Group filtered stickers by Monday week start ISO descending
        const groups = new Map();
        filtered.forEach(item => {
            const wKey = getWeekBoundsForDateObj(parseLocalDate(item.date)).startISO;
            if (!groups.has(wKey)) groups.set(wKey, []);
            groups.get(wKey).push(item);
        });

        const sortedKeys = [...groups.keys()].sort((a, b) => b.localeCompare(a));
        const frag = document.createDocumentFragment();
        let cardIdx = 0;

        sortedKeys.forEach(wKey => {
            const list = groups.get(wKey);
            const subtotal = list.reduce((s, n) => s + Number(n.total || 0), 0);
            const section = document.createElement("section");
            section.className = "week-group";

            const head = document.createElement("div");
            head.className = "week-group__head";
            head.innerHTML = `
                <div>
                    <h2 class="week-group__title">${escapeHtml(labelForWeekStart(wKey))}</h2>
                    <span class="week-group__meta">${list.length === 1 ? "1 sticker" : `${list.length} stickers`}</span>
                </div>
                <strong class="week-group__total">${escapeHtml(formatAmount(subtotal))}</strong>
            `;

            const grid = document.createElement("div");
            grid.className = "note-grid";
            list.forEach(item => {
                grid.appendChild(buildStickerCard(item, cardIdx));
                cardIdx += 1;
            });

            section.appendChild(head);
            section.appendChild(grid);
            frag.appendChild(section);
        });

        archiveGroupsEl.appendChild(frag);
    }

    colorFilters.addEventListener("click", event => {
        const chip = event.target.closest(".chip");
        if (!chip) return;
        activeColorFilter = chip.dataset.color;
        colorFilters.querySelectorAll(".chip").forEach(item => item.classList.remove("is-active"));
        chip.classList.add("is-active");
        render();
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !noteModalOverlay.hidden) {
            closeNoteModal();
            return;
        }
        const tag = (event.target.tagName || "").toLowerCase();
        if (workspacePage.hidden || tag === "input" || tag === "textarea") return;
        if (event.key === "/") {
            event.preventDefault();
            searchInput.focus();
        } else if (event.key.toLowerCase() === "n" && noteModalOverlay.hidden) {
            event.preventDefault();
            openNoteModal("create");
        }
    });

    /* =====================================================
       INTERACTIVE DASHBOARD (WEEKLY / MONTHLY / YEARLY)
       ===================================================== */

    function toISO(d) {
        return (
            d.getFullYear() +
            "-" +
            String(d.getMonth() + 1).padStart(2, "0") +
            "-" +
            String(d.getDate()).padStart(2, "0")
        );
    }

    function parseLocalDate(iso) {
        const [y, m, d] = String(iso).split("-").map(Number);
        return new Date(y, (m || 1) - 1, d || 1);
    }

    function getPeriodBounds(period, offset) {
        const now = new Date();
        now.setHours(0, 0, 0, 0);

        if (period === "week") {
            const dow = (now.getDay() + 6) % 7; // Monday = 0
            const start = new Date(now);
            start.setDate(now.getDate() - dow + offset * 7);
            const end = new Date(start);
            end.setDate(start.getDate() + 6);
            const label =
                offset === 0
                    ? "This Week"
                    : offset === -1
                    ? "Last Week"
                    : `${start.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${end.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
            const buckets = [];
            const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
            for (let i = 0; i < 7; i++) {
                const d = new Date(start);
                d.setDate(start.getDate() + i);
                buckets.push({ key: toISO(d), label: dayNames[i], total: 0 });
            }
            return {
                startISO: toISO(start),
                endISO: toISO(end),
                label,
                unit: "week",
                daysInPeriod: 7,
                buckets,
                bucketKeyFor: iso => iso
            };
        }

        if (period === "month") {
            const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
            const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
            const daysInMonth = end.getDate();
            const label = start.toLocaleDateString(undefined, { month: "long", year: "numeric" });
            const buckets = [];
            for (let day = 1; day <= daysInMonth; day++) {
                const d = new Date(start.getFullYear(), start.getMonth(), day);
                buckets.push({ key: toISO(d), label: String(day), total: 0 });
            }
            return {
                startISO: toISO(start),
                endISO: toISO(end),
                label,
                unit: "month",
                daysInPeriod: daysInMonth,
                buckets,
                bucketKeyFor: iso => iso
            };
        }

        // year
        const year = now.getFullYear() + offset;
        const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const buckets = monthNames.map((m, idx) => ({
            key: `${year}-${String(idx + 1).padStart(2, "0")}`,
            label: m,
            total: 0
        }));
        return {
            startISO: `${year}-01-01`,
            endISO: `${year}-12-31`,
            label: String(year),
            unit: "year",
            daysInPeriod: 365,
            buckets,
            bucketKeyFor: iso => String(iso).slice(0, 7)
        };
    }

    function filterNotesByBounds(bounds) {
        return notes.filter(n => n.date >= bounds.startISO && n.date <= bounds.endISO);
    }

    function renderRankList(listEl, rows, emptyMsg, maxVal) {
        listEl.innerHTML = "";
        if (rows.length === 0) {
            listEl.innerHTML = `<li class="dash-empty">${escapeHtml(emptyMsg)}</li>`;
            return;
        }
        const safeMax = Math.max(maxVal, 1);
        const frag = document.createDocumentFragment();
        rows.forEach(row => {
            const pct = Math.max(4, Math.round((row.total / safeMax) * 100));
            const li = document.createElement("li");
            li.className = "rank-row";
            li.innerHTML = `
                <div class="rank-row__top">
                    <span class="rank-row__label">${escapeHtml(row.label)}${row.meta ? `<span class="rank-row__meta">${escapeHtml(row.meta)}</span>` : ""}</span>
                    <span class="rank-row__val">${escapeHtml(formatAmount(row.total))}</span>
                </div>
                <div class="rank-bar">
                    <div class="rank-bar__fill" style="width:${pct}%;background:${row.color};"></div>
                </div>
            `;
            frag.appendChild(li);
        });
        listEl.appendChild(frag);
    }

    function renderDashboard() {
        const bounds = getPeriodBounds(dashPeriod, dashOffset);
        const prevBounds = getPeriodBounds(dashPeriod, dashOffset - 1);

        periodLabelEl.textContent = bounds.label;
        nextPeriodBtn.disabled = dashOffset >= 0;

        const periodNotes = filterNotesByBounds(bounds);
        const prevNotes = filterNotesByBounds(prevBounds);

        const total = periodNotes.reduce((s, n) => s + Number(n.total || 0), 0);
        const prevTotal = prevNotes.reduce((s, n) => s + Number(n.total || 0), 0);

        const bucketMap = new Map(bounds.buckets.map(b => [b.key, b]));
        const colorTotals = { yellow: 0, mint: 0, blush: 0, sky: 0, lavender: 0, peach: 0 };
        const activeDays = new Set();
        const itemTotals = new Map();
        let totalItemsCount = 0;

        periodNotes.forEach(n => {
            const amt = Number(n.total || 0);
            const b = bucketMap.get(bounds.bucketKeyFor(n.date));
            if (b) b.total = Math.round((b.total + amt) * 100) / 100;
            const c = COLOR_META[n.color] ? n.color : "yellow";
            colorTotals[c] += amt;
            activeDays.add(n.date);

            const items = Array.isArray(n.items) ? n.items : parseExpenseLines(n.lines).items;
            items.forEach(it => {
                totalItemsCount += 1;
                if (it.amount != null && it.amount > 0) {
                    const name = (it.label || formatDisplayDate(n.date) || "Item").trim();
                    const key = name.toLowerCase();
                    const existing = itemTotals.get(key) || { label: name, total: 0, count: 0, color: COLOR_META[c].hex };
                    existing.total = Math.round((existing.total + Number(it.amount)) * 100) / 100;
                    existing.count += 1;
                    itemTotals.set(key, existing);
                }
            });
        });

        // KPIs
        kpiTotalLabelEl.textContent =
            dashPeriod === "week" ? "Weekly Total" : dashPeriod === "month" ? "Monthly Total" : "Yearly Total";
        kpiTotalValueEl.textContent = formatAmount(total);

        kpiTotalDeltaEl.classList.remove("is-up", "is-down");
        if (prevTotal > 0) {
            const diffPct = Math.round(((total - prevTotal) / prevTotal) * 100);
            if (diffPct > 0) {
                kpiTotalDeltaEl.textContent = `↑ ${diffPct}% vs prev ${bounds.unit}`;
                kpiTotalDeltaEl.classList.add("is-up");
            } else if (diffPct < 0) {
                kpiTotalDeltaEl.textContent = `↓ ${Math.abs(diffPct)}% vs prev ${bounds.unit}`;
                kpiTotalDeltaEl.classList.add("is-down");
            } else {
                kpiTotalDeltaEl.textContent = `Same as prev ${bounds.unit}`;
            }
        } else {
            kpiTotalDeltaEl.textContent = total > 0 ? `First logged ${bounds.unit}` : `No prior data`;
        }

        const avg = activeDays.size > 0 ? total / activeDays.size : 0;
        kpiAvgValueEl.textContent = formatAmount(avg);
        kpiAvgMetaEl.textContent = activeDays.size === 1 ? "across 1 active day" : `across ${activeDays.size} active days`;

        let peakBucket = null;
        bounds.buckets.forEach(b => {
            if (b.total > 0 && (!peakBucket || b.total > peakBucket.total)) peakBucket = b;
        });
        kpiPeakValueEl.textContent = peakBucket ? formatAmount(peakBucket.total) : "0";
        kpiPeakMetaEl.textContent = peakBucket
            ? dashPeriod === "year"
                ? `in ${peakBucket.label}`
                : dashPeriod === "month"
                ? `Day ${peakBucket.label}`
                : `on ${peakBucket.label}`
            : "No data";

        kpiCountValueEl.textContent = String(periodNotes.length);
        kpiCountMetaEl.textContent = totalItemsCount === 1 ? "1 item" : `${totalItemsCount} items`;

        // Trend chart title
        trendChartTitleEl.textContent =
            dashPeriod === "week"
                ? "Daily Spend (Week)"
                : dashPeriod === "month"
                ? "Daily Spend (Month)"
                : "Monthly Spend (Year)";

        // Charts via Chart.js
        donutTotalEl.textContent = formatAmount(total);
        if (typeof window.Chart === "function") {
            const labels = bounds.buckets.map(b => b.label);
            const data = bounds.buckets.map(b => b.total);

            if (trendChartInstance) trendChartInstance.destroy();
            const tCtx = trendChartCanvas.getContext("2d");
            const isLine = dashChartType === "line";

            trendChartInstance = new window.Chart(tCtx, {
                type: isLine ? "line" : "bar",
                data: {
                    labels,
                    datasets: [
                        {
                            label: "Expense",
                            data,
                            backgroundColor: isLine ? "rgba(168, 85, 247, 0.22)" : "rgba(168, 85, 247, 0.72)",
                            hoverBackgroundColor: "rgba(192, 132, 252, 0.92)",
                            borderColor: "#c084fc",
                            borderWidth: isLine ? 2.5 : 1,
                            borderRadius: isLine ? 0 : 6,
                            fill: isLine,
                            tension: 0.35,
                            pointRadius: isLine ? (dashPeriod === "month" ? 2.5 : 4) : 0,
                            pointHoverRadius: 6,
                            pointBackgroundColor: "#d1ced6",
                            pointBorderColor: "#a855f7"
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    interaction: { mode: "index", intersect: false },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: "rgba(19, 12, 32, 0.95)",
                            titleColor: "#d1ced6",
                            bodyColor: "#d1ced6",
                            borderColor: "rgba(192, 132, 252, 0.45)",
                            borderWidth: 1,
                            padding: 10,
                            titleFont: { family: "'Courier Prime', monospace", weight: "bold" },
                            bodyFont: { family: "'Courier Prime', monospace" },
                            callbacks: {
                                label: ctx => ` Total: ${formatAmount(ctx.parsed.y)}`
                            }
                        }
                    },
                    scales: {
                        x: {
                            grid: { display: false },
                            ticks: {
                                color: "#b8b3bf",
                                font: { family: "'Courier Prime', monospace", size: 10 },
                                maxRotation: 0,
                                autoSkip: true,
                                maxTicksLimit: dashPeriod === "month" ? 10 : 12
                            }
                        },
                        y: {
                            beginAtZero: true,
                            grid: { color: "rgba(192, 132, 252, 0.1)" },
                            ticks: {
                                color: "#b8b3bf",
                                font: { family: "'Courier Prime', monospace", size: 10 },
                                callback: v => formatAmount(v)
                            }
                        }
                    }
                }
            });

            // Doughnut chart
            const colorEntries = Object.keys(COLOR_META)
                .map(k => ({ key: k, name: COLOR_META[k].name, hex: COLOR_META[k].hex, total: Math.round(colorTotals[k] * 100) / 100 }))
                .filter(c => c.total > 0)
                .sort((a, b) => b.total - a.total);

            if (colorChartInstance) colorChartInstance.destroy();
            const cCtx = colorChartCanvas.getContext("2d");
            colorChartInstance = new window.Chart(cCtx, {
                type: "doughnut",
                data: {
                    labels: colorEntries.length ? colorEntries.map(c => c.name) : ["No data"],
                    datasets: [
                        {
                            data: colorEntries.length ? colorEntries.map(c => c.total) : [1],
                            backgroundColor: colorEntries.length ? colorEntries.map(c => c.hex) : ["rgba(255,255,255,0.08)"],
                            borderColor: "rgba(19, 12, 32, 0.9)",
                            borderWidth: 2,
                            hoverOffset: 6
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: "68%",
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            enabled: colorEntries.length > 0,
                            backgroundColor: "rgba(19, 12, 32, 0.95)",
                            titleColor: "#d1ced6",
                            bodyColor: "#d1ced6",
                            borderColor: "rgba(192, 132, 252, 0.45)",
                            borderWidth: 1,
                            titleFont: { family: "'Courier Prime', monospace", weight: "bold" },
                            bodyFont: { family: "'Courier Prime', monospace" },
                            callbacks: {
                                label: ctx => {
                                    const pct = total > 0 ? Math.round((ctx.parsed / total) * 100) : 0;
                                    return ` ${formatAmount(ctx.parsed)} (${pct}%)`;
                                }
                            }
                        }
                    }
                }
            });

            // Legend
            colorLegendEl.innerHTML = "";
            if (colorEntries.length === 0) {
                colorLegendEl.innerHTML = `<li class="dash-empty" style="grid-column:1/-1;">Add expenses to see color breakdown.</li>`;
            } else {
                colorEntries.forEach(c => {
                    const pct = total > 0 ? Math.round((c.total / total) * 100) : 0;
                    const li = document.createElement("li");
                    li.className = "color-legend__item";
                    li.innerHTML = `
                        <span class="color-legend__name"><span class="color-legend__dot" style="background:${c.hex}"></span>${c.name}</span>
                        <span class="color-legend__val">${escapeHtml(formatAmount(c.total))} (${pct}%)</span>
                    `;
                    colorLegendEl.appendChild(li);
                });
            }
        }

        // Top Notes
        const rankedNotes = [...periodNotes]
            .sort((a, b) => Number(b.total || 0) - Number(a.total || 0))
            .slice(0, 5)
            .map(n => ({
                label: formatDisplayDate(n.date),
                meta: `• ${formatWeekday(n.date)}`,
                total: Number(n.total || 0),
                color: (COLOR_META[n.color] || COLOR_META.yellow).hex
            }));
        topNotesCountEl.textContent = periodNotes.length === 1 ? "1 note" : `${periodNotes.length} notes`;
        renderRankList(topNotesListEl, rankedNotes, `No notes in ${bounds.label}.`, rankedNotes[0]?.total || 1);

        // Top Items
        const rankedItems = [...itemTotals.values()]
            .sort((a, b) => b.total - a.total)
            .slice(0, 5)
            .map(it => ({
                label: it.label,
                meta: it.count > 1 ? `×${it.count}` : "",
                total: it.total,
                color: it.color
            }));
        topItemsCountEl.textContent = itemTotals.size === 1 ? "1 unique" : `${itemTotals.size} unique`;
        renderRankList(topItemsListEl, rankedItems, `No line items in ${bounds.label}.`, rankedItems[0]?.total || 1);

        // Quick Insights
        const insights = [];
        if (periodNotes.length === 0) {
            insights.push(`No expenses logged for ${bounds.label}. Switch periods or add a note from the board.`);
        } else {
            if (peakBucket) {
                const when =
                    dashPeriod === "year"
                        ? peakBucket.label
                        : dashPeriod === "month"
                        ? `day ${peakBucket.label}`
                        : peakBucket.label;
                insights.push(`Peak spending occurred on <strong>${escapeHtml(when)}</strong> with <strong>${escapeHtml(formatAmount(peakBucket.total))}</strong>.`);
            }
            const topColor = Object.keys(colorTotals).sort((a, b) => colorTotals[b] - colorTotals[a])[0];
            if (colorTotals[topColor] > 0 && total > 0) {
                const pct = Math.round((colorTotals[topColor] / total) * 100);
                insights.push(`Most spend is tagged <strong>${COLOR_META[topColor].name}</strong> (${pct}% of period total).`);
            }
            insights.push(`Average daily spend across active days is <strong>${escapeHtml(formatAmount(avg))}</strong>.`);
            if (prevTotal > 0) {
                const diff = total - prevTotal;
                const dir = diff > 0 ? "higher" : diff < 0 ? "lower" : "identical";
                insights.push(
                    dir === "identical"
                        ? `Spending matches the previous ${bounds.unit} exactly.`
                        : `Total is <strong>${escapeHtml(formatAmount(Math.abs(diff)))}</strong> ${dir} than the previous ${bounds.unit}.`
                );
            }
        }
        insightListEl.innerHTML = insights.map(html => `<li class="insight-item">${html}</li>`).join("");

        // Update View All Data button count
        if (openArchiveBtnLabel) {
            openArchiveBtnLabel.textContent = notes.length > 0 ? `View All Data (${notes.length}) →` : "View All Data →";
        }
        if (archiveCtaSub) {
            archiveCtaSub.textContent =
                notes.length > 0
                    ? `${notes.length === 1 ? "1 saved sticker" : `${notes.length} saved stickers`} across all weeks stay archived here.`
                    : "Every weekly sticker stays safely archived here.";
        }
    }

    periodTabs.addEventListener("click", event => {
        const tab = event.target.closest(".period-tab");
        if (!tab) return;
        dashPeriod = tab.dataset.period;
        dashOffset = 0;
        periodTabs.querySelectorAll(".period-tab").forEach(btn => {
            const active = btn === tab;
            btn.classList.toggle("is-active", active);
            btn.setAttribute("aria-selected", active ? "true" : "false");
        });
        renderDashboard();
    });

    prevPeriodBtn.addEventListener("click", () => {
        dashOffset -= 1;
        renderDashboard();
    });

    nextPeriodBtn.addEventListener("click", () => {
        if (dashOffset >= 0) return;
        dashOffset += 1;
        renderDashboard();
    });

    chartTypeToggle.addEventListener("click", event => {
        const btn = event.target.closest(".toggle-btn");
        if (!btn) return;
        dashChartType = btn.dataset.chartType;
        chartTypeToggle.querySelectorAll(".toggle-btn").forEach(b => b.classList.toggle("is-active", b === btn));
        renderDashboard();
    });

    /* =====================================================
       INITIALIZE
       ===================================================== */

    async function initialize() {
        try {
            const data = await apiRequest("/api/notes", { method: "GET" });
            notes = Array.isArray(data) ? data : [];
            render();
        } catch (error) {
            notes = [];
            render();
            showToast("Could not connect to Flask. Start app.py.");
        }
    }

    // Auto-reboot wall cleanly if the app stays open across Sunday -> Monday midnight
    setInterval(() => {
        const currKey = getCurrentWeekBounds().startISO;
        if (lastKnownWeekKey && currKey !== lastKnownWeekKey) {
            lastKnownWeekKey = currKey;
            render();
            if (!dashboardPage.hidden) renderDashboard();
            if (!archivePage.hidden) renderArchive();
        }
    }, 60000);

    initialize();
})();
