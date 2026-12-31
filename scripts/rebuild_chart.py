"""Standalone prototype: Extract chart/table data via Gemini Vision and rebuild as a crisp 200-DPI PNG.

Usage:
    python scripts/rebuild_chart.py <image-or-folder> [--brand "LinguaPrep"] [--skip-existing]
    python scripts/rebuild_chart.py --rerender [json-or-folder] [--brand "NewBrand"]
"""

import argparse
import base64
import json
import mimetypes
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

DEFAULT_BRAND_NAME = "LinguaPrep"
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}
RENDERABLE_TYPES = {
    "bar",
    "grouped_bar",
    "horizontal_bar",
    "dot_plot",
    "line",
    "pie",
    "table",
    "compound",
}

GEMINI_VISION_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash",
]

PALETTE = [
    "#2563eb",  # blue
    "#10b981",  # emerald
    "#f59e0b",  # amber
    "#ef4444",  # rose/red
    "#8b5cf6",  # violet
    "#06b6d4",  # cyan
    "#ec4899",  # pink
    "#64748b",  # slate
]

SINGLE_BAR_PALETTE = [
    "#4f5d95",  # slate indigo
    "#d46a7e",  # dusty rose
    "#d99b26",  # amber gold
    "#5b9a72",  # sage green
    "#2e8b99",  # teal
    "#4a89c8",  # sky
    "#7c6bb0",  # muted violet
    "#64748b",  # slate
]

SMALL_TITLE_WORDS = {
    "a", "an", "and", "as", "at", "by", "for", "from", "in", "into",
    "nor", "of", "on", "or", "per", "the", "to", "vs", "with",
}
UPPER_ACRONYMS = {
    "us", "usa", "uk", "eu", "un", "gdp", "ai", "it", "co2", "cad",
    "usd", "pte", "celpip", "ielts", "clb", "stem", "oecd", "who", "hr",
}


def smart_title_case(text: str) -> str:
    s = str(text or "").strip()
    if not s or not any(ch.isalpha() for ch in s):
        return s
    # Only transform when extracted title is all-lowercase
    if s != s.lower():
        return s
    words = s.split()
    out = []
    for i, w in enumerate(words):
        core = re.sub(r"^[^A-Za-z0-9]+|[^A-Za-z0-9]+$", "", w)
        low = core.lower()
        after_colon = i > 0 and words[i - 1].endswith(":")
        if low in UPPER_ACRONYMS:
            out.append(w.replace(core, core.upper(), 1))
        elif i > 0 and not after_colon and low in SMALL_TITLE_WORDS:
            out.append(w.lower())
        elif core:
            cap = core[0].upper() + core[1:]
            out.append(w.replace(core, cap, 1))
        else:
            out.append(w)
    return " ".join(out)


def load_env(path: str = ".env.local") -> dict:
    env = dict(os.environ)
    p = Path(path)
    if p.exists():
        for line in p.read_text(encoding="utf-8-sig", errors="ignore").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            if k not in env or not env[k]:
                env[k] = v.strip().strip('"').strip("'")
    return env


def strip_json_fences(raw: str) -> str:
    s = str(raw or "").strip()
    s = re.sub(r"^```(?:json)?\s*", "", s, flags=re.I)
    s = re.sub(r"\s*```$", "", s)
    return s.strip()


