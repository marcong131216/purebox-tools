#!/usr/bin/env python3
"""Static site generator for PureBox three-language privacy tools."""

import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOCALES_DIR = ROOT / "locales"
CONFIG_PATH = ROOT / "site.config.json"

LANGS = ["en", "zh-tw", "zh-cn"]
HREFLANG_MAP = {
    "en": "en",
    "zh-tw": "zh-Hant",
    "zh-cn": "zh-Hans",
}

PAGES = [
    {"id": "home", "slug": ""},
    {"id": "imageCompressor", "slug": "image-compressor"},
    {"id": "exifWatermark", "slug": "exif-watermark"},
    {"id": "pdfTools", "slug": "pdf-tools"},
    {"id": "privacy", "slug": "privacy"},
]


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def esc(text: str) -> str:
    return html.escape(str(text), quote=True)


def render_head(
    *,
    title: str,
    desc: str,
    html_lang: str,
    asset_prefix: str,
    site_url: str,
    current_lang: str,
    slug: str,
    config: dict,
) -> str:
    base = site_url.rstrip("/")
    page_tail = f"{slug}/" if slug else ""
    canonical = f"{base}/{current_lang}/{page_tail}"

    hreflangs = []
    for l in LANGS:
        hreflangs.append(
            f'  <link rel="alternate" hreflang="{HREFLANG_MAP[l]}" href="{esc(base)}/{l}/{page_tail}">'
        )
    hreflangs.append(
        f'  <link rel="alternate" hreflang="x-default" href="{esc(base)}/en/{page_tail}">'
    )

    adsense_client = config.get("monetization", {}).get("adsenseClient", "").strip()
    adsense_tag = ""
    if adsense_client:
        adsense_tag = (
            f'  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={esc(adsense_client)}" '
            f'crossorigin="anonymous"></script>\n'
        )

    cf_token = config.get("analytics", {}).get("cloudflareBeaconToken", "").strip()
    cf_tag = ""
    if cf_token:
        cf_tag = (
            f'  <script defer src="https://static.cloudflareinsights.com/beacon.min.js" '
            f'data-cf-beacon=\'{{"token": "{esc(cf_token)}"}}\'></script>\n'
        )

    impact_id = config.get("analytics", {}).get("impactTagId", "").strip()
    impact_tag = ""
    if impact_id:
        impact_tag = (
            f'  <script type="text/javascript">(function(i,m,p,a,c,t){{c.ire_o=p;c[p]=c[p]||function(){{(c[p].a=c[p].a||[]).push(arguments)}};'
            f't=a.createElement(m);var z=a.getElementsByTagName(m)[0];t.async=1;t.src=i;z.parentNode.insertBefore(t,z)}})'
            f'(\'https://utt.impactcdn.com/{esc(impact_id)}.js\',\'script\',\'impactStat\',document,window);'
            f'impactStat(\'transformLinks\');impactStat(\'trackImpression\');</script>\n'
        )

    return f"""<!DOCTYPE html>
<html lang="{esc(html_lang)}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{esc(title)}</title>
  <meta name="description" content="{esc(desc)}">
  <link rel="canonical" href="{esc(canonical)}">
{chr(10).join(hreflangs)}
  <link rel="stylesheet" href="{asset_prefix}assets/css/style.css">
{adsense_tag}{cf_tag}{impact_tag}</head>"""


