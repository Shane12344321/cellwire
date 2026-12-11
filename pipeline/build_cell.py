#!/usr/bin/env python3
"""
CellWire ETL Pipeline: SIGNOR 4.0 (CC BY 4.0) + OmniPath UniProt_location
-> Native persistent Relate v1.6.0 single-file store (`data/cell.rl`)
-> Deterministic Browser WASM hydration bundle (`web/public/data/cell_seed.json`)
-> Parity manifest (`data/manifest.json`)

Usage:
    python3 pipeline/build_cell.py [--cache-dir <dir>]
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import os
import pathlib
import re
import shutil
import sys
import urllib.request
from collections import Counter, defaultdict
from datetime import datetime, timezone
from typing import Any

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
WEB_DATA_DIR = ROOT / "web" / "public" / "data"
DEFAULT_CACHE = pathlib.Path(
    "/Users/shanesarosh/.gemini/antigravity/brain/5d83315d-1ff0-4b1a-81f3-99230aeeb867/scratch/cell_audit"
)

SIGNOR_URLS = {
    "signor_human.tsv": "https://signor.uniroma2.it/getData.php?organism=9606&format=tsv",
    "signor_complexes.tsv": "https://signor.uniroma2.it/API/getComplexData.php",
    "signor_pathways.tsv": "https://signor.uniroma2.it/getPathwayData.php?list",
    "signor_pathway_relations.tsv": "https://signor.uniroma2.it/getPathwayData.php?relations",
    "uniprot_locations.tsv": "https://omnipathdb.org/annotations?databases=UniProt_location",
}

VIRAL_PATTERNS = re.compile(
    r"covid|sars|ebv|virus|viral|coronavirus|influenza|hiv|hepatitis|pathogen|nsp\d|p0dtd1|p0c6x7|epstein",
    re.I,
)

# Plain-English Kurzgesagt-style role labels for key biological landmarks
ROLE_LABELS: dict[str, str] = {
    "EGFR": "Growth Antenna",
    "MET": "Backup Growth Antenna",
    "ERBB2": "Partner Antenna (HER2)",
    "ERBB3": "PI3K Partner Antenna",
    "IGF1R": "Insulin Growth Antenna",
    "PDGFRB": "Repair Growth Antenna",
    "ALK": "Neural Growth Antenna",
    "FAS": "Death Receptor",
    "TNFRSF1A": "Inflammation Receptor",
    "KRAS": "Accelerator Pedal",
    "HRAS": "Accelerator Pedal (H)",
    "NRAS": "Accelerator Pedal (N)",
    "RAS": "Accelerator Family",
    "SOS1": "Accelerator Igniter",
    "GRB2": "Antenna Coupler",
    "GAB1": "Backup Docking Adapter",
    "NF1": "Accelerator Brake (GAP)",
    "DAB2IP": "Secondary Brake (GAP)",
    "BRAF": "Primary Signal Relay",
    "RAF1": "Backup Signal Relay (CRAF)",
    "MAP2K1": "Signal Amplifier (MEK1)",
    "MAP2K2": "Signal Amplifier (MEK2)",
    "MEK1/2": "Signal Amplifier Pair",
    "MAPK1": "Growth Messenger (ERK2)",
    "MAPK3": "Growth Messenger (ERK1)",
    "ERK1/2": "Growth Messenger Pair",
    "PI3K": "Survival Signal Splitter",
    "PIK3CA": "Survival Splitter Core",
    "PIK3R1": "Splitter Regulator",
    "PIP3": "Membrane Survival Beacon",
    "PTEN": "Survival Signal Brake",
    "PDPK1": "Relay Activator (PDK1)",
    "AKT1": "Master Survival Relay",
    "AKT": "Survival Relay Family",
    "IRS1": "Insulin Docking Link",
    "TSC1": "Growth Hub Brake (TSC1)",
    "TSC2": "Growth Hub Brake (TSC2)",
    "TSC": "Growth Hub Brake Complex",
    "RHEB": "Growth Hub Igniter",
    "MTOR": "Growth Kinase Core",
    "mTORC1": "Master Growth Hub",
    "mTORC2": "Secondary Survival Hub",
    "RPS6KB1": "Growth Output & Feedback Brake",
    "EIF4EBP1": "Protein-Synthesis Brake",
    "TP53": "Emergency Brake (Guardian)",
    "MDM2": "Brake Shredder",
    "CDKN1A": "Cell-Cycle Stop Sign (p21)",
    "RB1": "Division Gatekeeper",
    "E2F1": "Division Ignition Factor",
    "CDK4": "Division Engine (CDK4)",
    "CDK6": "Division Engine (CDK6)",
    "CCND1": "Division Throttle (Cyclin D1)",
    "MYC": "Master Growth Switch",
    "STAT3": "Survival Gene Switch",
    "NFKB1": "Inflammation Gene Switch",
    "FOXO3": "Stress-Response Switch",
    "BAX": "Mitochondrial Self-Destruct Trigger",
    "BAK1": "Backup Self-Destruct Trigger",
    "BCL2": "Anti-Death Shield",
    "BCL2L1": "Anti-Death Shield (BCL-XL)",
    "BAD": "Shield Neutralizer",
    "BBC3": "Emergency Shield Breaker (PUMA)",
    "CYCS": "Mitochondrial Alarm Signal",
    "CASP9": "Self-Destruct Initiator",
    "CASP3": "Executioner Switch",
    "ULK1": "Recycling Starter",
    "BECN1": "Recycling Coordinator",
    "CBL": "Antenna Recycler Brake",
    "PTPN11": "Antenna Dampener (SHP2)",
    "Proliferation": "Divide & Grow",
    "Apoptosis": "Cell Self-Destruct",
    "Autophagy": "Cell Recycling",
    "Cell cycle progression": "Enter Cell Division",
    "Cell survival": "Stay Alive",
    "DNA repair": "Fix Broken DNA",
    "Cell growth": "Grow Bigger",
}

# Headline actors guaranteed to be present in Core
HEADLINE_NAMES = {
    "EGFR", "MET", "ERBB2", "ERBB3", "IGF1R", "KRAS", "HRAS", "NRAS", "SOS1",
    "GRB2", "GAB1", "NF1", "DAB2IP", "BRAF", "RAF1", "MAP2K1", "MAP2K2",
    "MAPK1", "MAPK3", "ERK1/2", "PI3K", "PIK3CA", "PIK3R1", "PIP3", "PDPK1",
    "PTEN", "AKT1", "AKT", "IRS1", "TSC1", "TSC2", "TSC", "RHEB", "MTOR",
    "mTORC1", "mTORC2", "RPS6KB1", "TP53", "MDM2", "CDKN1A", "BAX", "BAK1",
    "BCL2", "BCL2L1", "BAD", "CASP3", "CASP9", "MYC", "CCND1", "STAT3",
    "CDK4", "CDK6", "RB1", "E2F1", "CBL", "PTPN11", "Proliferation",
    "Apoptosis", "Autophagy", "Cell cycle progression",
}

# Terminal effectors allowed to connect directly to Phenotypes without being flagged summary_shortcut
TERMINAL_EFFECTORS = {
    "mTORC1", "MTOR", "RPS6KB1", "EIF4EBP1", "MYC", "CCND1", "E2F1", "RB1",
    "CDK4", "CDK6", "CDK2", "CDK1", "CDKN1A", "CDKN1B", "TP53", "BAX", "BAK1",
    "BCL2", "BCL2L1", "BAD", "BBC3", "PMAIP1", "BID", "CYCS", "CASP3", "CASP7",
    "CASP8", "CASP9", "APAF1", "ULK1", "BECN1", "ATG5", "ATG7", "LC3", "MAP1LC3B",
    "FOXO3", "NFKB1", "RELA", "JUN", "FOS", "BCL2L11", "XIAP", "BIRC5",
}

# Known curated targeted drugs (lowercase name -> drug class)
KNOWN_DRUGS: dict[str, str] = {
    "erlotinib": "EGFR Inhibitor (TKI)",
    "gefitinib": "EGFR Inhibitor (TKI)",
    "osimertinib": "3rd-Gen EGFR Inhibitor",
    "cetuximab": "Anti-EGFR Antibody",
    "afatinib": "Pan-ERBB Inhibitor",
    "lapatinib": "EGFR/HER2 Inhibitor",
    "trastuzumab": "Anti-HER2 Antibody",
    "pertuzumab": "Anti-HER2 Antibody",
    "crizotinib": "MET/ALK Inhibitor",
    "capmatinib": "MET Inhibitor",
    "everolimus": "mTORC1 Inhibitor (Rapalog)",
    "sirolimus": "mTORC1 Inhibitor (Rapalog)",
    "temsirolimus": "mTORC1 Inhibitor (Rapalog)",
    "rapamycin": "mTORC1 Inhibitor (Rapalog)",
    "vemurafenib": "BRAF V600E Inhibitor",
    "dabrafenib": "BRAF Inhibitor",
    "sorafenib": "Multi-Kinase RAF Inhibitor",
    "trametinib": "MEK1/2 Inhibitor",
    "cobimetinib": "MEK1/2 Inhibitor",
    "selumetinib": "MEK1/2 Inhibitor",
    "alpelisib": "PI3Kα Inhibitor",
    "idelalisib": "PI3Kδ Inhibitor",
    "wortmannin": "PI3K Inhibitor",
    "ly294002": "PI3K Inhibitor",
    "venetoclax": "BCL2 Inhibitor",
    "nutlin-3a": "MDM2 Inhibitor",
    "nutlin-3": "MDM2 Inhibitor",
    "palbociclib": "CDK4/6 Inhibitor",
    "ribociclib": "CDK4/6 Inhibitor",
    "abemaciclib": "CDK4/6 Inhibitor",
    "olaparib": "PARP Inhibitor",
    "imatinib": "BCR-ABL/KIT Inhibitor",
    "dasatinib": "SRC/ABL Inhibitor",
    "nilotinib": "BCR-ABL Inhibitor",
}

# Explicit compartment overrides for known UniProt misses / biochemical precision
COMPARTMENT_OVERRIDES: dict[str, str] = {
    "EGFR": "Membrane",
    "MET": "Membrane",
    "ERBB2": "Membrane",
    "ERBB3": "Membrane",
    "IGF1R": "Membrane",
    "PDGFRB": "Membrane",
    "ALK": "Membrane",
    "FAS": "Membrane",
    "TNFRSF1A": "Membrane",
    "PIP3": "Membrane",
    "KRAS": "Membrane",
    "HRAS": "Membrane",
    "NRAS": "Membrane",
    "RAS": "Membrane",
    "GAB1": "Cytoplasm",
    "GRB2": "Cytoplasm",
    "SOS1": "Cytoplasm",
    "NF1": "Cytoplasm",
    "DAB2IP": "Cytoplasm",
    "PIK3CA": "Cytoplasm",
    "PIK3R1": "Cytoplasm",
    "PI3K": "Cytoplasm",
    "PTEN": "Cytoplasm",
    "PDPK1": "Cytoplasm",
    "AKT1": "Cytoplasm",
    "AKT": "Cytoplasm",
    "IRS1": "Cytoplasm",
    "TSC1": "Cytoplasm",
    "TSC2": "Cytoplasm",
    "TSC": "Cytoplasm",
    "RHEB": "Cytoplasm",
    "MTOR": "Cytoplasm",
    "mTORC1": "Cytoplasm",
    "mTORC2": "Cytoplasm",
    "RPS6KB1": "Cytoplasm",
    "EIF4EBP1": "Cytoplasm",
    "BRAF": "Cytoplasm",
    "RAF1": "Cytoplasm",
    "MAP2K1": "Cytoplasm",
    "MAP2K2": "Cytoplasm",
    "MEK1/2": "Cytoplasm",
    "MAPK1": "Cytoplasm",
    "MAPK3": "Cytoplasm",
    "ERK1/2": "Cytoplasm",
    "CBL": "Cytoplasm",
    "PTPN11": "Cytoplasm",
    "ULK1": "Cytoplasm",
    "BECN1": "Cytoplasm",
    "CASP3": "Cytoplasm",
    "BAX": "Mitochondrion",
    "BAK1": "Mitochondrion",
    "BCL2": "Mitochondrion",
    "BCL2L1": "Mitochondrion",
    "BAD": "Mitochondrion",
    "BBC3": "Mitochondrion",
    "CYCS": "Mitochondrion",
    "CASP9": "Mitochondrion",
    "TP53": "Nucleus",
    "MDM2": "Nucleus",
    "CDKN1A": "Nucleus",
    "RB1": "Nucleus",
    "E2F1": "Nucleus",
    "CDK4": "Nucleus",
    "CDK6": "Nucleus",
    "CCND1": "Nucleus",
    "MYC": "Nucleus",
    "STAT3": "Nucleus",
    "NFKB1": "Nucleus",
    "FOXO3": "Nucleus",
    "EGF": "Extracellular",
    "HGF": "Extracellular",
    "IGF1": "Extracellular",
    "INS": "Extracellular",
    "TNF": "Extracellular",
    "FASLG": "Extracellular",
    "TGFB1": "Extracellular",
}

# Hand-tuned clean coordinates (0..1000 x 0..640 cell cross-section) for headline actors
# so our 4 signature clinical stories look like a magazine-grade interactive diagram!
PINNED_COORDS: dict[str, tuple[float, float]] = {
    # Extracellular ligands (top halo)
    "EGF": (220, 46),
    "HGF": (360, 42),
    "INS": (580, 42),
    "IGF1": (680, 48),
    "TNF": (820, 56),
    # Plasma membrane receptors (curved upper membrane arc y ~ 118..148)
    "EGFR": (220, 128),
    "ERBB2": (130, 146),
    "ERBB3": (290, 118),
    "MET": (375, 112),
    "IGF1R": (675, 116),
    "IRS1": (625, 186),
    "PIP3": (495, 198),
    "KRAS": (210, 212),
    "NF1": (118, 206),
    "DAB2IP": (122, 252),
    "SOS1": (165, 174),
    "GRB2": (245, 168),
    "GAB1": (375, 174),
    "CBL": (162, 112),
    "PTPN11": (305, 162),
    # Cytoplasmic kinases (left = MAPK, middle/right = PI3K-AKT-mTOR)
    "BRAF": (210, 276),
    "RAF1": (290, 272),
    "MAP2K1": (215, 336),
    "MAP2K2": (295, 334),
    "MEK1/2": (255, 344),
    "MAPK1": (225, 396),
    "MAPK3": (300, 394),
    "ERK1/2": (262, 404),
    "PI3K": (445, 224),
    "PIK3CA": (535, 232),
    "PIK3R1": (450, 174),
    "PTEN": (405, 268),
    "PDPK1": (565, 278),
    "AKT1": (505, 314),
    "AKT": (445, 316),
    "TSC1": (420, 366),
    "TSC2": (475, 366),
    "TSC": (445, 372),
    "RHEB": (525, 372),
    "MTOR": (595, 358),
    "mTORC1": (560, 412),
    "mTORC2": (642, 318),
    "RPS6KB1": (655, 250),
    "EIF4EBP1": (648, 412),
    "ULK1": (668, 466),
    # Mitochondrion (right organelle x ~ 750..895, y ~ 230..390)
    "BCL2": (790, 266),
    "BCL2L1": (855, 272),
    "BAD": (755, 316),
    "BAX": (815, 326),
    "BAK1": (872, 328),
    "CYCS": (825, 374),
    "CASP9": (778, 418),
    "CASP3": (835, 456),
    # Nucleus (lower center core x ~ 310..670, y ~ 465..565)
    "MYC": (340, 488),
    "CCND1": (412, 492),
    "STAT3": (475, 486),
    "CDK4": (368, 536),
    "CDK6": (428, 538),
    "RB1": (488, 536),
    "E2F1": (542, 532),
    "TP53": (612, 502),
    "MDM2": (682, 502),
    "CDKN1A": (560, 486),
    "FOXO3": (618, 548),
    # Cell Fate Phenotypes (bottom band y ~ 602)
    "Proliferation": (380, 606),
    "Cell cycle progression": (495, 606),
    "Autophagy": (625, 606),
    "Apoptosis": (815, 606),
    "DNA repair": (718, 606),
}


def ensure_file(name: str, cache_dir: pathlib.Path) -> pathlib.Path:
    cache_dir.mkdir(parents=True, exist_ok=True)
    p = cache_dir / name
    if p.exists() and p.stat().st_size > 200:
        return p
    url = SIGNOR_URLS.get(name)
    if not url:
        raise FileNotFoundError(f"Missing {name} in {cache_dir} and no download URL configured.")
    print(f"Downloading {name} from {url} ...")
    req = urllib.request.Request(url, headers={"User-Agent": "CellWire-ETL/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        p.write_bytes(resp.read())
    return p


def is_viral(text: str) -> bool:
    return bool(VIRAL_PATTERNS.search(text or ""))


def clean_pmids(raw: str) -> list[str]:
    if not raw or raw.strip().lower() in ("other", "na", "none"):
        return []
    out: list[str] = []
    for tok in re.split(r"[;,\|\s]+", raw.strip()):
        if tok.isdigit() and len(tok) >= 5:
            if tok not in out:
                out.append(tok)
    return out


def parse_effect(eff: str) -> tuple[int, str]:
    e = (eff or "").strip().lower()
    if e.startswith("up-regulates"):
        sign = 1
    elif e.startswith("down-regulates"):
        sign = -1
    else:
        return 0, "other"
    if "quantity" in e or "expression" in e or "repression" in e or "stabilization" in e or "destabilization" in e:
        ts = "slow_expression"
    elif "activity" in e:
        ts = "fast_ptm"
    else:
        ts = "other"
    return sign, ts


def refine_timescale(ts: str, mech: str) -> str:
    m = (mech or "").strip().lower()
    if any(k in m for k in ("phosphorylation", "dephosphorylation", "ubiquitination", "acetylation", "methylation", "cleavage", "gtpase", "binding", "chemical modification", "relocalization")):
        return "fast_ptm"
    if "transcriptional" in m or "post transcriptional" in m:
        return "slow_expression"
    return ts


def normalize_uniprot_loc(val: str) -> str | None:
    v = (val or "").lower()
    if "mitochondr" in v:
        return "Mitochondrion"
    if "nucleus" in v or "nucleoplasm" in v or "chromosome" in v or "chromatin" in v:
        return "Nucleus"
    if "cell membrane" in v or "plasma membrane" in v or "membrane" in v:
        return "Membrane"
    if "secreted" in v or "extracellular" in v:
        return "Extracellular"
    if "cytoplasm" in v or "cytosol" in v or "endoplasmic" in v or "golgi" in v or "lysosom" in v or "endosom" in v:
        return "Cytoplasm"
    return None


def deterministic_coord(entity_id: str, name: str, compartment: str) -> tuple[float, float]:
    if name in PINNED_COORDS:
        return PINNED_COORDS[name]
    h = int(hashlib.sha256(entity_id.encode()).hexdigest()[:12], 16)
    u = (h % 10000) / 10000.0
    v = ((h // 10000) % 10000) / 10000.0
    if compartment == "Extracellular":
        return (round(110 + u * 780, 1), round(32 + v * 36, 1))
    if compartment == "Membrane":
        ang = math.pi * (0.14 + u * 0.72)
        cx, cy = 500.0, 410.0
        rx, ry = 420.0, 295.0
        return (round(cx - rx * math.cos(ang), 1), round(cy - ry * math.sin(ang) + (v - 0.5) * 16, 1))
    if compartment == "Mitochondrion":
        return (round(748 + u * 145, 1), round(242 + v * 142, 1))
    if compartment == "Nucleus":
        ang = u * 2 * math.pi
        r = math.sqrt(v)
        return (round(495 + r * 175 * math.cos(ang), 1), round(515 + r * 54 * math.sin(ang), 1))
    if compartment == "Phenotype":
        return (round(160 + u * 680, 1), round(598 + v * 22, 1))
    # Cytoplasm (default)
    return (round(115 + u * 600, 1), round(185 + v * 245, 1))


def build(cache_dir: pathlib.Path, seed_only: bool = False) -> None:
    print(f"[CellWire ETL] Using cache dir: {cache_dir}")
    p_human = ensure_file("signor_human.tsv", cache_dir)
    p_complexes = ensure_file("signor_complexes.tsv", cache_dir)
    p_pathways = ensure_file("signor_pathways.tsv", cache_dir)
    p_pw_rels = ensure_file("signor_pathway_relations.tsv", cache_dir)
    p_uniprot = ensure_file("uniprot_locations.tsv", cache_dir)
    p_families = cache_dir / "signor_families.tsv"

    # 1. Load complexes & families
    complex_members: dict[str, list[str]] = {}
    complex_names: dict[str, str] = {}
    member_to_complexes: dict[str, set[str]] = defaultdict(set)
    with p_complexes.open("r", encoding="utf-8", errors="ignore") as f:
        reader = csv.DictReader(f, delimiter="\t")
        for row in reader:
            cid = (row.get("SIGNOR_ID") or "").strip()
            cname = (row.get("COMPLEX_NAME") or "").strip()
            members = [m.strip() for m in (row.get("MEMBERS") or "").split(";") if m.strip()]
            if cid and members:
                complex_members[cid] = members
                complex_names[cid] = cname or cid
                for m in members:
                    member_to_complexes[m].add(cid)

    family_members: dict[str, list[str]] = {}
    family_names: dict[str, str] = {}
    member_to_families: dict[str, set[str]] = defaultdict(set)
    if p_families.exists():
        with p_families.open("r", encoding="utf-8", errors="ignore") as f:
            reader = csv.reader(f, delimiter=";")
            next(reader, None)
            for row in reader:
                if len(row) >= 3:
                    fid = row[0].strip().strip('"')
                    fname = row[1].strip().strip('"')
                    members = [m.strip() for m in row[2].strip().strip('"').split(",") if m.strip()]
                    if fid and members:
                        family_members[fid] = members
                        family_names[fid] = fname or fid
                        for m in members:
                            member_to_families[m].add(fid)

    # 2. Load curated human pathways (excluding viral/COVID/EBV)
    pathway_meta: dict[str, str] = {}
    with p_pathways.open("r", encoding="utf-8", errors="ignore") as f:
        reader = csv.DictReader(f, delimiter="\t")
        for row in reader:
            pid = (row.get("sig_id") or "").strip()
            pname = (row.get("path_name") or "").strip()
            if not pid:
                continue
            if is_viral(pid) or is_viral(pname):
                continue
            pathway_meta[pid] = pname or pid

    # Select curated pathway relations (signaling / cancer core)
    core_ids: set[str] = set()
    entity_pathways: dict[str, set[str]] = defaultdict(set)
    signor_loc_hints: dict[str, set[str]] = defaultdict(set)
    curated_pairs: set[tuple[str, str]] = set()

    with p_pw_rels.open("r", encoding="utf-8", errors="ignore") as f:
        reader = csv.DictReader(f, delimiter="\t")
        for row in reader:
            pname = (row.get("pathway_name") or "").strip()
            pid = (row.get("pathway_id") or "").strip() or pname
            if is_viral(pname) or is_viral(pid):
                continue
            ea = (row.get("entitya") or "").strip()
            eb = (row.get("entityb") or "").strip()
            ida = (row.get("ida") or "").strip()
            idb = (row.get("idb") or "").strip()
            if not ida or not idb or is_viral(ea) or is_viral(eb) or is_viral(ida) or is_viral(idb):
                continue
            # Keep major signaling/cancer pathways
            if any(k in pname.lower() for k in (
                "egf", "mapk", "pi3k", "akt", "mtor", "apoptosis", "cell cycle", "p53",
                "wnt", "notch", "tgf", "jak", "stat", "nf-kb", "nfkb", "autophagy",
                "insulin", "vegf", "erbb", "ras", "cancer", "melanoma", "glioma",
                "colorectal", "lung", "breast", "prostate", "pancreatic", "leukemia",
                "dna", "hippo", "hedgehog", "tcr", "bcr", "tlr", "ampk", "gpcr",
                "signaling", "senescence", "ferroptosis", "met", "fgf", "pdgf", "ngf",
            )):
                core_ids.add(ida)
                core_ids.add(idb)
                entity_pathways[ida].add(pname)
                entity_pathways[idb].add(pname)
                curated_pairs.add((ida, idb))
                loc_a = (row.get("regulator_location") or "").strip().lower()
                loc_b = (row.get("target_location") or "").strip().lower()
                if loc_a:
                    signor_loc_hints[ida].add(loc_a)
                if loc_b:
                    signor_loc_hints[idb].add(loc_b)

    # Ensure all headline actors are also seeded by name from signor_human.tsv
    raw_rows: list[list[str]] = []
    entity_info: dict[str, dict[str, Any]] = {}
    with p_human.open("r", encoding="utf-8", errors="ignore") as f:
        for line in f:
            cols = line.rstrip("\n").split("\t")
            if len(cols) < 28:
                continue
            ea, ta, ida = cols[0].strip(), cols[1].strip().lower(), cols[2].strip()
            eb, tb, idb = cols[4].strip(), cols[5].strip().lower(), cols[6].strip()
            if not ida or not idb:
                continue
            if is_viral(ea) or is_viral(eb) or is_viral(ida) or is_viral(idb):
                continue
            raw_rows.append(cols)
            for eid, ename, etype in ((ida, ea, ta), (idb, eb, tb)):
                if eid not in entity_info:
                    entity_info[eid] = {"id": eid, "name": ename, "type": etype}
                if ename in HEADLINE_NAMES:
                    core_ids.add(eid)

    # 2-level complex & family subunit expansion (guarantees 0 missing headline subunits like AKT1/MAPK1/TSC2)
    for _ in range(2):
        add_ids: set[str] = set()
        for eid in list(core_ids):
            if eid in complex_members:
                add_ids.update(complex_members[eid])
            if eid in family_members:
                add_ids.update(family_members[eid])
            for cid in member_to_complexes.get(eid, ()):
                add_ids.add(cid)
            for fid in member_to_families.get(eid, ()):
                add_ids.add(fid)
        core_ids.update(x for x in add_ids if x in entity_info or x in complex_names or x in family_names)

    # Also ensure complex/family entries have entity_info
    for cid in list(core_ids):
        if cid not in entity_info and cid in complex_names:
            entity_info[cid] = {"id": cid, "name": complex_names[cid], "type": "complex"}
        elif cid not in entity_info and cid in family_names:
            entity_info[cid] = {"id": cid, "name": family_names[cid], "type": "proteinfamily"}

    # 3. Extract induced regulatory edges (SCORE >= 0.4 or curated) & targeting FDA drugs
    # Keyed by (src, tgt, sign) to preserve conflicting signs honestly!
    reg_edges: dict[tuple[str, str, int], dict[str, Any]] = {}
    drug_edges: dict[tuple[str, str, int], dict[str, Any]] = {}
    drug_ids: set[str] = set()

    for cols in raw_rows:
        ea, ta, ida = cols[0].strip(), cols[1].strip().lower(), cols[2].strip()
        eb, tb, idb = cols[4].strip(), cols[5].strip().lower(), cols[6].strip()
        eff = cols[8].strip()
        mech = cols[9].strip()
        res_raw = cols[10].strip()
        tax_id = cols[12].strip() or "unknown"
        pmids = clean_pmids(cols[21])
        direct = cols[22].strip().lower() == "t"
        sentence = cols[25].strip()
        try:
            score = float(cols[27].strip()) if cols[27].strip() else 0.3
        except ValueError:
            score = 0.3

        sign, ts = parse_effect(eff)
        if sign == 0:
            continue
        ts = refine_timescale(ts, mech)
        residues = [r.strip() for r in re.split(r"[;,\s]+", res_raw) if r.strip()]

        # Case A: Drug / chemical / antibody targeting a core signaling entity
        is_drug_src = ta in ("chemical", "antibody") or ea.lower() in KNOWN_DRUGS
        if is_drug_src and idb in core_ids and tb not in ("phenotype", "chemical", "antibody") and score >= 0.4:
            # Keep curated/known drugs + high-confidence drugs (score >= 0.6 or known)
            if ea.lower() in KNOWN_DRUGS or score >= 0.6 or ta == "antibody":
                drug_ids.add(ida)
                key = (ida, idb, sign)
                cur = drug_edges.get(key)
                if cur is None:
                    drug_edges[key] = {
                        "src": ida,
                        "tgt": idb,
                        "sign": sign,
                        "effect": eff,
                        "mechanism": mech or "inhibition",
                        "score": round(score, 3),
                        "pmids": pmids[:5],
                        "sentence": sentence[:360],
                    }
                else:
                    if score > cur["score"]:
                        cur["score"] = round(score, 3)
                        if sentence:
                            cur["sentence"] = sentence[:360]
                    for pm in pmids:
                        if pm not in cur["pmids"] and len(cur["pmids"]) < 5:
                            cur["pmids"].append(pm)
            continue

        # Case B: Signaling edge between two core entities
        if ida in core_ids and idb in core_ids and ida != idb:
            if score < 0.4 and (ida, idb) not in curated_pairs:
                continue
            # Also skip chemical-to-chemical noise except PIP3/cAMP/key messengers
            if ta in ("chemical", "antibody") and ea not in ("PIP3", "cAMP", "IP3", "DAG", "Ca2+"):
                continue

            is_summary_shortcut = (
                tb == "phenotype"
                and (not direct)
                and (ea not in TERMINAL_EFFECTORS)
            )

            key = (ida, idb, sign)
            cur = reg_edges.get(key)
            if cur is None:
                reg_edges[key] = {
                    "src": ida,
                    "tgt": idb,
                    "sign": sign,
                    "effect": eff,
                    "mechanism": mech or "regulation",
                    "timescale": ts,
                    "residues": residues[:8],
                    "direct": direct,
                    "summary_shortcut": is_summary_shortcut,
                    "ambiguous_sign": False,
                    "score": round(score, 3),
                    "pmids": pmids[:5],
                    "assay_tax_id": tax_id,
                    "sentence": sentence[:360],
                }
            else:
                if direct:
                    cur["direct"] = True
                    if tb == "phenotype":
                        cur["summary_shortcut"] = False
                if score > cur["score"]:
                    cur["score"] = round(score, 3)
                    cur["effect"] = eff
                    if mech:
                        cur["mechanism"] = mech
                    cur["timescale"] = ts
                    if sentence:
                        cur["sentence"] = sentence[:360]
                    if tax_id == "9606":
                        cur["assay_tax_id"] = "9606"
                for r in residues:
                    if r not in cur["residues"] and len(cur["residues"]) < 8:
                        cur["residues"].append(r)
                for pm in pmids:
                    if pm not in cur["pmids"] and len(cur["pmids"]) < 5:
                        cur["pmids"].append(pm)

    # Mark ambiguous_sign pairs honestly (both +1 and -1 exist for same (src, tgt))
    for (src, tgt, sign), edge in reg_edges.items():
        if (src, tgt, -sign) in reg_edges:
            edge["ambiguous_sign"] = True

    # Prune isolated core nodes (keep any node participating in reg_edges, drug_edges, or complex/family links)
    active_ids: set[str] = set()
    for e in reg_edges.values():
        active_ids.add(e["src"])
        active_ids.add(e["tgt"])
    for e in drug_edges.values():
        active_ids.add(e["src"])
        active_ids.add(e["tgt"])

    subunit_edges: list[dict[str, str]] = []
    for cid, members in complex_members.items():
        if cid in active_ids:
            for m in members:
                if m in active_ids:
                    subunit_edges.append({"src": m, "tgt": cid, "rel": "SUBUNIT_OF"})
    member_edges: list[dict[str, str]] = []
    for fid, members in family_members.items():
        if fid in active_ids:
            for m in members:
                if m in active_ids:
                    member_edges.append({"src": m, "tgt": fid, "rel": "MEMBER_OF"})

    # 4. Load UniProt subcellular locations via OmniPath
    uniprot_locs: dict[str, set[str]] = defaultdict(set)
    with p_uniprot.open("r", encoding="utf-8", errors="ignore") as f:
        reader = csv.DictReader(f, delimiter="\t")
        for row in reader:
            if row.get("label") != "location":
                continue
            uid = (row.get("uniprot") or "").strip()
            if uid in active_ids:
                norm = normalize_uniprot_loc(row.get("value") or "")
                if norm:
                    uniprot_locs[uid].add(norm)

    # Compute node degrees and summaries from edges
    in_deg: Counter[str] = Counter()
    out_deg: Counter[str] = Counter()
    act_out: Counter[str] = Counter()
    inh_out: Counter[str] = Counter()
    targeted_nodes: set[str] = set()
    node_sentences: dict[str, list[str]] = defaultdict(list)

    for e in reg_edges.values():
        out_deg[e["src"]] += 1
        in_deg[e["tgt"]] += 1
        if e["sign"] > 0:
            act_out[e["src"]] += 1
        else:
            inh_out[e["src"]] += 1
        if e["sentence"] and len(node_sentences[e["src"]]) < 2:
            node_sentences[e["src"]].append(e["sentence"])
        if e["sentence"] and len(node_sentences[e["tgt"]]) < 2:
            node_sentences[e["tgt"]].append(e["sentence"])

    for e in drug_edges.values():
        targeted_nodes.add(e["tgt"])
        if e["sentence"] and len(node_sentences[e["src"]]) < 2:
            node_sentences[e["src"]].append(e["sentence"])

    max_in = max(in_deg.values()) if in_deg else 1
    max_out = max(out_deg.values()) if out_deg else 1

    # Assemble nodes
    nodes: list[dict[str, Any]] = []
    for eid in sorted(active_ids):
        info = entity_info.get(eid, {"id": eid, "name": eid, "type": "protein"})
        name = info["name"]
        etype = info["type"]
        is_drug = eid in drug_ids

        # Determine compartments
        comps: set[str] = set(uniprot_locs.get(eid, set()))
        if eid in complex_members:
            for m in complex_members[eid]:
                comps.update(uniprot_locs.get(m, set()))
        if eid in family_members:
            for m in family_members[eid]:
                comps.update(uniprot_locs.get(m, set()))
        for h in signor_loc_hints.get(eid, set()):
            if "receptor" in h:
                comps.add("Membrane")
            elif "extracellular" in h:
                comps.add("Extracellular")
            elif "factor" in h:
                comps.add("Nucleus")

        if name in COMPARTMENT_OVERRIDES:
            primary = COMPARTMENT_OVERRIDES[name]
            comps.add(primary)
        elif etype == "phenotype":
            primary = "Phenotype"
            comps = {"Phenotype"}
        elif is_drug:
            primary = "Extracellular"
            comps = {"Extracellular"}
        elif "receptor" in signor_loc_hints.get(eid, set()):
            primary = "Membrane"
        elif "extracellular" in signor_loc_hints.get(eid, set()):
            primary = "Extracellular"
        elif "factor" in signor_loc_hints.get(eid, set()):
            primary = "Nucleus"
        elif "Mitochondrion" in comps and "Nucleus" not in comps and "Membrane" not in comps:
            primary = "Mitochondrion"
        elif "Membrane" in comps and "Nucleus" not in comps:
            primary = "Membrane"
        elif "Nucleus" in comps and "Cytoplasm" not in comps:
            primary = "Nucleus"
        elif "Cytoplasm" in comps:
            primary = "Cytoplasm"
        elif "Nucleus" in comps:
            primary = "Nucleus"
        else:
            primary = "Cytoplasm"
            comps.add("Cytoplasm")

        x, y = deterministic_coord(eid, name, primary)
        role_label = ROLE_LABELS.get(name, "")
        if not role_label and is_drug:
            role_label = KNOWN_DRUGS.get(name.lower(), "Targeted Compound")

        # 8-dim structural signaling role vector (unit-friendly floats for Relate cosine index)
        od = out_deg[eid]
        act_r = (act_out[eid] / od) if od > 0 else 0.0
        inh_r = (inh_out[eid] / od) if od > 0 else 0.0
        role_vec = [
            round(min(1.0, math.log1p(in_deg[eid]) / math.log1p(max_in)), 4),
            round(min(1.0, math.log1p(od) / math.log1p(max_out)), 4),
            round(act_r, 4),
            round(inh_r, 4),
            1.0 if primary == "Membrane" else 0.0,
            1.0 if primary in ("Cytoplasm", "Mitochondrion") else 0.0,
            1.0 if primary == "Nucleus" else 0.0,
            1.0 if eid in targeted_nodes else 0.0,
        ]
        # Avoid all-zero vector for cosine similarity stability
        if sum(role_vec) == 0.0:
            role_vec[5] = 0.1

        pw_list = sorted(entity_pathways.get(eid, set()))[:5]
        sent_blob = " ".join(node_sentences.get(eid, []))[:450]
        summary = f"{name} ({role_label or etype}, {primary}). Pathways: {', '.join(pw_list) or 'Core Signaling'}. {sent_blob}".strip()

        nodes.append({
            "id": eid,
            "name": name,
            "role_label": role_label,
            "entity_type": "drug" if is_drug else etype,
            "drug_class": KNOWN_DRUGS.get(name.lower(), "") if is_drug else "",
            "compartment": primary,
            "compartments": sorted(comps),
            "x": x,
            "y": y,
            "in_deg": in_deg[eid],
            "out_deg": od,
            "is_headline": name in HEADLINE_NAMES,
            "pathways": pw_list,
            "summary": summary,
            "role_vec": role_vec,
        })

    reg_list = sorted(reg_edges.values(), key=lambda e: (e["src"], e["tgt"], e["sign"]))
    drug_list = sorted(drug_edges.values(), key=lambda e: (e["src"], e["tgt"], e["sign"]))

    # Verify 0 missing headline actors
    present_names = {n["name"] for n in nodes}
    missing_headlines = sorted(HEADLINE_NAMES - present_names)
    print(
        f"[CellWire ETL] Core graph: {len(nodes)} nodes "
        f"({sum(1 for n in nodes if n['entity_type']=='drug')} drugs), "
        f"{len(reg_list)} REGULATES, {len(drug_list)} TARGETS, "
        f"{len(subunit_edges)} SUBUNIT_OF, {len(member_edges)} MEMBER_OF"
    )
    print(f"[CellWire ETL] Missing headline actors: {len(missing_headlines)} -> {missing_headlines}")

    # Deterministic parity digest
    digest_payload = json.dumps(
        {
            "nodes": [(n["id"], n["name"], n["compartment"]) for n in nodes],
            "regulates": [(e["src"], e["tgt"], e["sign"], e["score"], e["direct"]) for e in reg_list],
            "targets": [(e["src"], e["tgt"], e["sign"], e["score"]) for e in drug_list],
            "subunits": [(e["src"], e["tgt"]) for e in subunit_edges],
            "members": [(e["src"], e["tgt"]) for e in member_edges],
        },
        separators=(",", ":"),
    )
    parity_sha256 = hashlib.sha256(digest_payload.encode("utf-8")).hexdigest()

    # 5. Write native persistent single-file Relate store: data/cell.rl
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    WEB_DATA_DIR.mkdir(parents=True, exist_ok=True)
    rl_path = DATA_DIR / "cell.rl"
    total_expected_rels = len(reg_list) + len(drug_list) + len(subunit_edges) + len(member_edges)

    if not seed_only:
        import relate

        if rl_path.exists():
            rl_path.unlink()
        wal_path = DATA_DIR / "cell.rl.wal"
        if wal_path.exists():
            wal_path.unlink()

        print(f"[CellWire ETL] Building native Relate v1.6.0 store at {rl_path} ...")
        db = relate.connect(str(rl_path))

        # Indexes first
        db.execute("CREATE INDEX entity_id IF NOT EXISTS FOR (e:Entity) ON (e.id)")
        db.execute("CREATE INDEX entity_name IF NOT EXISTS FOR (e:Entity) ON (e.name)")
        db.execute("CREATE FULLTEXT INDEX entity_fts IF NOT EXISTS FOR (e:Entity) ON EACH [e.name, e.role_label, e.summary]")
        db.execute(
            "CREATE VECTOR INDEX entity_vec IF NOT EXISTS FOR (e:Entity) ON (e.role_vec) "
            "OPTIONS {indexConfig: {`vector.dimensions`: 8, `vector.similarity_function`: 'cosine'}}"
        )

        # Batch insert nodes by specific label
        label_map = {
            "protein": "Protein",
            "complex": "Complex",
            "proteinfamily": "Family",
            "smallmolecule": "SmallMolecule",
            "phenotype": "Phenotype",
            "drug": "Drug",
        }
        by_label: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for n in nodes:
            lbl = label_map.get(n["entity_type"], "Protein")
            by_label[lbl].append(n)

        for lbl, rows in by_label.items():
            for i in range(0, len(rows), 250):
                batch = rows[i : i + 250]
                db.execute(
                    f"UNWIND $rows AS r "
                    f"CREATE (:Entity:{lbl} {{"
                    f"id: r.id, name: r.name, role_label: r.role_label, entity_type: r.entity_type, "
                    f"drug_class: r.drug_class, compartment: r.compartment, compartments: r.compartments, "
                    f"x: r.x, y: r.y, in_deg: r.in_deg, out_deg: r.out_deg, is_headline: r.is_headline, "
                    f"pathways: r.pathways, summary: r.summary, role_vec: r.role_vec"
                    f"}})",
                    {"rows": batch},
                )

        # Batch insert REGULATES
        for i in range(0, len(reg_list), 400):
            db.execute(
                "UNWIND $rows AS r "
                "MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt}) "
                "CREATE (a)-[:REGULATES {"
                "sign: r.sign, effect: r.effect, mechanism: r.mechanism, timescale: r.timescale, "
                "residues: r.residues, direct: r.direct, summary_shortcut: r.summary_shortcut, "
                "ambiguous_sign: r.ambiguous_sign, score: r.score, pmids: r.pmids, "
                "assay_tax_id: r.assay_tax_id, sentence: r.sentence"
                "}]->(b)",
                {"rows": reg_list[i : i + 400]},
            )

        # Batch insert TARGETS
        for i in range(0, len(drug_list), 400):
            db.execute(
                "UNWIND $rows AS r "
                "MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt}) "
                "CREATE (a)-[:TARGETS {"
                "sign: r.sign, effect: r.effect, mechanism: r.mechanism, "
                "score: r.score, pmids: r.pmids, sentence: r.sentence"
                "}]->(b)",
                {"rows": drug_list[i : i + 400]},
            )

        # Batch insert SUBUNIT_OF & MEMBER_OF
        if subunit_edges:
            db.execute(
                "UNWIND $rows AS r "
                "MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt}) "
                "CREATE (a)-[:SUBUNIT_OF]->(b)",
                {"rows": subunit_edges},
            )
        if member_edges:
            db.execute(
                "UNWIND $rows AS r "
                "MATCH (a:Entity {id: r.src}), (b:Entity {id: r.tgt}) "
                "CREATE (a)-[:MEMBER_OF]->(b)",
                {"rows": member_edges},
            )

        # Verify live counts inside cell.rl
        n_cnt = list(db.execute("MATCH (n:Entity) RETURN count(n) AS c"))[0]["c"]
        r_cnt = list(db.execute("MATCH ()-[r]->() RETURN count(r) AS c"))[0]["c"]
        db.close()

        assert n_cnt == len(nodes), f"Node count mismatch: {n_cnt} != {len(nodes)}"
        assert r_cnt == total_expected_rels, f"Rel count mismatch: {r_cnt} != {total_expected_rels}"

    # 6. Export Browser WASM seed bundle + manifest
    manifest = {
        "project": "CellWire",
        "relate_version": "1.6.0",
        "source": "SIGNOR 4.0 (CC BY 4.0) + OmniPath UniProt_location",
        "built_at": datetime.now(timezone.utc).isoformat(),
        "counts": {
            "nodes": len(nodes),
            "drugs": sum(1 for n in nodes if n["entity_type"] == "drug"),
            "regulates": len(reg_list),
            "targets": len(drug_list),
            "subunit_of": len(subunit_edges),
            "member_of": len(member_edges),
            "total_relationships": total_expected_rels,
        },
        "missing_headlines": missing_headlines,
        "parity_sha256": parity_sha256,
        "cell_rl_bytes": rl_path.stat().st_size if rl_path.exists() else 0,
    }

    seed_obj = {
        "manifest": manifest,
        "nodes": nodes,
        "regulates": reg_list,
        "targets": drug_list,
        "subunits": subunit_edges,
        "members": member_edges,
    }
    seed_path = WEB_DATA_DIR / "cell_seed.json"
    seed_path.write_text(json.dumps(seed_obj, separators=(",", ":")), encoding="utf-8")
    (DATA_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    print(
        f"[CellWire ETL] SUCCESS!\n"
        f"  data/cell.rl:   {(rl_path.stat().st_size / 1024) if rl_path.exists() else 0:.1f} KB\n"
        f"  cell_seed.json: {seed_path.stat().st_size / 1024:.1f} KB ({len(nodes)} nodes, {total_expected_rels} rels)\n"
        f"  parity_sha256:  {parity_sha256[:16]}..."
    )


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache-dir", type=pathlib.Path, default=DEFAULT_CACHE)
    ap.add_argument("--seed-only", action="store_true")
    args = ap.parse_args()
    build(args.cache_dir, seed_only=args.seed_only)