def extract_chart_json(image_path: Path, api_key: str) -> tuple[dict, str]:
    mime_type, _ = mimetypes.guess_type(str(image_path))
    if not mime_type or not mime_type.startswith("image/"):
        mime_type = "image/png"
    b64 = base64.b64encode(image_path.read_bytes()).decode("ascii")

    prompt = (
        "Inspect this exam screenshot containing a chart, graph, table, or diagram. "
        "Extract EVERY visible title, axis label, category label, legend series, and exact numeric value with 100% precision.\n"
        "Return ONLY valid JSON matching this exact structure:\n"
        "{\n"
        '  "chart_type": "bar" | "grouped_bar" | "horizontal_bar" | "dot_plot" | "line" | "pie" | "table" | "compound" | "other",\n'
        '  "title": "Main title or empty string",\n'
        '  "subtitle": "Subtitle / note or empty string",\n'
        '  "x_label": "X-axis label or empty string",\n'
        '  "y_label": "Y-axis label or empty string",\n'
        '  "labels": ["Category 1", "Category 2", ...],\n'
        '  "series": [{ "name": "Series name", "values": [47.25, 33.70, ...], "value_labels": ["47.25", "33.70", ...] }],\n'
        '  "decimals": 2,\n'
        '  "has_data_labels": true,\n'
        '  "unit": "%, $, millions, etc. or empty string",\n'
        '  "table_headers": ["Col 1", "Col 2", ...],\n'
        '  "table_rows": [["r1c1", "r1c2"], ...],\n'
        '  "subcharts": [],\n'
        '  "visual_description": "Detailed visual description (especially required if chart_type is other)"\n'
        "}\n"
        "Rules:\n"
        "- Use 'horizontal_bar' when bars run left-to-right (categories on the Y-axis, values on the X-axis); list labels top-to-bottom.\n"
        "- Use 'dot_plot' when single circular dots are plotted horizontally per category along a numeric X-axis.\n"
        "- Use 'grouped_bar' when there are 2+ vertical bar series side-by-side; use 'bar' for a single vertical bar series.\n"
        "- Set 'has_data_labels' to true ONLY if numeric values are visibly printed on/next to bars, dots, or line points in the original screenshot. Set false for axis-only charts where values are only read from axis gridlines.\n"
        "- If the screenshot contains 2 distinct charts (e.g. a bar chart above a pie chart), set chart_type='compound' and return BOTH charts in 'subcharts' (each with its own chart_type, title, labels, series, has_data_labels, unit, decimals).\n"
        "- In series[*].values, output pure numbers (floats or ints) matching the exact length of labels.\n"
        "- In series[*].value_labels, copy the EXACT printed number strings from the chart when has_data_labels is true (preserving trailing zeros like '33.70'); leave empty [] when has_data_labels is false.\n"
        "- Set 'decimals' to the integer max decimal places shown on the chart's data labels (e.g. 2 for 47.25 / 33.70, 0 for whole integers).\n"
        "- If chart_type is 'table', populate table_headers and table_rows verbatim.\n"
        "- If the image is a map, process flowchart, photo, or non-standard graphic, set chart_type='other' and write a rich visual_description."
    )

    last_err = "No model succeeded"
    for model in GEMINI_VISION_MODELS:
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{urllib.parse.quote(model)}:generateContent?key={urllib.parse.quote(api_key)}"
        )
        body = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"text": prompt},
                        {"inline_data": {"mime_type": mime_type, "data": b64}},
                    ],
                }
            ],
            "generationConfig": {
                "temperature": 0.1,
                "maxOutputTokens": 2048,
                "responseMimeType": "application/json",
            },
        }
        try:
            req = urllib.request.Request(
                url,
                data=json.dumps(body).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=45) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            raw_text = "".join(
                part.get("text", "")
                for part in data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [])
            )
            parsed = json.loads(strip_json_fences(raw_text))
            if isinstance(parsed, dict) and parsed.get("chart_type"):
                return parsed, model
            last_err = f"{model}: missing chart_type in JSON"
        except Exception as exc:
            last_err = f"{model}: {exc}"
            continue

    raise RuntimeError(f"Gemini Vision extraction failed: {last_err}")


def _infer_decimals(data: dict, series: list) -> int | None:
    raw_dec = data.get("decimals")
    if isinstance(raw_dec, int) and 0 <= raw_dec <= 6:
        return raw_dec
    max_dec = 0
    saw_any = False
    for s in series:
        for lbl in (s.get("value_labels") or []):
            m = re.search(r"\.(\d+)", str(lbl))
            if m:
                max_dec = max(max_dec, len(m.group(1)))
                saw_any = True
            elif re.search(r"\d", str(lbl)):
                saw_any = True
    if saw_any:
        return max_dec
    all_int = True
    for s in series:
        for v in (s.get("values") or []):
            try:
                if not float(v).is_integer():
                    all_int = False
            except Exception:
                pass
    return 0 if all_int else None