def render_header(t: dict, lang: str, slug: str, depth: int, config: dict) -> str:
    up_to_root = "../" * depth
    lang_home = "./" if depth == 1 else "../"
    page_tail = f"{slug}/" if slug else ""

    nav_items = [
        ("home", t["navHome"], lang_home),
        ("imageCompressor", t["navImg"], f"{lang_home}image-compressor/"),
        ("exifWatermark", t["navExif"], f"{lang_home}exif-watermark/"),
        ("pdfTools", t["navPdf"], f"{lang_home}pdf-tools/"),
        ("privacy", t["navPrivacy"], f"{lang_home}privacy/"),
    ]

    current_page_id = next(p["id"] for p in PAGES if p["slug"] == slug)
    nav_html = "\n".join(
        f'          <a class="nav-link{" active" if pid == current_page_id else ""}" href="{href}">{esc(label)}</a>'
        for pid, label, href in nav_items
    )

    lang_labels = {"en": "EN", "zh-tw": "繁中", "zh-cn": "简中"}
    lang_links = "\n".join(
        f'          <a class="lang-btn{" active" if l == lang else ""}" href="{up_to_root}{l}/{page_tail}">{lang_labels[l]}</a>'
        for l in LANGS
    )

    support_url = config.get("monetization", {}).get("supportUrl", "").strip()
    support_html = ""
    if support_url:
        support_html = f'<a class="btn btn-secondary btn-sm" href="{esc(support_url)}" target="_blank" rel="noopener noreferrer">{esc(t["supportBtn"])}</a>'

    brand = config.get("brandName", "PureBox")
    return f"""  <header class="site-header">
    <div class="container nav-inner">
      <a class="brand" href="{lang_home}">
        <span class="brand-mark">P</span>
        <span>{esc(brand)}</span>
      </a>
      <nav class="nav-links" aria-label="Main">
{nav_html}
      </nav>
      <div class="nav-actions">
        <div class="lang-switcher" aria-label="Language">
{lang_links}
        </div>
        {support_html}
        <button id="themeToggle" class="icon-btn" type="button" aria-label="Toggle theme">🌙</button>
      </div>
    </div>
  </header>"""


def render_monetization(t: dict, page_key: str, config: dict) -> str:
    mon = config.get("monetization", {})
    show_placeholders = mon.get("showAffiliatePlaceholders", False)
    items = mon.get("affiliates", {}).get(page_key, [])
    visible_items = [
        item for item in items
        if show_placeholders or (item.get("url") and not item["url"].startswith("#"))
    ]

    parts = []
    if visible_items:
        cards = []
        for item in visible_items:
            url = item.get("url", "#")
            is_placeholder = url.startswith("#")
            target_attr = "" if is_placeholder else ' target="_blank" rel="noopener noreferrer sponsored"'
            cards.append(f"""        <div class="card affiliate-card">
          <div>
            <span class="badge badge-blue">{esc(t[item["badgeKey"]])}</span>
            <h3 style="margin:10px 0 6px;font-size:1.05rem;">{esc(t[item["titleKey"]])}</h3>
            <p style="margin:0;color:var(--text-muted);font-size:0.9rem;">{esc(t[item["descKey"]])}</p>
          </div>
          <div>
            <a class="btn btn-secondary btn-sm" href="{esc(url)}"{target_attr}>{esc(t["recAction"])}</a>
          </div>
        </div>""")
        parts.append(f"""    <section class="section">
      <h2 class="section-title">{esc(t["recTitle"])}</h2>
      <div class="grid-2">
{chr(10).join(cards)}
      </div>
      <p class="affiliate-disclosure">{esc(t["footerDisclosure"])}</p>
    </section>""")

    adsense_client = mon.get("adsenseClient", "").strip()
    if adsense_client:
        parts.append(f"""    <div class="ad-slot">
      <ins class="adsbygoogle" style="display:block" data-ad-client="{esc(adsense_client)}" data-ad-format="auto" data-full-width-responsive="true"></ins>
      <script>(adsbygoogle = window.adsbygoogle || []).push({{}});</script>
    </div>""")
    elif show_placeholders:
        parts.append(f'    <div class="ad-slot">{esc(t["adSlotText"])}</div>')

    return "\n".join(parts)


