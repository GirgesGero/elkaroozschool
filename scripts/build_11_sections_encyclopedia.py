#!/usr/bin/env python3
"""
Compile the 11-section Bible Encyclopedia (.docx corpus) into a static gzipped
HTML dataset matching frontend/src/lib/bible/browser-encyclopedia.ts (v2.0.0).

Zero external dependencies (Python 3.13 stdlib only).
Streams gzipped chunks directly to disk (compresslevel=6) and uses compact
array('I') posting lists to keep both disk and memory overhead small.

Usage:
  python scripts/build_11_sections_encyclopedia.py \
      --source "E:\\drive progect\\مصدرالموسوعة\\الموسوعة_11_أقسام" \
      --out "frontend/public/storage/bible-dataset/v2"
"""

from __future__ import annotations

import argparse
import array
import collections
import concurrent.futures
import csv
import datetime
import gzip
import hashlib
import html
import json
import os
import re
import shutil
import sys
import time
import xml.etree.ElementTree as ET
import zipfile
import zlib
from pathlib import Path
from typing import Any

# XML namespaces commonly emitted in WordprocessingML (.docx)
NS_W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main"
NS_V = "urn:schemas-microsoft-com:vml"
NS_REL = "http://schemas.openxmlformats.org/package/2006/relationships"

W_TAG = f"{{{NS_W}}}"
R_TAG = f"{{{NS_R}}}"
A_TAG = f"{{{NS_A}}}"
V_TAG = f"{{{NS_V}}}"

DATASET_VERSION = "v2.0.0"
DATASET_URL_VERSION = "v2"
SCHEMA_VERSION = "2.0.0"
SHARD_COUNT = 64
CHUNK_SIZE = 100
MIN_FREE_BYTES = 500 * 1024 * 1024  # 500 MB safety floor
MAX_TOTAL_BYTES = 300 * 1024 * 1024  # 300 MB soft ceiling per plan

# Arabic normalization mirroring frontend/src/lib/bible/browser-encyclopedia.ts
RE_HARAKAT = re.compile(r"[\u064B-\u065F\u0670]")
RE_ALEF = re.compile(r"[\u0622\u0623\u0625\u0671]")
RE_TOKEN = re.compile(r"[a-zA-Z0-9\u0600-\u06FF]+")
RE_TAGS = re.compile(r"<[^>]+>")
RE_WS = re.compile(r"\s+")
RE_LEADING_NUM = re.compile(r"^\d+(?:-\d+)?\s+")
RE_PURE_CHAPTER = re.compile(r"^(\d+)(?:-(\d+))?$")
RE_VERSE_START = re.compile(r"(?:(?<=^)|(?<=[\s.،؛:!؟»\"'\)]))(\d{1,3})\s*(?=[^\d\s])")

ALLOWED_MEDIA_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp", ".tif", ".tiff"}

# 11 authoritative top-level categories matching the 11 source folders
CATEGORIES: list[dict[str, Any]] = [
    {"id": 1, "code": "scripture", "title": "النص الكتابي", "subtitle": "الكتاب المقدس بالتشكيل وبحث فاندايك وسميث وعلم الكتاب المقدس", "icon": "📖", "display_order": 1},
    {"id": 2, "code": "commentaries", "title": "التفاسير الآبائية", "subtitle": "تفاسير الآباء والشروحات الكتابية وكتابات الآباء الأولين", "icon": "✝️", "display_order": 2},
    {"id": 3, "code": "translations", "title": "الترجمات", "subtitle": "اليسوعية والأخبار السارة وكتاب الحياة والشريف والبولسية وKing James", "icon": "🌍", "display_order": 3},
    {"id": 4, "code": "manuscripts", "title": "المخطوطات", "subtitle": "مخطوطات قمران والبرديات القديمة وأصالة النص الكتابي", "icon": "📜", "display_order": 4},
    {"id": 5, "code": "theology-apologetics", "title": "اللاهوت والدفاعيات", "subtitle": "علوم اللاهوت والدفاعيات والشبهات والردود والأبوكريفا والهرطقات", "icon": "🛡️", "display_order": 5},
    {"id": 6, "code": "atlas", "title": "أطلس الكتاب المقدس", "subtitle": "خرائط العهدين القديم والجديد والرحلات الرسولية", "icon": "🗺️", "display_order": 6},
    {"id": 7, "code": "characters", "title": "الشخصيات", "subtitle": "شخصيات الكتاب المقدس وسير القديسين والسيدة العذراء مريم", "icon": "👥", "display_order": 7},
    {"id": 8, "code": "places-history", "title": "الأماكن والتاريخ والشعوب", "subtitle": "تاريخ الكتاب المقدس والكنيسة القبطية والمجامع والأماكن المقدسة", "icon": "🏺", "display_order": 8},
    {"id": 9, "code": "competitions-curricula", "title": "المسابقات والمناهج والأسئلة", "subtitle": "مسابقات الكتاب المقدس والأسئلة المسيحية ومناهج التربية الكنسية", "icon": "🏆", "display_order": 9},
    {"id": 10, "code": "dictionaries", "title": "قواميس الكتاب المقدس", "subtitle": "معجم الكتاب المقدس الشامل والمصطلحات الكنسية واللغة القبطية", "icon": "📚", "display_order": 10},
    {"id": 11, "code": "liturgy", "title": "الليتورجيا والطقوس", "subtitle": "الأجبية والخولاجي والإبصلمودية والسنكسار والدفنار والقطمارس", "icon": "🙏", "display_order": 11},
]

# Explicit 20 sub-sections for category 05 (اللاهوت والدفاعيات)
CAT05_SECTIONS: list[tuple[str, str, str, str]] = [
    ("05 شبهات الكتاب المقدس", "sec-05-01", "شبهات الكتاب المقدس والرد عليها", "❔"),
    ("11 بدع وهرطقات", "sec-05-02", "البدع والهرطقات القديمة والحديثة", "⚖️"),
    ("12 كتب أبوكريفا", "sec-05-03", "كتب الأبوكريفا", "📕"),
    ("المسيحية والإسلام", "sec-05-04", "المسيحية والإسلام — حوارات ومقارنات", "💬"),
    ("علم الأخرويات", "sec-05-05", "علم الأخرويات (الإسخاتولوجيا)", "⏳"),
    ("علم الإنسان", "sec-05-06", "علم الإنسان المسيحي (الأنثروبولوجيا)", "🧠"),
    ("علم الخلاص", "sec-05-07", "علم الخلاص (السوتيريولوجيا)", "🕊️"),
    ("علم الكنيسة", "sec-05-08", "علم الكنيسة (الإكليزيولوجيا)", "⛪"),
    ("علم الله", "sec-05-09", "علم الله والثالوث القدوس", "☀️"),
    ("علم المسيح", "sec-05-10", "علم المسيح (الكرستولوجيا)", "✝️"),
    ("علم الملائكة", "sec-05-11", "علم الملائكة والسمائيين", "✨"),
    ("لاهوت أدبى", "sec-05-12", "اللاهوت الأدبي والأخلاقي", "💎"),
    ("لاهوت دستورى", "sec-05-13", "اللاهوت الدستوري والقوانين الكنسية", "📜"),
    ("لاهوت دفاعى", "sec-05-14", "اللاهوت الدفاعي (الأبولوجيتكس)", "🛡️"),
    ("لاهوت رعوى", "sec-05-15", "اللاهوت الرعوي والخدمة", "🤝"),
    ("لاهوت روحى", "sec-05-16", "اللاهوت الروحي والتأملات", "🕯️"),
    ("لاهوت طقسى", "sec-05-17", "اللاهوت الطقسي", "🏛️"),
    ("لاهوت عقيدى", "sec-05-18", "اللاهوت العقيدي الأرثوذكسي", "📖"),
    ("لاهوت مقارن", "sec-05-19", "اللاهوت المقارن وتبسيط الإيمان", "🔍"),
    ("لاهوت نظرى", "sec-05-20", "اللاهوت النظري والفلسفي", "💡"),
]
CAT05_MAP = {src_name: (code, title, icon) for src_name, code, title, icon in CAT05_SECTIONS}