def _fmt_num(val, unit: str = "", decimals: int | None = None, exact_label: str | None = None) -> str:
    if exact_label is not None and str(exact_label).strip():
        txt = str(exact_label).strip()
        if unit == "%" and not txt.endswith("%"):
            return f"{txt}%"
        if unit == "$" and not txt.startswith("$"):
            return f"${txt}"
        return txt
    try:
        f = float(val)
        if decimals is not None:
            txt = f"{f:.{decimals}f}"
        else:
            txt = f"{int(f)}" if f.is_integer() else f"{f:.2f}".rstrip("0").rstrip(".")
    except Exception:
        txt = str(val)
    if unit == "%":
        return f"{txt}%"
    if unit == "$":
        return f"${txt}"
    return f"{txt}{(' ' + unit) if unit and len(unit) <= 4 else ''}".strip()


def _should_show_data_labels(data: dict, chart_type: str) -> bool:
    raw = data.get("has_data_labels")
    if isinstance(raw, bool):
        return raw
    # Default True for pie slices and backward-compatibility with older JSONs lacking has_data_labels
    return True


def _get_valid_subcharts(data: dict) -> list[dict]:
    subs = data.get("subcharts")
    if not isinstance(subs, list):
        return []
    out = []
    for s in subs:
        if isinstance(s, dict):
            ct = str(s.get("chart_type") or "").strip().lower()
            if ct in (RENDERABLE_TYPES - {"compound"}):
                out.append(s)
    return out