def render_footer(t: dict, depth: int, config: dict) -> str:
    lang_home = "./" if depth == 1 else "../"
    brand = config.get("brandName", "PureBox")
    feedback_url = config.get("feedbackUrl", "").strip()
    feedback_html = ""
    if feedback_url:
        feedback_html = f'\n        <a href="{esc(feedback_url)}" target="_blank" rel="noopener noreferrer">{esc(t["navFeedback"])}</a>'
    return f"""  <footer class="site-footer">
    <div class="container footer-inner">
      <div>© 2026 {esc(brand)} · {esc(t["footerCopy"])}</div>
      <div class="footer-links">
        <a href="{lang_home}image-compressor/">{esc(t["navImg"])}</a>
        <a href="{lang_home}exif-watermark/">{esc(t["navExif"])}</a>
        <a href="{lang_home}pdf-tools/">{esc(t["navPdf"])}</a>
        <a href="{lang_home}privacy/">{esc(t["navPrivacy"])}</a>{feedback_html}
      </div>
    </div>
  </footer>"""


def render_home_body(t: dict, config: dict) -> str:
    return f"""  <main class="container">
    <section class="hero">
      <div class="privacy-pill"><span class="dot-live"></span><span>{esc(t["privacyBadge"])}</span></div>
      <h1>{esc(t["homeHeroTitle"])}</h1>
      <p>{esc(t["homeHeroSub"])}</p>
    </section>

    <section class="grid-3">
      <article class="card tool-card">
        <div>
          <div class="tool-icon">🖼️</div>
          <h2>{esc(t["imgCardTitle"])}</h2>
          <p>{esc(t["imgCardDesc"])}</p>
        </div>
        <a class="btn btn-primary" href="./image-compressor/">{esc(t["openTool"])}</a>
      </article>

      <article class="card tool-card">
        <div>
          <div class="tool-icon">🛡️</div>
          <h2>{esc(t["exifCardTitle"])}</h2>
          <p>{esc(t["exifCardDesc"])}</p>
        </div>
        <a class="btn btn-primary" href="./exif-watermark/">{esc(t["openTool"])}</a>
      </article>

      <article class="card tool-card">
        <div>
          <div class="tool-icon">📄</div>
          <h2>{esc(t["pdfCardTitle"])}</h2>
          <p>{esc(t["pdfCardDesc"])}</p>
        </div>
        <a class="btn btn-primary" href="./pdf-tools/">{esc(t["openTool"])}</a>
      </article>
    </section>

    <section class="section">
      <h2 class="section-title">{esc(t["whyTitle"])}</h2>
      <div class="grid-3">
        <div class="card">
          <h3 style="margin:0 0 6px;">🔒 {esc(t["why1Title"])}</h3>
          <p style="margin:0;color:var(--text-muted);font-size:0.93rem;">{esc(t["why1Desc"])}</p>
        </div>
        <div class="card">
          <h3 style="margin:0 0 6px;">⚡ {esc(t["why2Title"])}</h3>
          <p style="margin:0;color:var(--text-muted);font-size:0.93rem;">{esc(t["why2Desc"])}</p>
        </div>
        <div class="card">
          <h3 style="margin:0 0 6px;">💚 {esc(t["why3Title"])}</h3>
          <p style="margin:0;color:var(--text-muted);font-size:0.93rem;">{esc(t["why3Desc"])}</p>
        </div>
      </div>
    </section>
  </main>"""


