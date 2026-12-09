// New Apostolic Transaction Record - phone version.
// Records are kept in this phone's browser storage (localStorage).
(function () {
  const KEY = "transaction-recorder-v1";
  const MONEY_IN = "Money In";
  const MONEY_OUT = "Money Out";
  const $ = (id) => document.getElementById(id);

  // ------------------------------------------------------------ storage
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.ledgers && s.current && s.ledgers[s.current]) return s;
    } catch (e) { /* fall through */ }
    const s = { ledgers: {}, current: null };
    newLedger(s, "Transactions " + niceDate(new Date()));
    return s;
  }
  function persist() { localStorage.setItem(KEY, JSON.stringify(state)); }

  function newLedger(s, title) {
    const now = new Date();
    const id = now.toISOString().replace(/[-:.TZ]/g, "").slice(0, 14) + Math.floor(Math.random() * 1000);
    s.ledgers[id] = { title, created: niceDateTime(now), transactions: [] };
    s.current = id;
    return id;
  }

  // ------------------------------------------------------------ helpers
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const pad = (v) => String(v).padStart(2, "0");
  function niceDate(d) { return `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; }
  function niceDateTime(d) { return `${niceDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }
  function shortDateTime(d) {
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  function fmt(v) {
    const whole = Math.abs(v - Math.round(v)) < 0.005;
    return v.toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
  }
  function parseAmount(text) {
    text = String(text).replace(/[,\s]/g, "");
    if (!text) return 0;
    if (!/^\d*\.?\d+$|^\d+\.$/.test(text)) return NaN;
    return parseFloat(text);
  }
  function totals(lg) {
    let tin = 0, tout = 0, fees = 0;
    for (const t of lg.transactions) {
      if (t.purpose === MONEY_IN) tin += t.amount; else tout += t.amount;
      fees += t.fee || 0;
    }
    return { tin, tout, fees };
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function safeFilename(name) { return (name.replace(/[\\/:*?"<>|]+/g, "-").trim() || "Transactions") + ".pdf"; }

  let state = load();
  persist();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

  const ledger = () => state.ledgers[state.current];

  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
  }

  function open(id) { $(id).classList.add("show"); }
  function close(id) { $(id).classList.remove("show"); }
  document.querySelectorAll("[data-close]").forEach((b) =>
    b.addEventListener("click", () => b.closest(".overlay").classList.remove("show")));
  document.querySelectorAll(".overlay").forEach((o) =>
    o.addEventListener("click", (e) => { if (e.target === o) o.classList.remove("show"); }));

  // ------------------------------------------------------------ render
  function render() {
    const lg = ledger();
    $("ledgerTitle").textContent = lg.title;
    const { tin, tout, fees } = totals(lg);
    $("sIn").textContent = fmt(tin);
    $("sOut").textContent = fmt(tout);
    $("sFee").textContent = fmt(fees);
    $("sBal").textContent = fmt(tin - tout);
    $("txHeading").textContent = `Transactions (${lg.transactions.length})`;
    const list = $("txList");
    if (!lg.transactions.length) {
      list.innerHTML = '<div class="empty">No transactions yet.<br>Tap <b>+ Enter New Transaction</b> to add one.</div>';
      return;
    }
    // Newest first on screen; the PDF keeps the order they were entered.
    list.innerHTML = lg.transactions.map((t, i) => {
      const isIn = t.purpose === MONEY_IN;
      const who = t.name || (isIn ? "Money In" : "Money Out");
      const meta = [t.date, t.details].filter(Boolean).join(" · ");
      return `<div class="tx">
        <div class="num">${i + 1}</div>
        <div class="mid"><div class="who">${escapeHtml(who)}</div><div class="meta">${escapeHtml(meta)}</div></div>
        <div class="amt ${isIn ? "in" : "out"}">${isIn ? "+" : "-"}${fmt(t.amount)}
          ${t.fee ? `<div class="fee">fee ${fmt(t.fee)}</div>` : ""}</div>
        <button data-del="${i}" aria-label="Delete">&times;</button>
      </div>`;
    }).reverse().join("");
  }

  $("txList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-del]");
    if (!b) return;
    const i = +b.dataset.del;
    const t = ledger().transactions[i];
    if (confirm(`Delete transaction #${i + 1} (${t.purpose} ${fmt(t.amount)})?`)) {
      ledger().transactions.splice(i, 1);
      persist();
      render();
      toast("Transaction deleted");
    }
  });

  // ------------------------------------------------------------ new transaction
  let purpose = MONEY_IN;
  function setPurpose(p) {
    purpose = p;
    $("pIn").className = p === MONEY_IN ? "sel-in" : "";
    $("pOut").className = p === MONEY_OUT ? "sel-out" : "";
  }
  $("pIn").onclick = () => setPurpose(MONEY_IN);
  $("pOut").onclick = () => setPurpose(MONEY_OUT);

  $("btnNewTx").onclick = () => {
    setPurpose(MONEY_IN);
    $("fAmount").value = "";
    $("fFee").value = "0";
    $("fName").value = "";
    $("fDetails").value = "";
    $("fDate").value = shortDateTime(new Date());
    open("dlgTx");
    setTimeout(() => $("fAmount").focus(), 50);
  };

  $("btnSaveTx").onclick = () => {
    const amount = parseAmount($("fAmount").value);
    if (!(amount > 0)) { alert("Please type the amount, e.g. 5000"); $("fAmount").focus(); return; }
    const fee = parseAmount($("fFee").value);
    if (isNaN(fee)) { alert("Please type a valid withdrawal fee, or 0."); $("fFee").focus(); return; }
    ledger().transactions.push({
      purpose, amount, fee,
      name: $("fName").value.trim(),
      details: $("fDetails").value.trim(),
      date: $("fDate").value.trim() || shortDateTime(new Date()),
    });
    persist();
    close("dlgTx");
    render();
    toast("Saved to " + ledger().title);
  };

  // ------------------------------------------------------------ new PDF
  $("btnNewPdf").onclick = () => {
    $("fPdfName").value = "Transactions " + niceDate(new Date());
    open("dlgPdf");
    setTimeout(() => $("fPdfName").select(), 50);
  };
  $("btnCreatePdf").onclick = () => {
    newLedger(state, $("fPdfName").value.trim() || "Transactions");
    persist();
    close("dlgPdf");
    render();
    toast("New PDF started");
  };

  // ------------------------------------------------------------ earlier PDFs
  $("btnEarlier").onclick = () => {
    const ids = Object.keys(state.ledgers).sort().reverse();
    $("earlierList").innerHTML = ids.map((id) => {
      const lg = state.ledgers[id];
      return `<div class="list-item ${id === state.current ? "cur" : ""}" data-id="${id}">
        <b>${escapeHtml(lg.title)}</b><br>
        <small>Started ${escapeHtml(lg.created)} · ${lg.transactions.length} transactions</small></div>`;
    }).join("");
    open("dlgEarlier");
  };
  $("earlierList").addEventListener("click", (e) => {
    const item = e.target.closest("[data-id]");
    if (!item) return;
    state.current = item.dataset.id;
    persist();
    close("dlgEarlier");
    render();
    toast("Now adding to: " + ledger().title);
  });

  // ------------------------------------------------------------ PDF
  function buildPdf(lg) {
    const { PDF, fitText } = window.MiniPDF;
    const pdf = new PDF();
    const margin = 36, rowH = 18, bottom = pdf.height - 60;
    const BLUE = [0.12, 0.3, 0.6], GREEN = [0.1, 0.5, 0.23], RED = [0.7, 0.15, 0.12];
    const cols = [
      ["#", 22, "left"], ["Date & Time", 80, "left"], ["Name", 95, "left"], ["Purpose", 58, "left"],
      ["Details", 100, "left"], ["Amount", 60, "right"], ["Fee", 48, "right"], ["Balance", 60, "right"],
    ];
    const colX = (i) => margin + cols.slice(0, i).reduce((a, c) => a + c[1], 0);
    const cell = (i, y, text, bold = false, color = [0, 0, 0], size = 8.5) => {
      const [, w, align] = cols[i];
      text = fitText(String(text), size, w - 6, bold);
      if (align === "right") pdf.text(colX(i) + w - 3, y, text, size, bold, color, "right");
      else pdf.text(colX(i) + 3, y, text, size, bold, color);
    };
    const printed = niceDateTime(new Date());
    let page = 0;
    const newPage = () => {
      pdf.addPage();
      page++;
      pdf.text(margin, 30, "NEW APOSTOLIC CHURCH  -  TRANSACTION RECORD", 8.5, true, [0.36, 0.56, 0.82]);
      pdf.text(margin, 50, lg.title, 18, true, BLUE);
      pdf.text(margin, 68, `Started: ${lg.created}     Last updated: ${printed}`, 9, false, [0.35, 0.35, 0.35]);
      pdf.line(margin, 78, pdf.width - margin, 78, 1, BLUE);
      pdf.rect(margin, 92, pdf.width - 2 * margin, rowH, BLUE);
      cols.forEach((c, i) => cell(i, 92 + 12.5, c[0], true, [1, 1, 1], 9));
      return 92 + rowH;
    };
    const footer = () => pdf.text(pdf.width / 2, pdf.height - 25, `Page ${page}`, 8, false, [0.5, 0.5, 0.5], "center");

    let y = newPage();
    let balance = 0;
    lg.transactions.forEach((t, idx) => {
      if (y + rowH > bottom) { footer(); y = newPage(); }
      if ((idx + 1) % 2 === 0) pdf.rect(margin, y, pdf.width - 2 * margin, rowH, [0.94, 0.95, 0.97]);
      const isIn = t.purpose === MONEY_IN;
      balance += isIn ? t.amount : -t.amount;
      const color = isIn ? GREEN : RED;
      const base = y + 12.5;
      cell(0, base, idx + 1);
      cell(1, base, t.date);
      cell(2, base, t.name || "");
      cell(3, base, isIn ? "In" : "Out", true, color);
      cell(4, base, t.details || "");
      cell(5, base, (isIn ? "+" : "-") + fmt(t.amount), true, color);
      cell(6, base, t.fee ? fmt(t.fee) : "-");
      cell(7, base, fmt(balance));
      pdf.line(margin, y + rowH, pdf.width - margin, y + rowH, 0.3, [0.8, 0.8, 0.8]);
      y += rowH;
    });
    if (!lg.transactions.length) {
      pdf.text(margin + 3, y + 14, "No transactions yet.", 10, false, [0.4, 0.4, 0.4]);
      y += rowH;
    }

    const { tin, tout, fees } = totals(lg);
    if (y + 110 > bottom) { footer(); y = newPage(); }
    y += 20;
    const boxW = 240, x = pdf.width - margin - boxW;
    pdf.rect(x, y, boxW, 96, [0.94, 0.95, 0.97]);
    pdf.text(x + 10, y + 18, "SUMMARY", 11, true, BLUE);
    let ly = y + 34;
    for (const [label, value, color] of [
      ["Number of transactions", String(lg.transactions.length), [0, 0, 0]],
      ["Total Money In", fmt(tin), GREEN],
      ["Total Money Out", fmt(tout), RED],
      ["Total Withdrawal Fees", fmt(fees), [0, 0, 0]],
      ["Balance (In - Out)", fmt(tin - tout), BLUE],
    ]) {
      pdf.text(x + 10, ly, label, 9.5);
      pdf.text(x + boxW - 10, ly, value, 9.5, true, color, "right");
      ly += 14;
    }
    footer();
    return pdf.toBlob();
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  $("btnDownload").onclick = () => {
    downloadBlob(buildPdf(ledger()), safeFilename(ledger().title));
    toast("PDF downloaded - check your Downloads");
  };

  $("btnShare").onclick = async () => {
    const lg = ledger();
    const file = new File([buildPdf(lg)], safeFilename(lg.title), { type: "application/pdf" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: lg.title });
      } catch (e) { /* user cancelled */ }
    } else {
      downloadBlob(file, file.name);
      toast("Sharing isn't available here, so the PDF was downloaded instead");
    }
  };

  // ------------------------------------------------------------ backup
  $("btnBackup").onclick = () => open("dlgBackup");
  $("btnDoBackup").onclick = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    downloadBlob(blob, `NAC Records backup ${niceDate(new Date())}.json`);
    toast("Backup file saved");
  };
  $("btnDoRestore").onclick = () => $("fRestore").click();
  $("fRestore").onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data.ledgers || !data.current || !data.ledgers[data.current]) throw new Error("bad");
      const count = Object.keys(data.ledgers).length;
      if (!confirm(`Restore ${count} PDF record(s) from this backup? Matching records on this phone will be replaced by the backup copy.`)) return;
      Object.assign(state.ledgers, data.ledgers);
      state.current = data.current;
      persist();
      close("dlgBackup");
      render();
      toast("Backup restored");
    } catch (err) {
      alert("That file is not a NAC Records backup.");
    }
  };

  // ------------------------------------------------------------ offline support
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }

  render();
})();