def _draw_chart_on_axis(ax, data: dict, np, is_subchart: bool = False) -> None:
    chart_type = str(data.get("chart_type") or "").strip().lower()
    title = smart_title_case(str(data.get("title") or "").strip())
    subtitle = str(data.get("subtitle") or "").strip()
    x_label = str(data.get("x_label") or "").strip()
    y_label = str(data.get("y_label") or "").strip()
    unit = str(data.get("unit") or "").strip()
    labels = [str(x) for x in (data.get("labels") or [])]
    series = [s for s in (data.get("series") or []) if isinstance(s, dict)]
    decimals = _infer_decimals(data, series)
    show_labels = _should_show_data_labels(data, chart_type)

    if chart_type == "table":
        ax.axis("off")
        headers = [str(h) for h in (data.get("table_headers") or [])]
        rows = [[str(c) for c in r] for r in (data.get("table_rows") or []) if isinstance(r, list)]
        n_cols = max(1, len(headers) if headers else (len(rows[0]) if rows else 1))
        if title:
            ax.set_title(title, fontsize=12.5 if is_subchart else 13.5, fontweight="bold", color="#0f172a", pad=12)
        tbl = ax.table(
            cellText=rows if rows else [[""] * n_cols],
            colLabels=headers if headers else None,
            loc="center",
            cellLoc="center",
        )
        tbl.auto_set_font_size(False)
        tbl.set_fontsize(10)
        tbl.scale(1.0, 1.55)
        for (r_idx, _c_idx), cell in tbl.get_celld().items():
            cell.set_edgecolor("#cbd5e1")
            if headers and r_idx == 0:
                cell.set_facecolor("#1e293b")
                cell.set_text_props(color="#ffffff", fontweight="bold")
            else:
                cell.set_facecolor("#f8fafc" if r_idx % 2 == 1 else "#ffffff")
                cell.set_text_props(color="#0f172a")
        return

    if chart_type == "pie":
        vals = [float(v) for v in (series[0].get("values") or [])] if series else []
        colors = [SINGLE_BAR_PALETTE[i % len(SINGLE_BAR_PALETTE)] for i in range(len(vals))]
        wedges, texts, *rest = ax.pie(
            vals,
            labels=labels if len(labels) == len(vals) else None,
            autopct=(lambda pct: f"{pct:.1f}%") if show_labels else None,
            startangle=140,
            colors=colors,
            pctdistance=0.72,
            wedgeprops={"edgecolor": "#ffffff", "linewidth": 1.6},
            textprops={"fontsize": 10.5, "color": "#0f172a"},
        )
        autotexts = rest[0] if rest else []
        if show_labels and autotexts:
            for at in autotexts:
                at.set_color("#ffffff")
                at.set_fontweight("bold")
                at.set_fontsize(9.5)
        ax.axis("equal")

    elif chart_type == "horizontal_bar":
        y = np.arange(len(labels))
        n_series = max(1, len(series))
        is_single = n_series == 1
        height = 0.66 if is_single else min(0.66, 0.78 / n_series)
        for idx, s in enumerate(series):
            vals = [float(v) for v in (s.get("values") or [])][: len(labels)]
            val_labels = s.get("value_labels") if isinstance(s.get("value_labels"), list) else []
            offset = (idx - (n_series - 1) / 2.0) * height
            bar_colors = (
                [SINGLE_BAR_PALETTE[i % len(SINGLE_BAR_PALETTE)] for i in range(len(vals))]
                if is_single
                else PALETTE[idx % len(PALETTE)]
            )
            bars = ax.barh(
                y + offset,
                vals,
                height=height if is_single else height * 0.9,
                label=str(s.get("name") or f"Series {idx + 1}"),
                color=bar_colors,
                edgecolor="#ffffff",
                linewidth=0.8,
                zorder=3,
            )
            if show_labels:
                for b_i, (b, v) in enumerate(zip(bars, vals)):
                    exact_lbl = val_labels[b_i] if b_i < len(val_labels) else None
                    ax.annotate(
                        _fmt_num(v, unit, decimals=decimals, exact_label=exact_lbl),
                        xy=(b.get_width(), b.get_y() + b.get_height() / 2.0),
                        xytext=(5, 0),
                        textcoords="offset points",
                        ha="left",
                        va="center",
                        fontsize=10.0,
                        fontweight="bold",
                        color="#1e293b",
                    )
        ax.set_yticks(y)
        ax.set_yticklabels(labels, fontsize=11.0, color="#1e293b")
        ax.invert_yaxis()
        ax.tick_params(axis="x", labelsize=11.0, colors="#1e293b")
        ax.grid(axis="x", linestyle="--", alpha=0.45, color="#cbd5e1", zorder=0)
        ax.spines["top"].set_visible(False)
        ax.spines["right"].set_visible(False)
        xmin, xmax = ax.get_xlim()
        ax.set_xlim(xmin, xmax * (1.16 if show_labels else 1.06) if xmax > 0 else xmax + 1)
        if n_series > 1:
            ax.legend(frameon=True, facecolor="#f8fafc", edgecolor="#e2e8f0", fontsize=9.5)

    elif chart_type == "dot_plot":
        y = np.arange(len(labels))
        n_series = max(1, len(series))
        all_vals = []
        for s in series:
            for v in (s.get("values") or []):
                try:
                    all_vals.append(float(v))
                except Exception:
                    pass
        min_v = min(all_vals) if all_vals else 0.0
        max_v = max(all_vals) if all_vals else 10.0
        pad_x = max(1.0, (max_v - min_v) * 0.14) if max_v > min_v else max(1.0, abs(max_v) * 0.15)
        x_base = 0.0 if min_v >= 0 else min_v - pad_x

        # Faint dashed horizontal guide lines across each category row
        for yi in y:
            ax.axhline(yi, linestyle="--", linewidth=0.9, color="#cbd5e1", alpha=0.65, zorder=1)

        for idx, s in enumerate(series):
            vals = [float(v) for v in (s.get("values") or [])][: len(labels)]
            val_labels = s.get("value_labels") if isinstance(s.get("value_labels"), list) else []
            dot_colors = (
                [SINGLE_BAR_PALETTE[i % len(SINGLE_BAR_PALETTE)] for i in range(len(vals))]
                if n_series == 1
                else PALETTE[idx % len(PALETTE)]
            )
            ax.scatter(
                vals,
                y[: len(vals)],
                s=115,
                color=dot_colors,
                edgecolors="#ffffff",
                linewidths=1.4,
                label=str(s.get("name") or f"Series {idx + 1}"),
                zorder=4,
            )
            if show_labels:
                for p_i, (v, yi) in enumerate(zip(vals, y[: len(vals)])):
                    exact_lbl = val_labels[p_i] if p_i < len(val_labels) else None
                    ax.annotate(
                        _fmt_num(v, unit, decimals=decimals, exact_label=exact_lbl),
                        xy=(v, yi),
                        xytext=(8, 0),
                        textcoords="offset points",
                        ha="left",
                        va="center",
                        fontsize=10.0,
                        fontweight="bold",
                        color="#1e293b",
                    )
        ax.set_yticks(y)
        ax.set_yticklabels(labels, fontsize=11.0, color="#1e293b")
        ax.invert_yaxis()
        ax.tick_params(axis="x", labelsize=11.0, colors="#1e293b")
        ax.set_xlim(x_base, max_v + pad_x * (1.45 if show_labels else 0.85))
        ax.grid(axis="x", linestyle="--", alpha=0.45, color="#cbd5e1", zorder=0)
        ax.spines["top"].set_visible(False)
        ax.spines["right"].set_visible(False)
        if n_series > 1:
            ax.legend(frameon=True, facecolor="#f8fafc", edgecolor="#e2e8f0", fontsize=9.5)

    elif chart_type in ("bar", "grouped_bar"):
        x = np.arange(len(labels))
        n_series = max(1, len(series))
        is_single = n_series == 1
        is_compact = is_single and 0 < len(labels) <= 5 and not is_subchart
        width = 0.68 if is_compact else min(0.68, 0.78 / n_series)
        for idx, s in enumerate(series):
            vals = [float(v) for v in (s.get("values") or [])][: len(labels)]
            val_labels = s.get("value_labels") if isinstance(s.get("value_labels"), list) else []
            offset = (idx - (n_series - 1) / 2.0) * width
            bar_colors = (
                [SINGLE_BAR_PALETTE[i % len(SINGLE_BAR_PALETTE)] for i in range(len(vals))]
                if is_single
                else PALETTE[idx % len(PALETTE)]
            )
            bars = ax.bar(
                x + offset,
                vals,
                width=width if is_single else width * 0.92,
                label=str(s.get("name") or f"Series {idx + 1}"),
                color=bar_colors,
                edgecolor="#ffffff",
                linewidth=0.8,
                zorder=3,
            )
            if show_labels:
                for b_i, (b, v) in enumerate(zip(bars, vals)):
                    exact_lbl = val_labels[b_i] if b_i < len(val_labels) else None
                    ax.annotate(
                        _fmt_num(v, unit, decimals=decimals, exact_label=exact_lbl),
                        xy=(b.get_x() + b.get_width() / 2.0, b.get_height()),
                        xytext=(0, 4),
                        textcoords="offset points",
                        ha="center",
                        va="bottom",
                        fontsize=10.5 if is_compact else 10.0,
                        fontweight="bold",
                        color="#1e293b",
                    )
        ax.set_xticks(x)
        ax.set_xticklabels(labels, fontsize=11.0, color="#1e293b", rotation=18 if len(labels) > 6 else 0, ha="right" if len(labels) > 6 else "center")
        ax.tick_params(axis="y", labelsize=11.0, colors="#1e293b")
        if is_compact:
            ax.set_xlim(-0.58, len(labels) - 0.42)
        ax.grid(axis="y", linestyle="--", alpha=0.45, color="#cbd5e1", zorder=0)
        ax.spines["top"].set_visible(False)
        ax.spines["right"].set_visible(False)
        ymin, ymax = ax.get_ylim()
        ax.set_ylim(ymin, ymax * (1.13 if show_labels else 1.06) if ymax > 0 else ymax + 1)
        if n_series > 1:
            ax.legend(frameon=True, facecolor="#f8fafc", edgecolor="#e2e8f0", fontsize=9.5)

    elif chart_type == "line":
        x = np.arange(len(labels))
        for idx, s in enumerate(series):
            vals = [float(v) for v in (s.get("values") or [])][: len(labels)]
            val_labels = s.get("value_labels") if isinstance(s.get("value_labels"), list) else []
            color = PALETTE[idx % len(PALETTE)]
            ax.plot(
                x[: len(vals)],
                vals,
                marker="o",
                linewidth=2.4,
                markersize=6.5,
                label=str(s.get("name") or f"Series {idx + 1}"),
                color=color,
                zorder=3,
            )
            if show_labels:
                for p_i, (xi, v) in enumerate(zip(x[: len(vals)], vals)):
                    exact_lbl = val_labels[p_i] if p_i < len(val_labels) else None
                    ax.annotate(
                        _fmt_num(v, unit, decimals=decimals, exact_label=exact_lbl),
                        xy=(xi, v),
                        xytext=(0, 7),
                        textcoords="offset points",
                        ha="center",
                        va="bottom",
                        fontsize=10.0,
                        fontweight="bold",
                        color="#1e293b",
                    )
        ax.set_xticks(x)
        ax.set_xticklabels(labels, fontsize=11.0, color="#1e293b", rotation=18 if len(labels) > 6 else 0, ha="right" if len(labels) > 6 else "center")
        ax.tick_params(axis="y", labelsize=11.0, colors="#1e293b")
        ax.grid(True, linestyle="--", alpha=0.45, color="#cbd5e1", zorder=0)
        ax.spines["top"].set_visible(False)
        ax.spines["right"].set_visible(False)
        ymin, ymax = ax.get_ylim()
        ax.set_ylim(ymin, ymax * (1.13 if show_labels else 1.06) if ymax > 0 else ymax + 1)
        if len(series) > 1:
            ax.legend(frameon=True, facecolor="#f8fafc", edgecolor="#e2e8f0", fontsize=9.5)

    if x_label and chart_type != "pie":
        ax.set_xlabel(x_label, fontsize=10.5, fontweight="bold", color="#334155", labelpad=8)
    if y_label and chart_type != "pie":
        ax.set_ylabel(y_label, fontsize=10.5, fontweight="bold", color="#334155", labelpad=8)
    if title:
        full_title = f"{title}\n{subtitle}" if (subtitle and is_subchart) else title
        ax.set_title(
            full_title,
            fontsize=12.0 if is_subchart else 13.5,
            fontweight="bold",
            color="#0f172a",
            pad=12 if is_subchart else (16 if not subtitle else 24),
        )