def render_image_compressor_body(t: dict, config: dict) -> str:
    i18n_payload = {
        "selectedCount": t["selectedCount"],
        "processing": t["processing"],
        "download": t["download"],
    }
    mon_html = render_monetization(t, "imageCompressor", config)
    return f"""  <main class="container">
    <div class="page-head">
      <div class="privacy-pill"><span class="dot-live"></span><span>{esc(t["privacyBadge"])}</span></div>
      <h1>{esc(t["imgH1"])}</h1>
      <p>{esc(t["imgLead"])}</p>
    </div>

    <section class="card">
      <div id="imgDropzone" class="dropzone" tabindex="0" role="button">
        <div class="dropzone-icon">🖼️</div>
        <div class="dropzone-title">{esc(t["imgDropTitle"])}</div>
        <div class="dropzone-sub">{esc(t["imgDropSub"])}</div>
        <input id="imgInput" type="file" accept="image/*" multiple class="hidden">
      </div>

      <div class="controls-grid">
        <div class="field">
          <label for="imgFormat">{esc(t["imgFormatLabel"])}</label>
          <select id="imgFormat">
            <option value="auto">{esc(t["imgFormatAuto"])}</option>
            <option value="image/webp">{esc(t["imgFormatWebp"])}</option>
            <option value="image/jpeg">{esc(t["imgFormatJpg"])}</option>
            <option value="image/png">{esc(t["imgFormatPng"])}</option>
          </select>
        </div>
        <div class="field">
          <label for="imgQuality">{esc(t["imgQualityLabel"])}: <strong id="imgQualityVal">82%</strong></label>
          <input id="imgQuality" type="range" min="0.1" max="1.0" step="0.02" value="0.82">
        </div>
        <div class="field">
          <label for="imgMaxWidth">{esc(t["imgMaxWLabel"])}</label>
          <input id="imgMaxWidth" type="number" min="100" max="10000" placeholder="{esc(t["imgMaxWPlaceholder"])}">
        </div>
      </div>

      <div class="action-bar">
        <button id="imgProcessBtn" type="button" class="btn btn-primary" disabled>{esc(t["imgProcessBtn"])}</button>
        <button id="imgZipBtn" type="button" class="btn btn-emerald" disabled>{esc(t["imgZipBtn"])}</button>
        <button id="imgClearBtn" type="button" class="btn btn-secondary" disabled>{esc(t["clearBtn"])}</button>
        <span id="imgQueueInfo" class="meta-sub"></span>
      </div>

      <div class="notice">{esc(t["imgTip"])}</div>
      <div id="imgResultList" class="result-list"></div>
    </section>

{mon_html}
  </main>
  <script>window.PAGE_I18N = {json.dumps(i18n_payload, ensure_ascii=False)};</script>
  <script src="../../assets/js/common.js"></script>
  <script src="../../assets/js/image-compressor.js"></script>"""


def render_exif_body(t: dict, config: dict) -> str:
    i18n_payload = {
        "processing": t["processing"],
        "download": t["download"],
        "inspectTitle": t["inspectTitle"],
        "noExif": t["noExif"],
        "gpsWarning": t["gpsWarning"],
        "exifFound": t["exifFound"],
        "noReadableTags": t["noReadableTags"],
        "losslessClean": t["losslessClean"],
        "canvasClean": t["canvasClean"],
        "watermarked": t["watermarked"],
        "previewLabel": t["previewLabel"],
    }
    mon_html = render_monetization(t, "exifWatermark", config)
    return f"""  <main class="container">
    <div class="page-head">
      <div class="privacy-pill"><span class="dot-live"></span><span>{esc(t["privacyBadge"])}</span></div>
      <h1>{esc(t["exifH1"])}</h1>
      <p>{esc(t["exifLead"])}</p>
    </div>

    <section class="card">
      <div id="exifDropzone" class="dropzone" tabindex="0" role="button">
        <div class="dropzone-icon">🛡️</div>
        <div class="dropzone-title">{esc(t["exifDropTitle"])}</div>
        <div class="dropzone-sub">{esc(t["exifDropSub"])}</div>
        <input id="exifInput" type="file" accept="image/*" multiple class="hidden">
      </div>

      <div style="margin-top:18px;">
        <label class="checkbox-row">
          <input id="wmEnable" type="checkbox">
          <span>{esc(t["wmToggle"])}</span>
        </label>
      </div>

      <div id="wmOptions" class="controls-grid hidden">
        <div class="field">
          <label for="wmText">{esc(t["wmTextLabel"])}</label>
          <input id="wmText" type="text" value="{esc(t["wmDefaultText"])}">
        </div>
        <div class="field">
          <label for="wmMode">{esc(t["wmModeLabel"])}</label>
          <select id="wmMode">
            <option value="tiled">{esc(t["wmTiled"])}</option>
            <option value="corner">{esc(t["wmCorner"])}</option>
            <option value="center">{esc(t["wmCenter"])}</option>
          </select>
        </div>
        <div class="field">
          <label for="wmOpacity">{esc(t["wmOpacityLabel"])}: <strong id="wmOpacityVal">35%</strong></label>
          <input id="wmOpacity" type="range" min="0.1" max="0.9" step="0.05" value="0.35">
        </div>
        <div class="field">
          <label for="wmColor">{esc(t["wmColorLabel"])}</label>
          <input id="wmColor" type="color" value="#ffffff">
        </div>
      </div>

      <div class="action-bar">
        <button id="exifProcessBtn" type="button" class="btn btn-primary" disabled>{esc(t["exifProcessBtn"])}</button>
        <button id="exifZipBtn" type="button" class="btn btn-emerald" disabled>{esc(t["exifZipBtn"])}</button>
        <button id="exifClearBtn" type="button" class="btn btn-secondary" disabled>{esc(t["clearBtn"])}</button>
      </div>

      <div id="exifReportBox"></div>
      <div id="exifResultList" class="result-list"></div>
    </section>

{mon_html}
  </main>
  <script>window.PAGE_I18N = {json.dumps(i18n_payload, ensure_ascii=False)};</script>
  <script src="../../assets/js/common.js"></script>
  <script src="../../assets/js/exif-watermark.js"></script>"""