SECTION_DEFS: dict[str, dict[str, Any]] = {}


def _reg_sec(sec_id: int, cat_id: int, code: str, title: str, icon: str, description: str, order: int) -> None:
    SECTION_DEFS[code] = {
        "id": sec_id,
        "category_id": cat_id,
        "code": code,
        "title": title,
        "icon": icon,
        "description": description,
        "display_order": order,
        "doc_count": 0,
    }


def init_sections() -> None:
    SECTION_DEFS.clear()
    rows = [
        # 01 النص الكتابي
        (1, "sec-01-tashkeel", "الكتاب المقدس بالتشكيل (فاندايك وسميث)", "📖", "النص الكتابي الكامل لأسفار العهدين القديم والجديد والأسفار القانونية الثانية بالتشكيل."),
        (1, "sec-01-search", "الكتاب المقدس — نص بحثي (فاندايك وسميث)", "🔎", "نص فاندايك وسميث المهيأ للبحث السريع والمقارنة بين الإصحاحات."),
        (1, "sec-01-studies", "علم الكتاب المقدس والوحي الإلهي", "📘", "مقدمات الكتاب المقدس والوحي الإلهي والعلم والدين."),
        # 02 التفاسير الآبائية
        (2, "sec-02-fikry", "تفسير القس أنطونيوس فكري", "✝️", "الشرح والتفسير الكامل لأسفار العهدين القديم والجديد للقمص أنطونيوس فكري."),
        (2, "sec-02-malaty", "تفسير القمص تادرس يعقوب ملطي", "🕊️", "سلسلة تفاسير الكتاب المقدس الآبائية للقمص تادرس يعقوب ملطي."),
        (2, "sec-02-coptic", "تفاسير الكنيسة القبطية", "⛪", "تفاسير وشروحات كتابية من التراث القبطي الأرثوذكسي."),
        (2, "sec-02-other", "تفاسير وشروحات كتابية متنوعة", "📑", "مجموعات تفاسير وشروحات وتأملات كتابية متعددة."),
        (2, "sec-02-patristics", "علم الآباء وكتابات الآباء الأولين", "🏛️", "كتب ومقالات وأقوال آباء الكنيسة الأولى (الباترولوجي)."),
        # 03 الترجمات
        (3, "sec-03-jesuit", "الترجمة اليسوعية الكاثوليكية", "🌍", "أسفار الكتاب المقدس كاملة وفق الترجمة اليسوعية."),
        (3, "sec-03-gna", "ترجمة الأخبار السارة (العربية المشتركة)", "🌐", "ترجمة الأخبار السارة العربية المشتركة للكتاب المقدس."),
        (3, "sec-03-nav", "ترجمة كتاب الحياة", "📗", "الترجمة التفسيرية العربية (كتاب الحياة)."),
        (3, "sec-03-sharif", "ترجمة الكتاب الشريف", "📙", "نص ترجمة الكتاب الشريف لأسفار الكتاب المقدس."),
        (3, "sec-03-pauline", "الترجمة البولسية", "📕", "أسفار العهد الجديد وبعض النصوص وفق الترجمة البولسية."),
        (3, "sec-03-kjv", "الترجمة الإنجليزية King James (KJV)", "🇬🇧", "النص الإنجليزي الكلاسيكي للكتاب المقدس (King James Version)."),
        (3, "sec-03-studies", "دراسات في ترجمات الكتاب المقدس", "📝", "مقالات ودراسات مقارنة حول ترجمات الكتاب المقدس."),
        # 04 المخطوطات
        (4, "sec-04-biblical", "مخطوطات الكتاب المقدس وقمران", "📜", "أقدم مخطوطات العهد القديم والجديد واكتشافات قمران."),
        (4, "sec-04-apologetic", "دراسات المخطوطات والبرديات الدفاعية", "🔬", "تحليل البرديات والمخطوطات اليونانية والسريانية والسينائية."),
    ]
    for _src, code, title, icon in CAT05_SECTIONS:
        rows.append((5, code, title, icon, f"دراسات ومقالات في {title}."))
    rows.extend([
        # 06 أطلس الكتاب المقدس
        (6, "sec-06-index", "فهرس أطلس الكتاب المقدس", "🧭", "الفهرس العام لخرائط أطلس الكتاب المقدس."),
        (6, "sec-06-ot", "خرائط العهد القديم", "🗺️", "خرائط رحلات الآباء والخروج وممالك العهد القديم."),
        (6, "sec-06-nt", "خرائط العهد الجديد والرحلات الرسولية", "📍", "خرائط فلسطين والهيكل ورحلات بولس الرسول والآثار الكتابية."),
        # 07 الشخصيات
        (7, "sec-07-biblical", "شخصيات الكتاب المقدس", "👥", "تراجم وسير شخصيات العهدين القديم والجديد."),
        (7, "sec-07-church", "شخصيات الكنيسة وسير القديسين", "✨", "سير القديسين والشهداء والآباء عبر تاريخ الكنيسة."),
        (7, "sec-07-virgin-mary", "السيدة العذراء مريم", "👑", "دراسات وألقاب وأقوال الآباء وصلوات وأعياد السيدة العذراء مريم."),
        (7, "sec-07-dict", "معجم الشخصيات الكتابية", "📇", "مداخل معجمية مرتبة أبجدياً لشخصيات الكتاب المقدس."),
        # 08 الأماكن والتاريخ والشعوب
        (8, "sec-08-places", "معجم أماكن وبلدان الكتاب المقدس", "🏜️", "موسوعة الأماكن والمدن والبلدان المذكورة في الكتاب المقدس."),
        (8, "sec-08-biblical-history", "تاريخ الكتاب المقدس وشعوبه", "🏺", "الأحداث والملوك والحكام والشعوب في عصور الكتاب المقدس."),
        (8, "sec-08-coptic-church", "تاريخ الكنيسة القبطية الأرثوذكسية وبطاركتها", "⛪", "تاريخ الكرازة المرقسية وسير باباوات وبطاركة الإسكندرية."),
        (8, "sec-08-councils-churches", "تاريخ المجامع المسكونية والكنائس الرسولية", "🏛️", "المجامع المسكونية والإقليمية وتاريخ الكنائس الرسولية وانشقاق الكنائس."),
        # 09 المسابقات والمناهج والأسئلة
        (9, "sec-09-competitions", "مسابقات الكتاب المقدس", "🏆", "مسابقات وأسئلة كتابية مصنفة للخدمة والدراسة."),
        (9, "sec-09-questions", "أسئلة مسيحية وإجاباتها", "❓", "مئات الأسئلة العقيدية والكتابية والطقسية وإجاباتها."),
        (9, "sec-09-curricula", "مناهج التربية الكنسية", "🎓", "مناهج ودروس التربية الكنسية لمراحل الحضانة والابتدائي والإعدادي والثانوي."),
        # 10 قواميس الكتاب المقدس
        (10, "sec-10-lexicon", "معجم الكتاب المقدس الشامل", "📚", "أكبر معجم كتابي عربي مرتب أبجدياً لكل مصطلحات وأسماء الكتاب المقدس."),
        (10, "sec-10-ecclesiastical", "قاموس المصطلحات الكنسية", "⛪", "مصطلحات وتعريفات لاهوتية وطقسية وكنسية."),
        (10, "sec-10-concise", "القاموس الكتابي الموجز والتقويم", "📓", "القاموس الموجز والتقويم ووحدات القياس والأمثال والنباتات والحيوانات."),
        (10, "sec-10-coptic", "قواميس وقواعد اللغة القبطية", "𓀀", "تعليم وقواعد ومفردات وقواميس اللغة القبطية المصرية."),
        # 11 الليتورجيا والطقوس
        (11, "sec-11-agpeya", "الأجبية المقدسة — صلوات السواعي", "🙏", "صلوات السواعي السبع وصلاة نصف الليل والستار."),
        (11, "sec-11-euchologion", "الخولاجي المقدس والقداسات الإلهية", "🍞", "رفع بخور عشية وباكر والقداسات الباسيلي والغريغوري والكيرلسي."),
        (11, "sec-11-psalmody", "الإبصلمودية السنوية والكيهكية والمدائح", "🎵", "الإبصلمودية السنوية والكيهكية ودليل شهر كيهك والإبصاليات والمدائح."),
        (11, "sec-11-synaxarium", "السنكسار والدفنار والقطمارس", "📅", "السنكسار والدفنار والقطمارس السنوي وقطمارسات الأصوام وأسبوع الآلام."),
        (11, "sec-11-rites", "الطقوس والصلوات والخدمات الكنسية", "🕯️", "خدمة الشماس والطروحات وتمجيد القديسين والصلوات والخدمات الطقسية."),
    ])
    for idx, (cat_id, code, title, icon, desc) in enumerate(rows, start=1):
        _reg_sec(idx, cat_id, code, title, icon, desc, idx)


