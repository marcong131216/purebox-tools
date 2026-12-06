(function () {
  "use strict";

  const { formatBytes, wireDropzone, downloadBlob, createZipBlob, escapeHtml, replaceExt } = window.PureBox;
  const T = window.PAGE_I18N || {};

  // Tab switching
  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabPanels = document.querySelectorAll(".tab-panel");
  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-tab");
      tabBtns.forEach((b) => b.classList.toggle("active", b === btn));
      tabPanels.forEach((p) => p.classList.toggle("active", p.id === target));
    });
  });

  function ensurePdfLib() {
    if (!window.PDFLib || !window.PDFLib.PDFDocument) {
      throw new Error(T.pdfLibMissing || "PDF engine failed to load.");
    }
    return window.PDFLib.PDFDocument;
  }

  // ===== MERGE TAB =====
  const mergeList = [];
  const mergeDrop = document.getElementById("pdfMergeDrop");
  const mergeInput = document.getElementById("pdfMergeInput");
  const mergeQueue = document.getElementById("pdfMergeQueue");
  const mergeBtn = document.getElementById("pdfMergeBtn");
  const mergeClearBtn = document.getElementById("pdfMergeClearBtn");
  const mergeStatus = document.getElementById("pdfMergeStatus");

  if (mergeDrop) {
    wireDropzone(mergeDrop, mergeInput, async (incoming) => {
      const PDFDocument = ensurePdfLib();
      for (const file of incoming) {
        if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) continue;
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const doc = await PDFDocument.load(bytes);
          mergeList.push({ file, bytes, pages: doc.getPageCount() });
        } catch (err) {
          mergeStatus.innerHTML = `<span class="badge badge-red">${escapeHtml(file.name)}: ${escapeHtml(T.pdfEncrypted || "Cannot read PDF (encrypted or invalid)")}</span>`;
        }
      }
      renderMergeQueue();
    });

    mergeClearBtn.addEventListener("click", () => {
      mergeList.length = 0;
      mergeStatus.textContent = "";
      renderMergeQueue();
    });

    mergeBtn.addEventListener("click", async () => {
      if (mergeList.length < 2) return;
      mergeBtn.disabled = true;
      mergeStatus.textContent = T.processing || "Merging PDFs locally...";
      try {
        const PDFDocument = ensurePdfLib();
        const merged = await PDFDocument.create();
        for (const item of mergeList) {
          const src = await PDFDocument.load(item.bytes);
          const copied = await merged.copyPages(src, src.getPageIndices());
          copied.forEach((p) => merged.addPage(p));
        }
        const outBytes = await merged.save();
        downloadBlob(new Blob([outBytes], { type: "application/pdf" }), "purebox-merged.pdf");
        mergeStatus.innerHTML = `<span class="badge badge-green">${escapeHtml(T.done || "Done!")} (${merged.getPageCount()} ${escapeHtml(T.pagesUnit || "pages")})</span>`;
      } catch (err) {
        mergeStatus.innerHTML = `<span class="badge badge-red">${escapeHtml(err.message)}</span>`;
      }
      mergeBtn.disabled = mergeList.length < 2;
    });
  }

  function renderMergeQueue() {
    mergeQueue.innerHTML = "";
    mergeList.forEach((item, idx) => {
      const row = document.createElement("div");
      row.className = "result-item";
      row.innerHTML = `
        <div class="result-left">
          <div>
            <div class="meta-title">${idx + 1}. ${escapeHtml(item.file.name)}</div>
            <div class="meta-sub">${formatBytes(item.file.size)} · ${item.pages} ${escapeHtml(T.pagesUnit || "pages")}</div>
          </div>
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-secondary btn-sm" data-act="up" ${idx === 0 ? "disabled" : ""}>↑</button>
          <button type="button" class="btn btn-secondary btn-sm" data-act="down" ${idx === mergeList.length - 1 ? "disabled" : ""}>↓</button>
          <button type="button" class="btn btn-danger btn-sm" data-act="del">✕</button>
        </div>
      `;
      row.querySelector('[data-act="up"]').addEventListener("click", () => {
        [mergeList[idx - 1], mergeList[idx]] = [mergeList[idx], mergeList[idx - 1]];
        renderMergeQueue();
      });
      row.querySelector('[data-act="down"]').addEventListener("click", () => {
        [mergeList[idx + 1], mergeList[idx]] = [mergeList[idx], mergeList[idx + 1]];
        renderMergeQueue();
      });
      row.querySelector('[data-act="del"]').addEventListener("click", () => {
        mergeList.splice(idx, 1);
        renderMergeQueue();
      });
      mergeQueue.appendChild(row);
    });

    mergeBtn.disabled = mergeList.length < 2;
    mergeClearBtn.disabled = mergeList.length === 0;
  }

  // ===== SPLIT TAB =====
  let splitFile = null;
  const splitDrop = document.getElementById("pdfSplitDrop");
  const splitInput = document.getElementById("pdfSplitInput");
  const splitInfo = document.getElementById("pdfSplitInfo");
  const splitMode = document.getElementById("pdfSplitMode");
  const splitRangeField = document.getElementById("pdfRangeField");
  const splitChunkField = document.getElementById("pdfChunkField");
  const splitRangeInput = document.getElementById("pdfRangeInput");
  const splitChunkInput = document.getElementById("pdfChunkInput");
  const splitBtn = document.getElementById("pdfSplitBtn");
  const splitStatus = document.getElementById("pdfSplitStatus");

  if (splitDrop) {
    splitMode.addEventListener("change", () => {
      splitRangeField.classList.toggle("hidden", splitMode.value !== "range");
      splitChunkField.classList.toggle("hidden", splitMode.value !== "chunk");
    });

    wireDropzone(splitDrop, splitInput, async (incoming) => {
      const file = incoming.find((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
      if (!file) return;
      try {
        const PDFDocument = ensurePdfLib();
        const bytes = new Uint8Array(await file.arrayBuffer());
        const doc = await PDFDocument.load(bytes);
        const total = doc.getPageCount();
        splitFile = { file, bytes, total };
        splitInfo.innerHTML = `<span class="badge badge-blue">${escapeHtml(file.name)}</span> · ${formatBytes(file.size)} · <strong>${total} ${escapeHtml(T.pagesUnit || "pages")}</strong>`;
        splitRangeInput.placeholder = `1-${Math.min(3, total)}`;
        splitBtn.disabled = false;
        splitStatus.textContent = "";
      } catch (err) {
        splitFile = null;
        splitBtn.disabled = true;
        splitInfo.innerHTML = `<span class="badge badge-red">${escapeHtml(T.pdfEncrypted || "Cannot read PDF (encrypted or invalid)")}</span>`;
      }
    });

    splitBtn.addEventListener("click", async () => {
      if (!splitFile) return;
      splitBtn.disabled = true;
      splitStatus.textContent = T.processing || "Processing PDF locally...";
      try {
        const PDFDocument = ensurePdfLib();
        const src = await PDFDocument.load(splitFile.bytes);
        const total = splitFile.total;
        const mode = splitMode.value;

        if (mode === "range") {
          const indices = parsePageRanges(splitRangeInput.value, total);
          if (indices.length === 0) {
            throw new Error(T.invalidRange || "Please enter valid page numbers, e.g. 1-3, 5");
          }
          const outDoc = await PDFDocument.create();
          const pages = await outDoc.copyPages(src, indices);
          pages.forEach((p) => outDoc.addPage(p));
          const outBytes = await outDoc.save();
          downloadBlob(new Blob([outBytes], { type: "application/pdf" }), replaceExt(splitFile.file.name, "extracted.pdf"));
          splitStatus.innerHTML = `<span class="badge badge-green">${escapeHtml(T.done || "Done!")} (${indices.length} ${escapeHtml(T.pagesUnit || "pages")})</span>`;
        } else {
          const chunkSize = mode === "every" ? 1 : Math.max(1, parseInt(splitChunkInput.value, 10) || 1);
          const entries = [];
          let part = 1;
          for (let i = 0; i < total; i += chunkSize) {
            const slice = [];
            for (let j = i; j < Math.min(total, i + chunkSize); j++) slice.push(j);
            const outDoc = await PDFDocument.create();
            const pages = await outDoc.copyPages(src, slice);
            pages.forEach((p) => outDoc.addPage(p));
            const outBytes = await outDoc.save();
            const padded = String(part).padStart(3, "0");
            entries.push({ name: `part-${padded}.pdf`, data: outBytes });
            part += 1;
          }
          const zipBlob = createZipBlob(entries);
          downloadBlob(zipBlob, replaceExt(splitFile.file.name, "split.zip"));
          splitStatus.innerHTML = `<span class="badge badge-green">${escapeHtml(T.done || "Done!")} (${entries.length} PDFs in ZIP)</span>`;
        }
      } catch (err) {
        splitStatus.innerHTML = `<span class="badge badge-red">${escapeHtml(err.message)}</span>`;
      }
      splitBtn.disabled = false;
    });
  }

  function parsePageRanges(input, maxPages) {
    const clean = (input || "").trim();
    if (!clean) return [];
    const indices = [];
    const seen = new Set();
    for (const part of clean.split(",")) {
      const token = part.trim();
      if (!token) continue;
      if (token.includes("-")) {
        const [aStr, bStr] = token.split("-").map((s) => s.trim());
        const a = parseInt(aStr, 10);
        const b = parseInt(bStr, 10);
        if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b > maxPages || a > b) return [];
        for (let p = a; p <= b; p++) {
          if (!seen.has(p - 1)) {
            seen.add(p - 1);
            indices.push(p - 1);
          }
        }
      } else {
        const p = parseInt(token, 10);
        if (!Number.isInteger(p) || p < 1 || p > maxPages) return [];
        if (!seen.has(p - 1)) {
          seen.add(p - 1);
          indices.push(p - 1);
        }
      }
    }
    return indices;
  }
})();