def render_pdf_body(t: dict, config: dict) -> str:
    i18n_payload = {
        "processing": t["processing"],
        "pagesUnit": t["pagesUnit"],
        "pdfEncrypted": t["pdfEncrypted"],
        "invalidRange": t["invalidRange"],
        "done": t["done"],
    }
    mon_html = render_monetization(t, "pdfTools", config)
    return f"""  <main class="container">
    <div class="page-head">
      <div class="privacy-pill"><span class="dot-live"></span><span>{esc(t["privacyBadge"])}</span></div>
      <h1>{esc(t["pdfH1"])}</h1>
      <p>{esc(t["pdfLead"])}</p>
    </div>

    <section class="card">
      <div class="tabs" role="tablist">
        <button type="button" class="tab-btn active" data-tab="panelMerge">{esc(t["tabMerge"])}</button>
        <button type="button" class="tab-btn" data-tab="panelSplit">{esc(t["tabSplit"])}</button>
      </div>

      <div id="panelMerge" class="tab-panel active">
        <div id="pdfMergeDrop" class="dropzone" tabindex="0" role="button">
          <div class="dropzone-icon">📄</div>
          <div class="dropzone-title">{esc(t["pdfMergeDropTitle"])}</div>
          <div class="dropzone-sub">{esc(t["pdfMergeDropSub"])}</div>
          <input id="pdfMergeInput" type="file" accept="application/pdf,.pdf" multiple class="hidden">
        </div>

        <div id="pdfMergeQueue" class="result-list"></div>

        <div class="action-bar">
          <button id="pdfMergeBtn" type="button" class="btn btn-primary" disabled>{esc(t["pdfMergeBtn"])}</button>
          <button id="pdfMergeClearBtn" type="button" class="btn btn-secondary" disabled>{esc(t["clearBtn"])}</button>
          <span id="pdfMergeStatus" class="meta-sub"></span>
        </div>
      </div>

      <div id="panelSplit" class="tab-panel">
        <div id="pdfSplitDrop" class="dropzone" tabindex="0" role="button">
          <div class="dropzone-icon">✂️</div>
          <div class="dropzone-title">{esc(t["pdfSplitDropTitle"])}</div>
          <div class="dropzone-sub">{esc(t["pdfSplitDropSub"])}</div>
          <input id="pdfSplitInput" type="file" accept="application/pdf,.pdf" class="hidden">
        </div>

        <div id="pdfSplitInfo" style="margin-top:14px;"></div>

        <div class="controls-grid">
          <div class="field">
            <label for="pdfSplitMode">{esc(t["pdfSplitModeLabel"])}</label>
            <select id="pdfSplitMode">
              <option value="range">{esc(t["pdfModeRange"])}</option>
              <option value="every">{esc(t["pdfModeEvery"])}</option>
              <option value="chunk">{esc(t["pdfModeChunk"])}</option>
            </select>
          </div>
          <div id="pdfRangeField" class="field">
            <label for="pdfRangeInput">{esc(t["pdfRangeLabel"])}</label>
            <input id="pdfRangeInput" type="text" placeholder="1-3, 5">
          </div>
          <div id="pdfChunkField" class="field hidden">
            <label for="pdfChunkInput">{esc(t["pdfChunkLabel"])}</label>
            <input id="pdfChunkInput" type="number" min="1" value="2">
          </div>
        </div>

        <div class="action-bar">
          <button id="pdfSplitBtn" type="button" class="btn btn-primary" disabled>{esc(t["pdfSplitBtn"])}</button>
          <span id="pdfSplitStatus" class="meta-sub"></span>
        </div>
      </div>
    </section>

{mon_html}
  </main>
  <script>window.PAGE_I18N = {json.dumps(i18n_payload, ensure_ascii=False)};</script>
  <script src="../../assets/vendor/pdf-lib.min.js"></script>
  <script src="../../assets/js/common.js"></script>
  <script src="../../assets/js/pdf-tools.js"></script>"""