def classify_row(cat_id_str: str, sec_name: str, trail: str) -> str:
    cid = int(cat_id_str)
    parts = [p.strip() for p in trail.split("›")]
    t1 = parts[1] if len(parts) >= 2 else ""

    if cid == 1:
        if sec_name == "01 الكتاب المقدس":
            if t1.startswith("1 "):
                return "sec-01-tashkeel"
            return "sec-01-search"
        return "sec-01-studies"

    if cid == 2:
        if sec_name == "علم الأباء":
            return "sec-02-patristics"
        if "أنطونيوس فكرى" in t1 or "أنطونيوس فكري" in t1:
            return "sec-02-fikry"
        if "تادرس يعقوب" in t1:
            return "sec-02-malaty"
        if "الكنيسة القبطية" in t1:
            return "sec-02-coptic"
        return "sec-02-other"

    if cid == 3:
        if sec_name != "01 الكتاب المقدس":
            return "sec-03-studies"
        if t1.startswith("3 "):
            return "sec-03-jesuit"
        if t1.startswith("4 "):
            return "sec-03-gna"
        if t1.startswith("5 "):
            return "sec-03-nav"
        if t1.startswith("6 "):
            return "sec-03-sharif"
        if t1.startswith("7 "):
            return "sec-03-pauline"
        if t1.startswith("8 "):
            return "sec-03-kjv"
        return "sec-03-studies"

    if cid == 4:
        return "sec-04-biblical" if sec_name == "علم الكتاب المقدس" else "sec-04-apologetic"

    if cid == 5:
        hit = CAT05_MAP.get(sec_name)
        if hit:
            return hit[0]
        return "sec-05-14"

    if cid == 6:
        if "0 فهرس" in t1:
            return "sec-06-index"
        if "1 عهد قديم" in t1:
            return "sec-06-ot"
        return "sec-06-nt"

    if cid == 7:
        if sec_name == "07 شخصيات الكتاب المقدس":
            return "sec-07-biblical"
        if sec_name == "08 شخصيات الكنيسة":
            return "sec-07-church"
        if sec_name == "09 مريم العذراء":
            return "sec-07-virgin-mary"
        return "sec-07-dict"

    if cid == 8:
        if sec_name == "03 قاموس الكتاب المقدس":
            return "sec-08-places"
        if t1.startswith("1 "):
            return "sec-08-biblical-history"
        if t1.startswith("2 "):
            return "sec-08-coptic-church"
        return "sec-08-councils-churches"

    if cid == 9:
        if sec_name == "06 مسابقات الكتاب المقدس":
            return "sec-09-competitions"
        if sec_name == "أسئلة مسيحية":
            return "sec-09-questions"
        return "sec-09-curricula"

    if cid == 10:
        if sec_name == "لغة قبطية":
            return "sec-10-coptic"
        if t1.startswith("1 "):
            return "sec-10-lexicon"
        if t1.startswith("3 "):
            return "sec-10-ecclesiastical"
        return "sec-10-concise"

    if cid == 11:
        if t1.startswith("01 "):
            return "sec-11-agpeya"
        if t1.startswith("02 ") or "مجمع القداس" in t1:
            return "sec-11-euchologion"
        if any(k in t1 for k in ("04 ", "05 ", "06 ", "14 ", "مدائح الأعياد")):
            return "sec-11-psalmody"
        if any(k in t1 for k in ("07 ", "08 ", "09 ", "10 ", "11 ", "12 ", "13 ", "15 ")):
            return "sec-11-synaxarium"
        return "sec-11-rites"

    raise ValueError(f"Unexpected category_id={cat_id_str}")


def normalize_arabic(text: str) -> str:
    if not text:
        return ""
    text = RE_HARAKAT.sub("", text)
    text = RE_ALEF.sub("\u0627", text)
    text = text.replace("\u0629", "\u0647").replace("\u0649", "\u064A")
    return text.lower().strip()


def tokenize(text: str) -> list[str]:
    norm = normalize_arabic(text)
    seen: set[str] = set()
    out: list[str] = []
    for tok in RE_TOKEN.findall(norm):
        if len(tok) >= 2 and tok not in seen:
            seen.add(tok)
            out.append(tok)
    return out


def crc32_shard(token: str) -> int:
    return (zlib.crc32(token.encode("utf-8")) & 0xFFFFFFFF) % SHARD_COUNT


def clean_book_name(raw_book: str) -> str:
    s = RE_LEADING_NUM.sub("", raw_book.strip())
    # Normalize trailing alef maqsura in common Arabic nisba words
    s = s.replace("الثانى", "الثاني").replace("اللاهوتى", "اللاهوتي").replace("العبرانى", "العبراني")
    return s.strip()


def derive_metadata(sec_code: str, raw_title: str, trail: str, file_rel: str) -> tuple[str, str, str | None, int, int]:
    parts = [p.strip() for p in trail.split("›") if p.strip()]
    subtitle = " › ".join(parts)
    book_name: str | None = None
    chapter_num = 0
    total_chapters = 0

    raw_t = (raw_title or "").strip()
    is_scripture = sec_code in {
        "sec-01-tashkeel", "sec-01-search",
        "sec-03-jesuit", "sec-03-gna", "sec-03-nav", "sec-03-sharif", "sec-03-pauline", "sec-03-kjv",
    }
    is_commentary = sec_code in {"sec-02-fikry", "sec-02-malaty", "sec-02-coptic", "sec-02-other"}

    ch_match = RE_PURE_CHAPTER.match(raw_t)
    if is_scripture and len(parts) >= 4:
        book_raw = parts[-2]
        book_name = clean_book_name(book_raw)
        if ch_match:
            chapter_num = int(ch_match.group(1))
            ch_label = f"{int(ch_match.group(1))}-{int(ch_match.group(2))}" if ch_match.group(2) else str(int(ch_match.group(1)))
            if sec_code == "sec-03-kjv":
                title = f"{book_name} — Chapter {ch_label}"
            else:
                title = f"{book_name} — الإصحاح {ch_label}"
        else:
            title = f"{book_name} — {raw_t}"
    elif is_commentary and ch_match and len(parts) >= 3:
        book_raw = parts[-2]
        parent_author = parts[1] if len(parts) >= 2 else ""
        book_name = clean_book_name(book_raw)
        if ch_match.group(1) == "00" or raw_t == "00":
            title = f"مقدمة {book_name}" + (f" — {parent_author}" if parent_author else "")
        else:
            chapter_num = int(ch_match.group(1))
            ch_label = f"{int(ch_match.group(1))}-{int(ch_match.group(2))}" if ch_match.group(2) else str(int(ch_match.group(1)))
            title = f"تفسير {book_name} — إصحاح {ch_label}" + (f" ({parent_author})" if parent_author else "")
    elif ch_match and len(parts) >= 2:
        parent = RE_LEADING_NUM.sub("", parts[-2]).strip()
        if raw_t == "00":
            title = f"{parent} — مقدمة"
        else:
            title = f"{parent} — الجزء {raw_t}"
    else:
        stripped = RE_LEADING_NUM.sub("", raw_t).strip()
        if stripped and stripped.isdigit() and len(parts) >= 2:
            parent = RE_LEADING_NUM.sub("", parts[-2]).strip() or parts[-2].strip()
            title = f"{parent} — {raw_t}"
        else:
            title = stripped or raw_t

    return title, subtitle, book_name, chapter_num, total_chapters