def render_clean_chart(data: dict, out_png: Path, brand_name: str = DEFAULT_BRAND_NAME) -> None:
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        import numpy as np
    except ImportError as exc:
        raise RuntimeError(
            "matplotlib (and numpy) is required to render PNGs. Install with:\n"
            "  pip install matplotlib"
        ) from exc

    plt.rcParams.update(
        {
            "font.family": "sans-serif",
            "font.sans-serif": ["DejaVu Sans", "Segoe UI", "Arial", "Helvetica"],
            "axes.edgecolor": "#cbd5e1",
            "axes.linewidth": 0.9,
            "figure.facecolor": "#ffffff",
            "axes.facecolor": "#ffffff",
        }
    )

    subcharts = _get_valid_subcharts(data)
    if len(subcharts) >= 2:
        top_title = smart_title_case(str(data.get("title") or "").strip())
        fig, axes = plt.subplots(2, 1, figsize=(9.6, 9.8), dpi=200)
        _draw_chart_on_axis(axes[0], subcharts[0], np, is_subchart=True)
        _draw_chart_on_axis(axes[1], subcharts[1], np, is_subchart=True)
        if top_title:
            fig.suptitle(top_title, fontsize=14, fontweight="bold", color="#0f172a", y=0.985)
        if brand_name:
            fig.text(0.985, 0.01, brand_name, ha="right", va="bottom", fontsize=8.5, color="#94a3b8", fontweight="bold")
        plt.tight_layout(rect=[0.01, 0.025, 0.99, 0.955 if top_title else 0.99], h_pad=2.8)
        fig.savefig(out_png, dpi=200, facecolor="#ffffff")
        plt.close(fig)
        return

    chart_type = str(data.get("chart_type") or "").strip().lower()
    title = smart_title_case(str(data.get("title") or "").strip())
    subtitle = str(data.get("subtitle") or "").strip()
    labels = [str(x) for x in (data.get("labels") or [])]
    series = [s for s in (data.get("series") or []) if isinstance(s, dict)]

    if chart_type == "table":
        headers = [str(h) for h in (data.get("table_headers") or [])]
        rows = [[str(c) for c in r] for r in (data.get("table_rows") or []) if isinstance(r, list)]
        n_rows = max(1, len(rows))
        n_cols = max(1, len(headers) if headers else (len(rows[0]) if rows else 1))
        fig_h = max(3.6, 1.4 + (n_rows + 1) * 0.55)
        fig_w = max(7.5, min(13.0, n_cols * 2.1))
        fig, ax = plt.subplots(figsize=(fig_w, fig_h), dpi=200)
        _draw_chart_on_axis(ax, data, np, is_subchart=False)
        if subtitle:
            fig.text(0.5, 0.915, subtitle, ha="center", va="top", fontsize=9.5, color="#475569")
        if brand_name:
            fig.text(0.985, 0.015, brand_name, ha="right", va="bottom", fontsize=8.5, color="#94a3b8", fontweight="bold")
        plt.tight_layout(rect=[0.02, 0.04, 0.98, 0.92 if title else 0.96])
        fig.savefig(out_png, dpi=200, facecolor="#ffffff")
        plt.close(fig)
        return

    is_compact_single_bar = (
        chart_type in ("bar", "grouped_bar")
        and len(series) <= 1
        and 0 < len(labels) <= 5
    )
    if is_compact_single_bar:
        fig_w = max(6.2, min(7.8, 3.0 + len(labels) * 0.95))
        fig, ax = plt.subplots(figsize=(fig_w, 5.0), dpi=200)
    elif chart_type in ("horizontal_bar", "dot_plot"):
        fig_h = max(4.6, min(8.5, 1.8 + len(labels) * 0.62))
        fig, ax = plt.subplots(figsize=(9.6, fig_h), dpi=200)
    else:
        fig, ax = plt.subplots(figsize=(9.6, 5.8), dpi=200)

    _draw_chart_on_axis(ax, data, np, is_subchart=False)

    if subtitle and chart_type != "table":
        fig.text(0.5, 0.915, subtitle, ha="center", va="top", fontsize=9.5, color="#475569")
    if brand_name:
        fig.text(0.985, 0.015, brand_name, ha="right", va="bottom", fontsize=8.5, color="#94a3b8", fontweight="bold")
    plt.tight_layout(rect=[0.01, 0.03, 0.99, 0.95])
    fig.savefig(out_png, dpi=200, facecolor="#ffffff")
    plt.close(fig)