def render_privacy_body(t: dict, config: dict) -> str:
    sections = "\n".join(
        f"""      <div class="faq-item">
        <h3>{esc(sec["h"])}</h3>
        <p>{esc(sec["p"])}</p>
      </div>"""
        for sec in t["privacySections"]
    )
    email = config.get("contactEmail", "hello@example.com")
    return f"""  <main class="container">
    <div class="page-head">
      <div class="privacy-pill"><span class="dot-live"></span><span>{esc(t["privacyBadge"])}</span></div>
      <h1>{esc(t["privacyH1"])}</h1>
    </div>

    <section class="card">
{sections}
      <div class="faq-item">
        <h3>Contact</h3>
        <p><a href="mailto:{esc(email)}">{esc(email)}</a></p>
      </div>
    </section>
  </main>"""


def build_root_index(config: dict) -> str:
    brand = esc(config.get("brandName", "PureBox"))
    impact_id = config.get("analytics", {}).get("impactTagId", "").strip()
    impact_tag = ""
    if impact_id:
        impact_tag = (
            f'\n  <script type="text/javascript">(function(i,m,p,a,c,t){{c.ire_o=p;c[p]=c[p]||function(){{(c[p].a=c[p].a||[]).push(arguments)}};'
            f't=a.createElement(m);var z=a.getElementsByTagName(m)[0];t.async=1;t.src=i;z.parentNode.insertBefore(t,z)}})'
            f'(\'https://utt.impactcdn.com/{esc(impact_id)}.js\',\'script\',\'impactStat\',document,window);'
            f'impactStat(\'transformLinks\');impactStat(\'trackImpression\');</script>'
        )
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{brand} — 100% Local Image &amp; PDF Tools</title>
  <link rel="stylesheet" href="./assets/css/style.css">{impact_tag}
  <script>
    (function () {{
      var l = (navigator.language || "en").toLowerCase();
      if (l.startsWith("zh-tw") || l.startsWith("zh-hk") || l.startsWith("zh-mo") || l.includes("hant")) {{
        window.location.replace("./zh-tw/");
      }} else if (l.startsWith("zh")) {{
        window.location.replace("./zh-cn/");
      }} else {{
        window.location.replace("./en/");
      }}
    }})();
  </script>
