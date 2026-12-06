(function () {
  "use strict";

  const { formatBytes, wireDropzone, downloadBlob, createZipBlob, escapeHtml, replaceExt } = window.PureBox;
  const T = window.PAGE_I18N || {};

  const state = {
    files: [],
    results: []
  };

  const dropzone = document.getElementById("exifDropzone");
  const fileInput = document.getElementById("exifInput");
  const wmEnable = document.getElementById("wmEnable");
  const wmOptions = document.getElementById("wmOptions");
  const wmText = document.getElementById("wmText");
  const wmMode = document.getElementById("wmMode");
  const wmOpacity = document.getElementById("wmOpacity");
  const wmOpacityVal = document.getElementById("wmOpacityVal");
  const wmColor = document.getElementById("wmColor");
  const processBtn = document.getElementById("exifProcessBtn");
  const zipBtn = document.getElementById("exifZipBtn");
  const clearBtn = document.getElementById("exifClearBtn");
  const exifReportBox = document.getElementById("exifReportBox");
  const resultList = document.getElementById("exifResultList");

  if (!dropzone) return;

  wmEnable.addEventListener("change", () => {
    wmOptions.classList.toggle("hidden", !wmEnable.checked);
    if (state.files.length > 0) processAll();
  });

  wmOpacity.addEventListener("input", () => {
    wmOpacityVal.textContent = Math.round(parseFloat(wmOpacity.value) * 100) + "%";
  });

  [wmText, wmMode, wmOpacity, wmColor].forEach((el) => {
    el.addEventListener("change", () => {
      if (wmEnable.checked && state.files.length > 0) processAll();
    });
  });

  wireDropzone(dropzone, fileInput, (incoming) => {
    const valid = incoming.filter((f) => f.type.startsWith("image/"));
    if (valid.length === 0) return;
    state.files.push(...valid);
    processBtn.disabled = false;
    clearBtn.disabled = false;
    processAll();
  });

  clearBtn.addEventListener("click", () => {
    state.results.forEach((r) => r.thumbUrl && URL.revokeObjectURL(r.thumbUrl));
    state.files = [];
    state.results = [];
    exifReportBox.innerHTML = "";
    resultList.innerHTML = "";
    processBtn.disabled = true;
    zipBtn.disabled = true;
    clearBtn.disabled = true;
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
    downloadBlob(createZipBlob(entries), "purebox-cleaned-images.zip");
    zipBtn.disabled = false;
  });

  // Minimal JPEG EXIF + GPS IFD reader
  function parseJpegExif(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    const info = { isJpeg: false, hasExif: false, hasGps: false, tags: {}, strippedSegments: 0 };
    if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) {
      return info;
    }
    info.isJpeg = true;
    let offset = 2;

    while (offset + 4 <= view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffda || marker === 0xffd9) break;
      if ((marker & 0xff00) !== 0xff00) break;
      const segLen = view.getUint16(offset, false);
      if (segLen < 2 || offset + segLen > view.byteLength) break;

      if (marker === 0xffe1 && segLen >= 10) {
        const hdr = readAscii(view, offset + 2, 4);
        if (hdr === "Exif") {
          info.hasExif = true;
          parseTiff(view, offset + 8, offset + segLen, info);
        }
      }
      if ((marker >= 0xffe1 && marker <= 0xffef && marker !== 0xffe2) || marker === 0xfffe) {
        info.strippedSegments += 1;
      }
      offset += segLen;
    }
    return info;
  }

  function readAscii(view, start, len) {
    let out = "";
    for (let i = 0; i < len && start + i < view.byteLength; i++) {
      const ch = view.getUint8(start + i);
      if (ch === 0) break;
      out += String.fromCharCode(ch);
    }
    return out;
  }

  function parseTiff(view, tiffStart, segEnd, info) {
    if (tiffStart + 8 > segEnd) return;
    const endianMark = view.getUint16(tiffStart, false);
    const le = endianMark === 0x4949;
    if (!le && endianMark !== 0x4d4d) return;
    const ifd0Offset = view.getUint32(tiffStart + 4, le);
    const ifd0Start = tiffStart + ifd0Offset;
    if (ifd0Start + 2 > segEnd) return;

    const count = view.getUint16(ifd0Start, le);
    let gpsOffset = null;
    for (let i = 0; i < count; i++) {
      const entry = ifd0Start + 2 + i * 12;
      if (entry + 12 > segEnd) break;
      const tag = view.getUint16(entry, le);
      const type = view.getUint16(entry + 2, le);
      const num = view.getUint32(entry + 4, le);
      const valOffset = view.getUint32(entry + 8, le);

      if (tag === 0x010f && type === 2) info.tags.Make = readAscii(view, tiffStart + valOffset, num);
      if (tag === 0x0110 && type === 2) info.tags.Model = readAscii(view, tiffStart + valOffset, num);
      if (tag === 0x0131 && type === 2) info.tags.Software = readAscii(view, tiffStart + valOffset, num);
      if (tag === 0x0132 && type === 2) info.tags.DateTime = readAscii(view, tiffStart + valOffset, num);
      if (tag === 0x8825) gpsOffset = valOffset;
    }

    if (gpsOffset !== null) {
      const gpsStart = tiffStart + gpsOffset;
      if (gpsStart + 2 <= segEnd) {
        const gCount = view.getUint16(gpsStart, le);
        let latRef = "", lonRef = "", latVals = null, lonVals = null;
        for (let i = 0; i < gCount; i++) {
          const entry = gpsStart + 2 + i * 12;
          if (entry + 12 > segEnd) break;
          const tag = view.getUint16(entry, le);
          const num = view.getUint32(entry + 4, le);
          const valOffset = view.getUint32(entry + 8, le);
          if (tag === 0x0001) latRef = String.fromCharCode(view.getUint8(entry + 8));
          if (tag === 0x0003) lonRef = String.fromCharCode(view.getUint8(entry + 8));
          if (tag === 0x0002 && num === 3) latVals = readRationals(view, tiffStart + valOffset, 3, le, segEnd);
          if (tag === 0x0004 && num === 3) lonVals = readRationals(view, tiffStart + valOffset, 3, le, segEnd);
        }
        if (latVals && lonVals) {
          info.hasGps = true;
          const lat = (latVals[0] + latVals[1] / 60 + latVals[2] / 3600) * (latRef === "S" ? -1 : 1);
          const lon = (lonVals[0] + lonVals[1] / 60 + lonVals[2] / 3600) * (lonRef === "W" ? -1 : 1);
          if (Number.isFinite(lat) && Number.isFinite(lon)) {
            info.tags.GPS = `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
          }
        } else if (gCount > 0) {
          info.hasGps = true;
        }
      }
    }
  }

  function readRationals(view, start, count, le, segEnd) {
    if (start + count * 8 > segEnd) return null;
    const arr = [];
    for (let i = 0; i < count; i++) {
      const n = view.getUint32(start + i * 8, le);
      const d = view.getUint32(start + i * 8 + 4, le);
      arr.push(d ? n / d : 0);
    }
    return arr;
  }

  // Lossless JPEG metadata stripper: keeps JFIF (APP0) and ICC (APP2), drops EXIF/XMP/IPTC/COM
  function stripJpegMetadata(arrayBuffer) {
    const src = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    if (src.length < 4 || view.getUint16(0, false) !== 0xffd8) {
      return null;
    }
    const chunks = [src.slice(0, 2)];
    let offset = 2;

    while (offset + 2 <= src.length) {
      const marker = view.getUint16(offset, false);
      if (marker === 0xffda) {
        // Start of Scan: copy the rest of the image stream verbatim
        chunks.push(src.slice(offset));
        break;
      }
      if (marker === 0xffd9) {
        chunks.push(src.slice(offset, offset + 2));
        break;
      }
      if ((marker & 0xff00) !== 0xff00) {
        chunks.push(src.slice(offset));
        break;
      }
      if (offset + 4 > src.length) break;
      const segLen = view.getUint16(offset + 2, false);
      const segEnd = offset + 2 + segLen;
      if (segLen < 2 || segEnd > src.length) break;

      const isMetadata =
        (marker >= 0xffe1 && marker <= 0xffef && marker !== 0xffe2) ||
        marker === 0xfffe;

      if (!isMetadata) {
        chunks.push(src.slice(offset, segEnd));
      }
      offset = segEnd;
    }

    return new Blob(chunks, { type: "image/jpeg" });
  }

  async function processWithCanvas(file, applyWatermark) {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();

    if (applyWatermark && wmText.value.trim()) {
      const text = wmText.value.trim();
      const baseDim = Math.min(canvas.width, canvas.height);
      const fontSize = Math.max(16, Math.round(baseDim * 0.045));
      ctx.save();
      ctx.font = `700 ${fontSize}px sans-serif`;
      ctx.fillStyle = wmColor.value || "#ffffff";
      ctx.globalAlpha = parseFloat(wmOpacity.value) || 0.35;
      ctx.textBaseline = "middle";

      const mode = wmMode.value;
      if (mode === "tiled") {
        ctx.textAlign = "center";
        const stepX = Math.max(fontSize * 6, ctx.measureText(text).width + fontSize * 2.5);
        const stepY = fontSize * 4.2;
        for (let y = -canvas.height * 0.3; y < canvas.height * 1.3; y += stepY) {
          for (let x = -canvas.width * 0.3; x < canvas.width * 1.3; x += stepX) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(-Math.PI / 6);
            ctx.fillText(text, 0, 0);
            ctx.restore();
          }
        }
      } else if (mode === "center") {
        ctx.textAlign = "center";
        ctx.fillText(text, canvas.width / 2, canvas.height / 2);
      } else {
        ctx.textAlign = "right";
        const pad = Math.round(fontSize * 0.9);
        ctx.fillText(text, canvas.width - pad, canvas.height - pad);
      }
      ctx.restore();
    }

    let mime = "image/png";
    let ext = "png";
    if (file.type === "image/jpeg") {
      mime = "image/jpeg";
      ext = "jpg";
    } else if (file.type === "image/webp") {
      mime = "image/webp";
      ext = "webp";
    }

    const blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b), mime, 0.92));
    return {
      blob,
      outputName: replaceExt(file.name, "clean." + ext)
    };
  }

  async function processAll() {
    if (state.files.length === 0) return;
    processBtn.disabled = true;
    zipBtn.disabled = true;

    state.results.forEach((r) => r.thumbUrl && URL.revokeObjectURL(r.thumbUrl));
    state.results = [];
    resultList.innerHTML = `<div class="meta-sub">${escapeHtml(T.processing || "Processing locally...")}</div>`;
    exifReportBox.innerHTML = "";

    const applyWm = wmEnable.checked;
    const reports = [];
    const results = [];

    for (const file of state.files) {
      const buf = await file.arrayBuffer();
      const exif = parseJpegExif(buf);
      reports.push({ name: file.name, exif });

      let outBlob;
      let outputName;
      let modeLabel;

      if (!applyWm && exif.isJpeg) {
        outBlob = stripJpegMetadata(buf);
        outputName = replaceExt(file.name, "clean.jpg");
        modeLabel = T.losslessClean || "Lossless EXIF Strip";
      } else {
        const res = await processWithCanvas(file, applyWm);
        outBlob = res.blob;
        outputName = res.outputName;
        modeLabel = applyWm ? (T.watermarked || "Cleaned + Watermarked") : (T.canvasClean || "Metadata Stripped");
      }

      results.push({
        originalName: file.name,
        outputName,
        originalSize: file.size,
        newSize: outBlob.size,
        modeLabel,
        exif,
        blob: outBlob,
        thumbUrl: URL.createObjectURL(outBlob)
      });
    }

    state.results = results;
    renderExifReport(reports[0]);
    renderResults(results);
    processBtn.disabled = false;
    zipBtn.disabled = results.length < 2;
  }

  function renderExifReport(first) {
    if (!first) return;
    const { name, exif } = first;
    let statusBadge = `<span class="badge badge-green">${escapeHtml(T.noExif || "No EXIF Found")}</span>`;
    if (exif.hasGps) {
      statusBadge = `<span class="badge badge-red">${escapeHtml(T.gpsWarning || "GPS Location Found & Stripped")}</span>`;
    } else if (exif.hasExif || exif.strippedSegments > 0) {
      statusBadge = `<span class="badge badge-amber">${escapeHtml(T.exifFound || "Metadata Found & Stripped")}</span>`;
    }

    const rows = Object.entries(exif.tags)
      .map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`)
      .join("");

    exifReportBox.innerHTML = `
      <div class="preview-box" style="text-align:left;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <strong>${escapeHtml(T.inspectTitle || "Privacy Inspection")}: ${escapeHtml(name)}</strong>
          ${statusBadge}
        </div>
        ${rows ? `<table class="exif-table">${rows}</table>` : `<div class="meta-sub" style="margin-top:8px;">${escapeHtml(T.noReadableTags || "No camera/GPS EXIF tags detected in this file.")}</div>`}
      </div>
    `;
  }

  function renderResults(results) {
    resultList.innerHTML = "";
    results.forEach((item, idx) => {
      const row = document.createElement("div");
      row.className = "result-item";
      row.innerHTML = `
        <div class="result-left">
          <img class="thumb" src="${item.thumbUrl}" alt="">
          <div>
            <div class="meta-title">${escapeHtml(item.outputName)}</div>
            <div class="meta-sub">
              ${formatBytes(item.originalSize)} → <strong>${formatBytes(item.newSize)}</strong>
              <span class="badge badge-blue">${escapeHtml(item.modeLabel)}</span>
            </div>
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm">${escapeHtml(T.download || "Download")}</button>
      `;
      row.querySelector("button").addEventListener("click", () => downloadBlob(item.blob, item.outputName));
      resultList.appendChild(row);

      if (idx === 0 && wmEnable.checked) {
        const preview = document.createElement("div");
        preview.className = "preview-box";
        preview.innerHTML = `<div class="meta-sub" style="margin-bottom:8px;">${escapeHtml(T.previewLabel || "Watermark Preview")}</div><img src="${item.thumbUrl}" alt="">`;
        resultList.appendChild(preview);
      }
    });
  }
})();