def collect_image_targets(target: Path) -> list[Path]:
    if target.is_file():
        return [target]
    if target.is_dir():
        files = [
            p
            for p in sorted(target.iterdir())
            if p.is_file()
            and p.suffix.lower() in IMAGE_EXTS
            and not p.name.lower().endswith("_clean.png")
        ]
        return files
    return []


def collect_json_targets(target: Path) -> list[Path]:
    if target.is_file() and target.suffix.lower() == ".json":
        return [target]
    if target.is_dir():
        return [p for p in sorted(target.iterdir()) if p.is_file() and p.suffix.lower() == ".json"]
    return []


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Extract chart/table data via Gemini Vision and rebuild crisp 200-DPI PNGs."
    )
    parser.add_argument(
        "target",
        nargs="?",
        default=None,
        help="Path to a single screenshot/JSON file or a folder (defaults to scripts/output_charts when --rerender is set).",
    )
    parser.add_argument(
        "--rerender",
        action="store_true",
        help="Skip Gemini Vision API and re-render PNG(s) directly from existing JSON files.",
    )
    parser.add_argument(
        "--brand",
        default=DEFAULT_BRAND_NAME,
        help=f'Override bottom-right footer text (default: "{DEFAULT_BRAND_NAME}").',
    )
    parser.add_argument(
        "--skip-existing",
        action="store_true",
        help="Skip items whose <stem>_clean.png already exists in scripts/output_charts/.",
    )
    args = parser.parse_args()

    out_dir = Path("scripts/output_charts")
    out_dir.mkdir(parents=True, exist_ok=True)
    brand_name = str(args.brand or "").strip()

    counts = {"total": 0, "rendered": 0, "other": 0, "skipped": 0, "failed": 0}

    if args.rerender:
        src_path = Path(args.target).expanduser().resolve() if args.target else out_dir.resolve()
        json_files = collect_json_targets(src_path)
        if not json_files:
            print(f"No .json files found at: {src_path}")
            sys.exit(1)

        print(f"[Rerender] Found {len(json_files)} JSON file(s) | brand=\"{brand_name}\"")
        for idx, jf in enumerate(json_files, start=1):
            counts["total"] += 1
            out_png = out_dir / f"{jf.stem}_clean.png"
            if args.skip_existing and out_png.exists():
                counts["skipped"] += 1
                print(f"  [{idx}/{len(json_files)}] SKIP {jf.name} (already exists)")
                continue
            try:
                data = json.loads(jf.read_text(encoding="utf-8"))
                chart_type = str(data.get("chart_type") or "").strip().lower()
                if chart_type in RENDERABLE_TYPES or len(_get_valid_subcharts(data)) >= 2:
                    render_clean_chart(data, out_png, brand_name=brand_name)
                    counts["rendered"] += 1
                    print(f"  [{idx}/{len(json_files)}] OK   {jf.name} ({chart_type}) -> {out_png}")
                else:
                    counts["other"] += 1
                    print(f"  [{idx}/{len(json_files)}] OTHER {jf.name} (JSON only, skipped render)")
            except Exception as exc:
                counts["failed"] += 1
                print(f"  [{idx}/{len(json_files)}] FAIL {jf.name}: {exc}")
    else:
        if not args.target:
            parser.print_usage()
            sys.exit(1)

        src_path = Path(args.target).expanduser().resolve()
        if not src_path.exists():
            print(f"Error: Path not found: {src_path}")
            sys.exit(1)

        img_files = collect_image_targets(src_path)
        if not img_files:
            print(f"No supported image files (.png/.jpg/.jpeg/.webp) found at: {src_path}")
            sys.exit(1)

        env = load_env()
        api_key = env.get("GEMINI_API_KEY") or env.get("GOOGLE_API_KEY") or ""
        if not api_key:
            print("Error: GEMINI_API_KEY not found in .env.local or environment.")
            sys.exit(1)

        print(f"[Extract+Render] Processing {len(img_files)} image(s) | brand=\"{brand_name}\"")
        for idx, img_path in enumerate(img_files, start=1):
            counts["total"] += 1
            stem = img_path.stem
            out_json = out_dir / f"{stem}.json"
            out_png = out_dir / f"{stem}_clean.png"

            if args.skip_existing and out_png.exists():
                counts["skipped"] += 1
                print(f"  [{idx}/{len(img_files)}] SKIP {img_path.name} (already exists)")
                continue

            try:
                data, used_model = extract_chart_json(img_path, api_key)
                out_json.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
                chart_type = str(data.get("chart_type") or "").strip().lower()
                if chart_type in RENDERABLE_TYPES or len(_get_valid_subcharts(data)) >= 2:
                    render_clean_chart(data, out_png, brand_name=brand_name)
                    counts["rendered"] += 1
                    print(f"  [{idx}/{len(img_files)}] OK   {img_path.name} ({used_model}, {chart_type}) -> {out_png}")
                else:
                    counts["other"] += 1
                    print(f"  [{idx}/{len(img_files)}] OTHER {img_path.name} ({used_model}) -> saved JSON only: {out_json}")
            except Exception as exc:
                counts["failed"] += 1
                print(f"  [{idx}/{len(img_files)}] FAIL {img_path.name}: {exc}")

    print(
        "\nSummary: "
        f"total={counts['total']} | rendered={counts['rendered']} | "
        f"other(json-only)={counts['other']} | skipped={counts['skipped']} | failed={counts['failed']}"
    )


if __name__ == "__main__":
    main()