</head>
<body>
  <main class="container" style="text-align:center;padding-top:80px;">
    <h1>{brand}</h1>
    <p style="color:var(--text-muted);margin-bottom:24px;">100% Local Browser Tools · Choose your language</p>
    <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
      <a class="btn btn-primary" href="./en/">English</a>
      <a class="btn btn-primary" href="./zh-tw/">繁體中文</a>
      <a class="btn btn-primary" href="./zh-cn/">简体中文</a>
    </div>
  </main>
</body>
</html>
"""


def build_sitemap(config: dict) -> str:
    base = config.get("siteUrl", "https://example.com").rstrip("/")
    urls = []
    for page in PAGES:
        tail = f"{page['slug']}/" if page["slug"] else ""
        for lang in LANGS:
            loc = f"{base}/{lang}/{tail}"
            links = "\n".join(
                f'    <xhtml:link rel="alternate" hreflang="{HREFLANG_MAP[l]}" href="{esc(base)}/{l}/{tail}" />'
                for l in LANGS
            )
            urls.append(
                f"""  <url>
    <loc>{esc(loc)}</loc>
{links}
  </url>"""
            )
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
{chr(10).join(urls)}
</urlset>
"""


def main() -> None:
    config = load_json(CONFIG_PATH)
    locales = {lang: load_json(LOCALES_DIR / f"{lang}.json") for lang in LANGS}

    (ROOT / "index.html").write_text(build_root_index(config), encoding="utf-8")
    (ROOT / ".nojekyll").write_text("", encoding="utf-8")

    site_url = config.get("siteUrl", "https://example.com").rstrip("/")
    (ROOT / "robots.txt").write_text(
        f"User-agent: *\nAllow: /\n\nSitemap: {site_url}/sitemap.xml\n",
        encoding="utf-8",
    )
    (ROOT / "sitemap.xml").write_text(build_sitemap(config), encoding="utf-8")

    for lang in LANGS:
        t = locales[lang]
        for page in PAGES:
            pid = page["id"]
            slug = page["slug"]
            depth = 1 if not slug else 2
            asset_prefix = "../" * depth
            out_dir = ROOT / lang if not slug else ROOT / lang / slug
            out_dir.mkdir(parents=True, exist_ok=True)

            if pid == "home":
                title, desc = t["homeTitle"], t["homeDesc"]
                body = render_home_body(t, config)
                tail_script = f'  <script src="{asset_prefix}assets/js/common.js"></script>'
            elif pid == "imageCompressor":
                title, desc = t["imgPageTitle"], t["imgPageDesc"]
                body = render_image_compressor_body(t, config)
                tail_script = ""
            elif pid == "exifWatermark":
                title, desc = t["exifPageTitle"], t["exifPageDesc"]
                body = render_exif_body(t, config)
                tail_script = ""
            elif pid == "pdfTools":
                title, desc = t["pdfPageTitle"], t["pdfPageDesc"]
                body = render_pdf_body(t, config)
                tail_script = ""
            else:
                title, desc = t["privacyTitle"], t["privacyDesc"]
                body = render_privacy_body(t, config)
                tail_script = f'  <script src="{asset_prefix}assets/js/common.js"></script>'

            head = render_head(
                title=title,
                desc=desc,
                html_lang=t["htmlLang"],
                asset_prefix=asset_prefix,
                site_url=site_url,
                current_lang=lang,
                slug=slug,
                config=config,
            )
            header = render_header(t, lang, slug, depth, config)
            footer = render_footer(t, depth, config)
            extra = f"\n{tail_script}" if tail_script else ""

            full_html = f"{head}\n<body>\n{header}\n{body}\n{footer}{extra}\n</body>\n</html>\n"
            (out_dir / "index.html").write_text(full_html, encoding="utf-8")

    print("Build complete: generated 15 localized pages + root index + sitemap.xml + robots.txt")


if __name__ == "__main__":
    main()