def map_color_class(hex_val: str | None) -> str | None:
    if not hex_val:
        return None
    h = hex_val.strip().upper().lstrip("#")
    if len(h) != 6 or h in ("AUTO", "000000"):
        return None
    try:
        r = int(h[0:2], 16)
        g = int(h[2:4], 16)
        b = int(h[4:6], 16)
    except ValueError:
        return None
    # Ignore near-black or near-white so text adapts cleanly across light/dark themes
    if (r < 55 and g < 55 and b < 55) or (r > 235 and g > 235 and b > 235):
        return None
    # Gray / muted
    if max(r, g, b) - min(r, g, b) < 28:
        return "doc-color-muted"
    # Purple
    if r > 80 and b > 90 and g < min(r, b) - 25:
        return "doc-color-purple"
    # Red / crimson
    if r >= 120 and r > g + 55 and r > b + 55:
        return "doc-color-red"
    # Blue / navy
    if b >= 90 and b > r + 40 and b >= g:
        return "doc-color-blue"
    # Green / teal
    if g >= 90 and g > r + 30 and g >= b - 10:
        return "doc-color-green"
    # Gold / amber / orange / brown
    if r >= 115 and g >= 65 and b < 95:
        return "doc-color-gold"
    return None


def _is_w_flag_on(rpr: ET.Element | None, tag: str) -> bool:
    if rpr is None:
        return False
    el = rpr.find(f"{W_TAG}{tag}")
    if el is None:
        return False
    val = el.get(f"{W_TAG}val")
    if val is None:
        return True
    return val.lower() not in ("0", "false", "none", "off")


def _extract_rels(zf: zipfile.ZipFile) -> dict[str, tuple[str, str]]:
    rels: dict[str, tuple[str, str]] = {}
    rels_path = "word/_rels/document.xml.rels"
    if rels_path not in zf.namelist():
        return rels
    try:
        root = ET.fromstring(zf.read(rels_path))
        for rel in root:
            rid = rel.get("Id")
            target = rel.get("Target", "")
            mode = rel.get("TargetMode", "")
            if rid and target:
                rels[rid] = (target, mode)
    except ET.ParseError:
        pass
    return rels


def _extract_numbering_types(zf: zipfile.ZipFile) -> dict[str, bool]:
    """Map numId -> is_ordered (True for decimal/roman/alpha lists)."""
    num_types: dict[str, bool] = {}
    if "word/numbering.xml" not in zf.namelist():
        return num_types
    try:
        root = ET.fromstring(zf.read("word/numbering.xml"))
        abs_ordered: dict[str, bool] = {}
        for an in root.findall(f"{W_TAG}abstractNum"):
            aid = an.get(f"{W_TAG}abstractNumId")
            lvl = an.find(f"{W_TAG}lvl")
            if aid and lvl is not None:
                nf = lvl.find(f"{W_TAG}numFmt")
                val = (nf.get(f"{W_TAG}val") if nf is not None else "bullet") or "bullet"
                abs_ordered[aid] = val not in ("bullet", "none")
        for num in root.findall(f"{W_TAG}num"):
            nid = num.get(f"{W_TAG}numId")
            aref = num.find(f"{W_TAG}abstractNumId")
            if nid and aref is not None:
                aid = aref.get(f"{W_TAG}val", "")
                num_types[nid] = abs_ordered.get(aid, False)
    except ET.ParseError:
        pass
    return num_types


def _safe_http_url(url: str) -> str | None:
    u = url.strip()
    if u.startswith(("https://", "http://")):
        return html.escape(u, quote=True)
    return None


def _resolve_media_member(target: str, namelist_set: set[str]) -> str | None:
    t = target.replace("\\", "/").lstrip("/")
    if t.startswith("word/"):
        cand = t
    else:
        cand = f"word/{t}"
    if cand in namelist_set:
        return cand
    norm = os.path.normpath(cand).replace("\\", "/")
    if norm in namelist_set:
        return norm
    return None


def _run_to_html(r_el: ET.Element, zf: zipfile.ZipFile, namelist_set: set[str], rels: dict[str, tuple[str, str]], doc_title: str, extracted_media: list[tuple[str, bytes]]) -> tuple[str, str, bool, int, str | None]:
    """Return (html_str, plain_text, is_bold, font_sz_half_pt, color_hex)."""
    rpr = r_el.find(f"{W_TAG}rPr")
    is_bold = _is_w_flag_on(rpr, "b") or _is_w_flag_on(rpr, "bCs")
    is_italic = _is_w_flag_on(rpr, "i") or _is_w_flag_on(rpr, "iCs")
    is_strike = _is_w_flag_on(rpr, "strike")
    is_underline = False
    font_sz = 0
    color_hex: str | None = None
    vert_align: str | None = None
    has_highlight = False

    if rpr is not None:
        u_el = rpr.find(f"{W_TAG}u")
        if u_el is not None and (u_el.get(f"{W_TAG}val") or "single").lower() != "none":
            is_underline = True
        sz_el = rpr.find(f"{W_TAG}sz")
        if sz_el is None:
            sz_el = rpr.find(f"{W_TAG}szCs")
        if sz_el is not None:
            try:
                font_sz = int(sz_el.get(f"{W_TAG}val") or "0")
            except ValueError:
                font_sz = 0
        col_el = rpr.find(f"{W_TAG}color")
        if col_el is not None:
            color_hex = col_el.get(f"{W_TAG}val")
        va_el = rpr.find(f"{W_TAG}vertAlign")
        if va_el is not None:
            vert_align = va_el.get(f"{W_TAG}val")
        hl_el = rpr.find(f"{W_TAG}highlight")
        if hl_el is not None and (hl_el.get(f"{W_TAG}val") or "none").lower() != "none":
            has_highlight = True

    parts_html: list[str] = []
    parts_plain: list[str] = []

    for child in r_el:
        tag = child.tag
        if tag == f"{W_TAG}t":
            txt = child.text or ""
            if txt:
                parts_plain.append(txt)
                parts_html.append(html.escape(txt, quote=False))
        elif tag == f"{W_TAG}tab":
            parts_plain.append(" ")
            parts_html.append("&emsp;")
        elif tag == f"{W_TAG}br":
            parts_plain.append("\n")
            parts_html.append("<br />")
        elif tag == f"{W_TAG}drawing" or tag == f"{W_TAG}pict":
            for node in child.iter():
                rid = None
                if node.tag == f"{A_TAG}blip":
                    rid = node.get(f"{R_TAG}embed")
                    if not rid:
                        rid = node.get(f"{R_TAG}link")
                elif node.tag == f"{V_TAG}imagedata":
                    rid = node.get(f"{R_TAG}id")
                if not rid or rid not in rels:
                    continue
                target, mode = rels[rid]
                if mode.lower() == "external":
                    continue
                member = _resolve_media_member(target, namelist_set)
                if not member:
                    continue
                ext = os.path.splitext(member)[1].lower()
                if ext not in ALLOWED_MEDIA_EXTS:
                    continue
                data = zf.read(member)
                if not data:
                    continue
                digest = hashlib.sha256(data).hexdigest()[:12]
                fname = f"img-{digest}{ext}"
                extracted_media.append((fname, data))
                alt = html.escape(doc_title or "صورة توضيحية", quote=True)
                parts_html.append(
                    f'<figure class="doc-figure"><img src="/storage/bible-dataset/{DATASET_URL_VERSION}/images/{fname}" alt="{alt}" loading="lazy" class="doc-image" /></figure>'
                )

    out_h = "".join(parts_html)
    out_p = "".join(parts_plain)
    if not out_h:
        return "", out_p, is_bold, font_sz, color_hex

    # Only wrap text runs in inline formatting (avoid wrapping standalone figures)
    if out_p:
        color_cls = map_color_class(color_hex)
        if color_cls:
            out_h = f'<span class="{color_cls}">{out_h}</span>'
        if has_highlight:
            out_h = f'<mark class="doc-highlight">{out_h}</mark>'
        if vert_align == "superscript":
            out_h = f"<sup>{out_h}</sup>"
        elif vert_align == "subscript":
            out_h = f"<sub>{out_h}</sub>"
        if is_underline:
            out_h = f"<u>{out_h}</u>"
        if is_strike:
            out_h = f"<s>{out_h}</s>"
        if is_italic:
            out_h = f"<em>{out_h}</em>"
        if is_bold:
            out_h = f"<strong>{out_h}</strong>"

    return out_h, out_p, is_bold, font_sz, color_hex


