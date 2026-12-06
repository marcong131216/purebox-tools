(function () {
  "use strict";

  const { formatBytes, wireDropzone, downloadBlob, createZipBlob, escapeHtml, replaceExt } = window.PureBox;
  const T = window.PAGE_I18N || {};

  const state = {
    files: [],
    results: []
  };

  const dropzone = document.getElementById("imgDropzone");
  const fileInput = document.getElementById("imgInput");
  const formatSelect = document.getElementById("imgFormat");
  const qualityInput = document.getElementById("imgQuality");
  const qualityVal = document.getElementById("imgQualityVal");
  const maxWidthInput = document.getElementById("imgMaxWidth");
  const processBtn = document.getElementById("imgProcessBtn");
  const zipBtn = document.getElementById("imgZipBtn");
  const clearBtn = document.getElementById("imgClearBtn");
  const queueInfo = document.getElementById("imgQueueInfo");
  const resultList = document.getElementById("imgResultList");

  if (!dropzone) return;

  qualityInput.addEventListener("input", () => {
    qualityVal.textContent = Math.round(parseFloat(qualityInput.value) * 100) + "%";
  });

  function updateQueueUI() {
    if (state.files.length === 0) {
      queueInfo.textContent = "";
      processBtn.disabled = true;
      clearBtn.disabled = true;
    } else {
      const total = state.files.reduce((sum, f) => sum + f.size, 0);
      queueInfo.textContent = (T.selectedCount || "{n} files ({s})")
        .replace("{n}", state.files.length)
        .replace("{s}", formatBytes(total));
      processBtn.disabled = false;
      clearBtn.disabled = false;
    }
    zipBtn.disabled = state.results.length < 2;
  }

  wireDropzone(dropzone, fileInput, (incoming) => {
    const valid = incoming.filter((f) => f.type.startsWith("image/"));
    if (valid.length === 0) return;
    state.files.push(...valid);
    updateQueueUI();
    processAll();
  });

  clearBtn.addEventListener("click", () => {
    state.results.forEach((r) => r.thumbUrl && URL.revokeObjectURL(r.thumbUrl));
    state.files = [];
    state.results = [];
    resultList.innerHTML = "";
    updateQueueUI();
  });

  processBtn.addEventListener("click", processAll);

  zipBtn.addEventListener("click", async () => {
    if (state.results.length === 0) return;
    zipBtn.disabled = true;
    const entries = [];
    for (const item of state.results) {
      const buf = await item.blob.arrayBuffer();
      entries.push({ name: item.outputName, data: new Uint8Array(buf) });
    }
    const zipBlob = createZipBlob(entries);
    downloadBlob(zipBlob, "purebox-compressed-images.zip");
    zipBtn.disabled = false;
  });

  function resolveOutputMime(file) {
    const selected = formatSelect.value;
    if (selected !== "auto") return selected;
    if (file.type === "image/png") return "image/webp";
    if (file.type === "image/webp") return "image/webp";
    return "image/jpeg";
  }

  function mimeToExt(mime) {
    if (mime === "image/webp") return "webp";
    if (mime === "image/png") return "png";
    return "jpg";
  }

  async function compressOne(file, quality, maxWidth) {
    const bitmap = await createImageBitmap(file);
    let targetW = bitmap.width;
    let targetH = bitmap.height;

    if (maxWidth > 0 && targetW > maxWidth) {
      targetH = Math.round((bitmap.height * maxWidth) / targetW);
      targetW = maxWidth;
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");

    const mime = resolveOutputMime(file);
    if (mime === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close();

    const blob = await new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b), mime, quality);
    });

    const ext = mimeToExt(mime);
    const outputName = replaceExt(file.name, ext);
    const thumbUrl = URL.createObjectURL(blob);

    return {
      originalName: file.name,
      outputName,
      originalSize: file.size,
      newSize: blob.size,
      width: targetW,
      height: targetH,
      blob,
      thumbUrl
    };
  }

  async function processAll() {
    if (state.files.length === 0) return;
    processBtn.disabled = true;
    zipBtn.disabled = true;

    state.results.forEach((r) => r.thumbUrl && URL.revokeObjectURL(r.thumbUrl));
    state.results = [];
    resultList.innerHTML = `<div class="meta-sub">${escapeHtml(T.processing || "Processing locally...")}</div>`;

    const quality = parseFloat(qualityInput.value);
    const maxWidth = parseInt(maxWidthInput.value, 10) || 0;

    const results = [];
    for (const file of state.files) {
      try {
        const res = await compressOne(file, quality, maxWidth);
        results.push(res);
      } catch (err) {
        results.push({
          originalName: file.name,
          error: err && err.message ? err.message : "Failed"
        });
      }
    }

    state.results = results.filter((r) => !r.error);
    renderResults(results);
    updateQueueUI();
  }

  function renderResults(results) {
    resultList.innerHTML = "";
    for (const item of results) {
      const row = document.createElement("div");
      row.className = "result-item";

      if (item.error) {
        row.innerHTML = `
          <div class="result-left">
            <div>
              <div class="meta-title">${escapeHtml(item.originalName)}</div>
              <div class="meta-sub"><span class="badge badge-red">${escapeHtml(item.error)}</span></div>
            </div>
          </div>`;
        resultList.appendChild(row);
        continue;
      }

      const diffPct = Math.round(((item.originalSize - item.newSize) / item.originalSize) * 100);
      const badgeClass = diffPct >= 0 ? "badge-green" : "badge-amber";
      const badgeText = diffPct >= 0 ? `-${diffPct}%` : `+${Math.abs(diffPct)}%`;

      row.innerHTML = `
        <div class="result-left">
          <img class="thumb" src="${item.thumbUrl}" alt="">
          <div>
            <div class="meta-title">${escapeHtml(item.outputName)}</div>
            <div class="meta-sub">
              ${formatBytes(item.originalSize)} → <strong>${formatBytes(item.newSize)}</strong>
              <span class="badge ${badgeClass}">${badgeText}</span>
              · ${item.width}×${item.height}px
            </div>
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm">${escapeHtml(T.download || "Download")}</button>
      `;

      row.querySelector("button").addEventListener("click", () => {
        downloadBlob(item.blob, item.outputName);
      });

      resultList.appendChild(row);
    }
  }

  updateQueueUI();
})();