def _paragraph_inner(p_el: ET.Element, zf: zipfile.ZipFile, namelist_set: set[str], rels: dict[str, tuple[str, str]], doc_title: str, extracted_media: list[tuple[str, bytes]]) -> dict[str, Any]:
    ppr = p_el.find(f"{W_TAG}pPr")
    pstyle = ""
    jc = ""
    num_id: str | None = None
    if ppr is not None:
        ps_el = ppr.find(f"{W_TAG}pStyle")
        if ps_el is not None:
            pstyle = (ps_el.get(f"{W_TAG}val") or "").strip()
        jc_el = ppr.find(f"{W_TAG}jc")
        if jc_el is not None:
            jc = (jc_el.get(f"{W_TAG}val") or "").strip().lower()
        np_el = ppr.find(f"{W_TAG}numPr")
        if np_el is not None:
            ni_el = np_el.find(f"{W_TAG}numId")
            if ni_el is not None:
                val = ni_el.get(f"{W_TAG}val")
                if val and val != "0":
                    num_id = val

    html_parts: list[str] = []
    plain_parts: list[str] = []
    all_bold = True
    has_text_run = False
    max_sz = 0
    colors: set[str] = set()
    has_figure = False

    for child in p_el:
        if child.tag == f"{W_TAG}r":
            rh, rp, rb, rsz, rcol = _run_to_html(child, zf, namelist_set, rels, doc_title, extracted_media)
            if rh:
                html_parts.append(rh)
                if "<figure" in rh:
                    has_figure = True
            if rp.strip():
                has_text_run = True
                if not rb:
                    all_bold = False
                if rsz > max_sz:
                    max_sz = rsz
                if rcol:
                    colors.add(rcol.upper())
            plain_parts.append(rp)
        elif child.tag == f"{W_TAG}hyperlink":
            rid = child.get(f"{R_TAG}id")
            inner_h: list[str] = []
            inner_p: list[str] = []
            for rr in child.findall(f"{W_TAG}r"):
                rh, rp, rb, rsz, rcol = _run_to_html(rr, zf, namelist_set, rels, doc_title, extracted_media)
                if rh:
                    inner_h.append(rh)
                if rp.strip():
                    has_text_run = True
                    if not rb:
                        all_bold = False
                    if rsz > max_sz:
                        max_sz = rsz
                inner_p.append(rp)
            link_html = "".join(inner_h)
            plain_parts.append("".join(inner_p))
            if rid and rid in rels:
                target, _mode = rels[rid]
                safe_url = _safe_http_url(target)
                if safe_url and link_html:
                    html_parts.append(f'<a href="{safe_url}" target="_blank" rel="noopener noreferrer">{link_html}</a>')
                    continue
            if link_html:
                html_parts.append(link_html)

    return {
        "html": "".join(html_parts).strip(),
        "plain": "".join(plain_parts).strip(),
        "pstyle": pstyle,
        "jc": jc,
        "num_id": num_id,
        "all_bold": has_text_run and all_bold,
        "max_sz": max_sz,
        "colors": colors,
        "has_figure": has_figure,
    }


def _split_scripture_verses(plain_text: str, last_verse: int, is_ltr: bool) -> tuple[list[tuple[int, str]], int]:
    """
    Split a packed scripture paragraph into monotonic verse entries.
    Only splits when verse number advances monotonically (1..last_verse+3)
    so numbers in prose (e.g. '120 سنة') never break a verse.
    """
    text = plain_text.strip()
    if not text:
        return [], last_verse

    matches = list(RE_VERSE_START.finditer(text))
    if not matches:
        return [], last_verse

    splits: list[tuple[int, int, int]] = []  # (start_idx, end_idx, vnum)
    expected = last_verse
    for m in matches:
        vnum = int(m.group(1))
        if expected == 0:
            if vnum == 1 and m.start() <= 6:
                splits.append((m.start(), m.end(), vnum))
                expected = vnum
        else:
            if expected < vnum <= expected + 3:
                splits.append((m.start(), m.end(), vnum))
                expected = vnum

    if not splits or (len(splits) == 1 and splits[0][0] > 6):
        return [], last_verse

    verses: list[tuple[int, str]] = []
    for i, (s_idx, e_idx, vnum) in enumerate(splits):
        end_pos = splits[i + 1][0] if i + 1 < len(splits) else len(text)
        body = text[e_idx:end_pos].strip()
        if body:
            verses.append((vnum, body))
    return verses, expected


def _table_to_html(tbl_el: ET.Element, zf: zipfile.ZipFile, namelist_set: set[str], rels: dict[str, tuple[str, str]], doc_title: str, extracted_media: list[tuple[str, bytes]]) -> tuple[str, str]:
    rows = tbl_el.findall(f"{W_TAG}tr")
    if not rows:
        return "", ""

    plain_chunks: list[str] = []
    # Pre-scan for vertical merge (rowspan)
    grid_rows: list[list[dict[str, Any]]] = []
    for r_idx, tr in enumerate(rows):
        row_cells: list[dict[str, Any]] = []
        col_cursor = 0
        for tc in tr.findall(f"{W_TAG}tc"):
            tcpr = tc.find(f"{W_TAG}tcPr")
            colspan = 1
            vmerge: str | None = None
            if tcpr is not None:
                gs = tcpr.find(f"{W_TAG}gridSpan")
                if gs is not None:
                    try:
                        colspan = max(1, int(gs.get(f"{W_TAG}val") or "1"))
                    except ValueError:
                        colspan = 1
                vm = tcpr.find(f"{W_TAG}vMerge")
                if vm is not None:
                    vmerge = (vm.get(f"{W_TAG}val") or "continue").lower()

            if vmerge == "continue" and r_idx > 0:
                # Attach rowspan to matching column above
                for up in range(r_idx - 1, -1, -1):
                    found = False
                    for cell in grid_rows[up]:
                        if cell["col"] == col_cursor and cell["vmerge_root"]:
                            cell["rowspan"] += 1
                            found = True
                            break
                    if found:
                        break
                col_cursor += colspan
                continue

            c_html_parts: list[str] = []
            for p in tc.findall(f"{W_TAG}p"):
                pi = _paragraph_inner(p, zf, namelist_set, rels, doc_title, extracted_media)
                if pi["html"]:
                    c_html_parts.append(pi["html"])
                if pi["plain"]:
                    plain_chunks.append(pi["plain"])
            row_cells.append({
                "col": col_cursor,
                "colspan": colspan,
                "rowspan": 1,
                "vmerge_root": vmerge == "restart",
                "html": "<br />".join(c_html_parts),
            })
            col_cursor += colspan
        grid_rows.append(row_cells)

    out_rows: list[str] = []
    for r_idx, r_cells in enumerate(grid_rows):
        tag = "th" if r_idx == 0 and len(grid_rows) > 1 else "td"
        tds: list[str] = []
        for c in r_cells:
            attrs = ""
            if c["colspan"] > 1:
                attrs += f' colspan="{c["colspan"]}"'
            if c["rowspan"] > 1:
                attrs += f' rowspan="{c["rowspan"]}"'
            tds.append(f"<{tag}{attrs}>{c['html']}</{tag}>")
        out_rows.append(f"<tr>{''.join(tds)}</tr>")

    return f'<div class="doc-table-wrap"><table class="doc-table">{"".join(out_rows)}</table></div>', " ".join(plain_chunks)


def convert_docx(docx_path: str, sec_code: str, doc_title: str, raw_title: str) -> tuple[str, str, bool, list[tuple[str, bytes]]]:
    """Parse a .docx file into (content_html, plain_text, has_toc, extracted_media)."""
    extracted_media: list[tuple[str, bytes]] = []
    is_scripture = sec_code in {
        "sec-01-tashkeel", "sec-01-search",
        "sec-03-jesuit", "sec-03-gna", "sec-03-nav", "sec-03-sharif", "sec-03-pauline", "sec-03-kjv",
    }
    is_ltr = sec_code == "sec-03-kjv"

    try:
        with zipfile.ZipFile(docx_path, "r") as zf:
            namelist_set = set(zf.namelist())
            if "word/document.xml" not in namelist_set:
                return "", "", False, []
            doc_xml = zf.read("word/document.xml")
            rels = _extract_rels(zf)
            num_types = _extract_numbering_types(zf)
            root = ET.fromstring(doc_xml)
            body = root.find(f"{W_TAG}body")
            if body is None:
                return "", "", False, []

            blocks_html: list[str] = []
            plain_parts: list[str] = []
            toc_items: list[tuple[str, str]] = []
            heading_idx = 0
            in_list: str | None = None
            skipped_title = False
            skipped_trail = False
            last_verse = 0
            children = list(body)
            top_p_seen = 0

            def close_list() -> None:
                nonlocal in_list
                if in_list:
                    blocks_html.append(f"</{in_list}>")
                    in_list = None

            for el in children:
                if el.tag == f"{W_TAG}tbl":
                    close_list()
                    th, tp = _table_to_html(el, zf, namelist_set, rels, doc_title, extracted_media)
                    if th:
                        blocks_html.append(th)
                    if tp:
                        plain_parts.append(tp)
                    continue

                if el.tag != f"{W_TAG}p":
                    continue

                pi = _paragraph_inner(el, zf, namelist_set, rels, doc_title, extracted_media)
                p_html = pi["html"]
                p_plain = pi["plain"]

                if not p_html and not p_plain:
                    continue

                # Skip the auto-generated top 2 metadata header lines from the source .docx generator
                if top_p_seen < 3 and not pi["has_figure"]:
                    top_p_seen += 1
                    if not skipped_title and pi["jc"] == "center" and pi["max_sz"] >= 34:
                        norm_p = normalize_arabic(p_plain)
                        norm_rt = normalize_arabic(raw_title)
                        if not norm_rt or norm_p == norm_rt or p_plain == raw_title:
                            skipped_title = True
                            continue
                    if not skipped_trail and pi["jc"] == "center" and "›" in p_plain and ("707070" in pi["colors"] or pi["max_sz"] <= 20):
                        skipped_trail = True
                        continue

                if p_plain:
                    plain_parts.append(p_plain)

                # Standalone figure paragraph
                if pi["has_figure"] and not p_plain:
                    close_list()
                    blocks_html.append(p_html)
                    continue

                # Lists
                if pi["num_id"] is not None:
                    list_tag = "ol" if num_types.get(pi["num_id"], False) else "ul"
                    if in_list != list_tag:
                        close_list()
                        blocks_html.append(f'<{list_tag} class="doc-list">')
                        in_list = list_tag
                    blocks_html.append(f"<li>{p_html}</li>")
                    continue

                close_list()

                # Headings
                ps_low = pi["pstyle"].lower()
                is_heading_style = ps_low in ("title", "heading1", "heading2", "heading3", "heading4")
                is_visual_heading = (
                    not is_heading_style
                    and 0 < len(p_plain) <= 110
                    and (
                        (pi["all_bold"] and pi["max_sz"] >= 28)
                        or (pi["jc"] == "center" and pi["all_bold"] and ("FF0000" in pi["colors"] or "C00000" in pi["colors"] or "800000" in pi["colors"] or "002060" in pi["colors"] or "0000FF" in pi["colors"]))
                        or (is_scripture and pi["all_bold"] and ("FF0000" in pi["colors"] or "C00000" in pi["colors"]) and len(p_plain) <= 70)
                    )
                )

                if is_heading_style or is_visual_heading:
                    sec_anchor = f"sec-{heading_idx}"
                    heading_idx += 1
                    is_h2 = ps_low in ("title", "heading1", "heading2") or pi["max_sz"] >= 30 or pi["jc"] == "center"
                    tag = "h2" if is_h2 else "h3"
                    cls = "doc-heading" if is_h2 else "rmw-section-title"
                    dir_attr = ' dir="ltr"' if is_ltr else ""
                    blocks_html.append(f'<{tag} id="{sec_anchor}" class="{cls}"{dir_attr}>{p_html}</{tag}>')
                    if len(p_plain) <= 90:
                        toc_items.append((sec_anchor, p_plain))
                    continue

                # Scripture verse splitting
                if is_scripture and not pi["has_figure"] and p_plain:
                    verses, new_last = _split_scripture_verses(p_plain, last_verse, is_ltr)
                    if verses:
                        last_verse = new_last
                        dir_attr = ' dir="ltr"' if is_ltr else ""
                        for vnum, vtext in verses:
                            blocks_html.append(
                                f'<p class="verse-p"{dir_attr}><span class="verse-num">{vnum}</span> {html.escape(vtext, quote=False)}</p>'
                            )
                        continue

                # Regular paragraph with alignment preserved
                align_cls = ""
                if is_ltr:
                    align_cls = ' class="bible-prose-p doc-align-left" dir="ltr"'
                elif pi["jc"] == "center":
                    align_cls = ' class="bible-prose-p doc-align-center"'
                elif pi["jc"] == "left":
                    align_cls = ' class="bible-prose-p doc-align-left" dir="ltr"'
                else:
                    align_cls = ' class="bible-prose-p"'

                blocks_html.append(f"<p{align_cls}>{p_html}</p>")

            close_list()

            full_plain = " ".join(plain_parts).strip()
            word_count = len(full_plain.split())
            min_toc_headings = 5 if is_scripture else 3
            has_toc = len(toc_items) >= min_toc_headings and word_count >= 300
            if has_toc:
                toc_lis = "".join(
                    f'<li><a href="#{anc}">{html.escape(lbl, quote=False)}</a></li>'
                    for anc, lbl in toc_items[:40]
                )
                toc_html = f'<nav class="article-toc"><h3>📖 محتويات المقال</h3><ul>{toc_lis}</ul></nav>'
                blocks_html.insert(0, toc_html)

            content_html = "\n".join(blocks_html)
            if not content_html.strip():
                content_html = f'<p class="bible-prose-p">{html.escape(doc_title, quote=False)}</p>'
            return content_html, full_plain, has_toc, extracted_media
    except Exception as exc:
        err_msg = html.escape(f"{doc_title} — تعذر قراءة الملف المصدري: {exc}", quote=False)
        return f'<p class="bible-prose-p">{err_msg}</p>', doc_title, False, []


def _process_chunk_task(args: tuple[str, str, int, list[dict[str, Any]], str, str, str]) -> dict[str, Any]:
    """Worker: convert one chunk (~100 articles) and write its .json.gz directly to disk."""
    sec_code, chunk_rel, sec_id, records, source_root, articles_dir, images_dir = args
    chunk_articles: list[dict[str, Any]] = []
    index_entries: list[dict[str, Any]] = []
    title_postings: list[tuple[str, int]] = []
    body_postings: list[tuple[str, int]] = []
    slug_entries: list[tuple[str, int]] = []
    article_map_entries: list[tuple[str, dict[str, Any]]] = []
    media_saved = 0
    errors = 0

    created_ts = "2026-12-25 00:00:00"
    for pos, rec in enumerate(records):
        art_id: int = rec["id"]
        rel_file: str = rec["file"]
        full_path = os.path.join(source_root, rel_file)
        title = rec["title"]
        subtitle = rec["subtitle"]
        book_name = rec["book"]
        ch = rec["ch"]
        total_ch = rec["total_ch"]
        raw_title = rec["raw_title"]

        content_html, plain_text, has_toc, media_list = convert_docx(full_path, sec_code, title, raw_title)
        if "تعذر قراءة الملف المصدري" in content_html:
            errors += 1

        # Write deduplicated media files atomically if not yet written
        for fname, data in media_list:
            dest = os.path.join(images_dir, fname)
            if not os.path.exists(dest):
                try:
                    with open(dest, "wb") as mf:
                        mf.write(data)
                    media_saved += 1
                except FileExistsError:
                    pass

        slug = rel_file.replace("\\", "/")
        chunk_articles.append({
            "id": str(art_id),
            "section_id": sec_id,
            "slug": slug,
            "title": title,
            "subtitle": subtitle,
            "book_name": book_name,
            "chapter_num": ch,
            "total_chapters": total_ch,
            "author": None,
            "content": content_html,
            "has_toc": has_toc,
            "views_count": 0,
            "created_at": created_ts,
        })
        index_entries.append({
            "id": art_id,
            "slug": slug,
            "title": title,
            "subtitle": subtitle,
            "book": book_name,
            "ch": ch,
        })
        article_map_entries.append((str(art_id), {"s": sec_id, "c": chunk_rel, "p": pos}))
        slug_entries.append((slug, art_id))
        if sec_code == "sec-01-tashkeel" and book_name and ch > 0:
            slug_entries.append((f"{book_name}-{ch}".lower(), art_id))

        for tok in tokenize(title):
            title_postings.append((tok, art_id))
        # Index body text (also include book name so scripture search hits)
        body_toks = tokenize(plain_text)
        for tok in body_toks:
            body_postings.append((tok, art_id))

    out_path = os.path.join(articles_dir, f"{chunk_rel}.gz")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    payload = json.dumps({"chunk_id": chunk_rel, "articles": chunk_articles}, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    raw_bytes = len(payload)
    gz_bytes = gzip.compress(payload, compresslevel=6)
    with open(out_path, "wb") as f:
        f.write(gz_bytes)

    return {
        "sec_code": sec_code,
        "chunk_rel": chunk_rel,
        "raw_bytes": raw_bytes,
        "gz_bytes": len(gz_bytes),
        "index_entries": index_entries,
        "title_postings": title_postings,
        "body_postings": body_postings,
        "slug_entries": slug_entries,
        "article_map_entries": article_map_entries,
        "media_saved": media_saved,
        "errors": errors,
    }


def dir_size_bytes(path: str) -> int:
    total = 0
    for dp, _dn, fn in os.walk(path):
        for f in fn:
            try:
                total += os.path.getsize(os.path.join(dp, f))
            except OSError:
                pass
    return total


def write_gz_json(path: str, obj: Any) -> tuple[int, int]:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    gz = gzip.compress(raw, compresslevel=6)
    with open(path, "wb") as f:
        f.write(gz)
    return len(raw), len(gz)


def main() -> int:
    parser = argparse.ArgumentParser(description="Compile 11-section .docx encyclopedia to static v2 gzipped HTML dataset.")
    parser.add_argument("--source", required=True, help="Root directory containing 01..11 folders and _فهرس الموسوعة.csv")
    parser.add_argument("--out", required=True, help="Output directory (e.g. frontend/public/storage/bible-dataset/v2)")
    parser.add_argument("--csv", default=None, help="Optional override path to _فهرس الموسوعة.csv")
    parser.add_argument("--limit-sec", default=None, help="Optional comma-separated section codes for dry-run testing")
    parser.add_argument("--workers", type=int, default=max(2, min(8, (os.cpu_count() or 4))), help="Worker process count")
    args = parser.parse_args()

    t0 = time.time()
    source_root = os.path.abspath(args.source)
    out_root = os.path.abspath(args.out)
    csv_path = os.path.abspath(args.csv) if args.csv else os.path.join(source_root, "_فهرس الموسوعة.csv")

    if not os.path.isdir(source_root):
        print(f"ERROR: Source directory does not exist: {source_root}", file=sys.stderr)
        return 1
    if not os.path.isfile(csv_path):
        print(f"ERROR: Index CSV not found: {csv_path}", file=sys.stderr)
        return 1

    os.makedirs(out_root, exist_ok=True)
    drive_free = shutil.disk_usage(out_root).free
    print(f"Source: {source_root}")
    print(f"Output: {out_root}")
    print(f"Free disk: {drive_free / (1024**3):.2f} GB | Workers: {args.workers}")
    if drive_free < MIN_FREE_BYTES:
        print(f"ERROR: Free disk below {MIN_FREE_BYTES // (1024**2)} MB safety floor.", file=sys.stderr)
        return 2

    init_sections()
    limit_secs = set(x.strip() for x in args.limit_sec.split(",") if x.strip()) if args.limit_sec else None

    articles_dir = os.path.join(out_root, "articles")
    images_dir = os.path.join(out_root, "images")
    idx_sections_dir = os.path.join(out_root, "indexes", "sections")
    shards_dir = os.path.join(out_root, "search", "shards")
    for d in (articles_dir, images_dir, idx_sections_dir, shards_dir):
        os.makedirs(d, exist_ok=True)

    # Read CSV rows and classify
    grouped_rows: dict[str, list[dict[str, Any]]] = collections.defaultdict(list)
    book_chapter_max: dict[tuple[str, str], int] = collections.defaultdict(int)
    missing_files = 0

    with open(csv_path, "r", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            rel_file = row["file"]
            sec_code = classify_row(row["category_id"], row["section"], row["trail"])
            if limit_secs and sec_code not in limit_secs:
                continue
            if not os.path.isfile(os.path.join(source_root, rel_file)):
                missing_files += 1
                continue
            title, subtitle, book_name, ch, _ = derive_metadata(sec_code, row["title"], row["trail"], rel_file)
            grouped_rows[sec_code].append({
                "file": rel_file,
                "raw_title": row["title"],
                "title": title,
                "subtitle": subtitle,
                "book": book_name,
                "ch": ch,
                "total_ch": 0,
            })
            if book_name and ch > book_chapter_max[(sec_code, book_name)]:
                book_chapter_max[(sec_code, book_name)] = ch

    if missing_files:
        print(f"WARNING: {missing_files} files listed in CSV were missing on disk.")

    # Assign contiguous article IDs starting at 2 (id === 1 is permanently reserved/blocked)
    next_id = 2
    chunk_tasks: list[tuple[str, str, int, list[dict[str, Any]], str, str, str]] = []
    active_sections: list[dict[str, Any]] = []

    for sec_code, sec_meta in sorted(SECTION_DEFS.items(), key=lambda kv: kv[1]["display_order"]):
        recs = grouped_rows.get(sec_code, [])
        if not recs:
            if not limit_secs:
                active_sections.append(sec_meta)
            continue
        sec_meta["doc_count"] = len(recs)
        active_sections.append(sec_meta)
        for rec in recs:
            rec["id"] = next_id
            next_id += 1
            if rec["book"]:
                rec["total_ch"] = book_chapter_max.get((sec_code, rec["book"]), rec["ch"])

        # Partition into chunks of CHUNK_SIZE
        for c_idx in range(0, len(recs), CHUNK_SIZE):
            c_num = (c_idx // CHUNK_SIZE) + 1
            chunk_rel = f"{sec_code}/chunk-{c_num:03d}.json"
            chunk_tasks.append((sec_code, chunk_rel, sec_meta["id"], recs[c_idx : c_idx + CHUNK_SIZE], source_root, articles_dir, images_dir))

    total_articles = next_id - 2
    print(f"Prepared {total_articles:,} articles across {len(active_sections)} sections and {len(chunk_tasks)} chunks.")

    # Run conversion in parallel across worker processes
    section_indexes: dict[str, list[dict[str, Any]]] = collections.defaultdict(list)
    article_map: dict[str, dict[str, Any]] = {}
    slug_map: dict[str, int] = {}
    title_index: dict[str, array.array] = collections.defaultdict(lambda: array.array("I"))
    shards: list[dict[str, array.array]] = [collections.defaultdict(lambda: array.array("I")) for _ in range(SHARD_COUNT)]

    articles_raw_bytes = 0
    articles_gz_bytes = 0
    total_errors = 0
    completed = 0

    with concurrent.futures.ProcessPoolExecutor(max_workers=args.workers) as pool:
        for res in pool.map(_process_chunk_task, chunk_tasks, chunksize=1):
            completed += 1
            articles_raw_bytes += res["raw_bytes"]
            articles_gz_bytes += res["gz_bytes"]
            total_errors += res["errors"]
            section_indexes[res["sec_code"]].extend(res["index_entries"])
            for k, v in res["article_map_entries"]:
                article_map[k] = v
            for s, aid in res["slug_entries"]:
                if s not in slug_map:
                    slug_map[s] = aid
            for tok, aid in res["title_postings"]:
                title_index[tok].append(aid)
            for tok, aid in res["body_postings"]:
                shards[crc32_shard(tok)][tok].append(aid)

            if completed % 50 == 0 or completed == len(chunk_tasks):
                free_now = shutil.disk_usage(out_root).free
                elapsed = time.time() - t0
                print(
                    f"  [{completed}/{len(chunk_tasks)}] chunks | articles_gz={articles_gz_bytes/1048576:.1f} MB | "
                    f"free={free_now/(1024**3):.2f} GB | err={total_errors} | {elapsed:.1f}s",
                    flush=True,
                )
                if free_now < MIN_FREE_BYTES:
                    print("ERROR: Disk free space dropped below 500 MB! Aborting.", file=sys.stderr)
                    return 2

    # Sort & deduplicate section indexes and write them
    print("Writing taxonomy & indexes...", flush=True)
    for sec_code, entries in section_indexes.items():
        entries.sort(key=lambda e: e["id"])
        write_gz_json(os.path.join(idx_sections_dir, f"{sec_code}.json.gz"), entries)

    write_gz_json(os.path.join(out_root, "indexes", "article-map.json.gz"), article_map)
    write_gz_json(os.path.join(out_root, "indexes", "slug-map.json.gz"), slug_map)

    # Write title index (sorted unique IDs)
    title_index_out = {tok: sorted(set(arr)) for tok, arr in title_index.items()}
    write_gz_json(os.path.join(out_root, "search", "title-index.json.gz"), title_index_out)
    del title_index

    # Write 64 CRC32 search shards
    print("Writing 64 search shards...", flush=True)
    shards_raw_bytes = 0
    shards_gz_bytes = 0
    for sid in range(SHARD_COUNT):
        shard_obj = {tok: sorted(set(arr)) for tok, arr in shards[sid].items()}
        rb, gb = write_gz_json(os.path.join(shards_dir, f"shard-{sid:02d}.json.gz"), shard_obj)
        shards_raw_bytes += rb
        shards_gz_bytes += gb
        shards[sid].clear()

    # Write categories.json & sections.json
    with open(os.path.join(out_root, "categories.json"), "w", encoding="utf-8") as f:
        json.dump(CATEGORIES, f, ensure_ascii=False, indent=2)
    with open(os.path.join(out_root, "sections.json"), "w", encoding="utf-8") as f:
        json.dump(active_sections, f, ensure_ascii=False, indent=2)

    images_count = len([n for n in os.listdir(images_dir) if os.path.isfile(os.path.join(images_dir, n))])
    total_size = dir_size_bytes(out_root)

    manifest = {
        "dataset_version": DATASET_VERSION,
        "schema_version": SCHEMA_VERSION,
        "generated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "source": {
            "directory": os.path.basename(source_root),
            "format": "docx-to-semantic-html",
            "sections_root_count": 11,
        },
        "statistics": {
            "article_count": total_articles,
            "category_count": len(CATEGORIES),
            "section_count": len(active_sections),
            "chunk_count": len(chunk_tasks),
            "search_shard_count": SHARD_COUNT,
            "image_count": images_count,
            "unique_title_terms": len(title_index_out),
            "conversion_errors": total_errors,
            "missing_files": missing_files,
        },
        "storage": {
            "total_gz_dataset_bytes": total_size,
            "articles_raw_bytes": articles_raw_bytes,
            "articles_gz_bytes": articles_gz_bytes,
            "search_shards_raw_bytes": shards_raw_bytes,
            "search_shards_gz_bytes": shards_gz_bytes,
            "sections_index_files": len(section_indexes),
        },
    }
    with open(os.path.join(out_root, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    elapsed = time.time() - t0
    print(f"\n=== BUILD COMPLETE in {elapsed:.1f}s ===")
    print(f"Articles: {total_articles:,} | Sections: {len(active_sections)} | Images: {images_count} | Errors: {total_errors}")
    print(f"Articles gz: {articles_gz_bytes/1048576:.2f} MB (raw {articles_raw_bytes/1048576:.2f} MB)")
    print(f"Shards gz:   {shards_gz_bytes/1048576:.2f} MB (raw {shards_raw_bytes/1048576:.2f} MB)")
    print(f"Total v2:    {total_size/1048576:.2f} MB")
    if total_size > MAX_TOTAL_BYTES and not limit_secs:
        print(f"WARNING: Total v2 size ({total_size/1048576:.2f} MB) exceeded {MAX_TOTAL_BYTES/1048576:.0f} MB target!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
