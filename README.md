<div align="center">

<img src="assets/banner.svg" alt="RefCheck: does your citation actually exist?" width="100%">

<br>

**Catch missing, altered and hallucinated references before you submit.**
Check a whole bibliography in your browser, and see exactly *why* each reference passed or failed.

<br>

[![Open the app](https://img.shields.io/badge/Open%20the%20app-1B6B61?style=for-the-badge)](https://cvaskar.github.io/citationcheck.github.io/)
&nbsp;
![No backend](https://img.shields.io/badge/backend-none-2E8B57?style=for-the-badge)
&nbsp;
![No account](https://img.shields.io/badge/account-not%20needed-4EA8DE?style=for-the-badge)
&nbsp;
[![MIT](https://img.shields.io/badge/license-MIT-D39B2A?style=for-the-badge)](LICENSE)

<sub>Plain HTML, CSS and JavaScript · runs on GitHub Pages · free scholarly APIs</sub>

</div>

---

## At a glance

> Drop in a PDF, a `.bib` file or pasted references. RefCheck looks each one up in open scholarly databases and puts **your citation next to the database record**, field by field.

| | |
|:--|:--|
| **Evidence, not just a verdict** | Title, first author, year, DOI, co-authors, venue, volume and pages, each marked match or mismatch |
| **Citation galaxy** | An interactive network of your references, clustered by topic, with problem papers glowing red |
| **Retraction alerts** | Warns when the databases mark a work as retracted or under an expression of concern |
| **Fix suggestions** | A corrected reference and BibTeX entry to copy, built from database metadata |
| **Private by design** | PDFs are read in your browser and never uploaded |

---

## How a reference is judged

| Verdict | Meaning |
|:--|:--|
| **Verified** | A record matches on title, with no conflicting author or year |
| **Needs review** | Something is off: a partial title match, a different author or year, or a DOI that points to another paper |
| **Not found** | No matching record in the databases that answered |
| **Couldn't check** | The databases did not answer, so nothing was judged. Retry in a minute |

> [!IMPORTANT]
> A verdict is a lead to check, not proof. A paper missing from these databases is not necessarily fake, and a match does not prove a paper supports the claim it is cited for.

---

## How it works

```mermaid
flowchart LR
    A["PDF · .bib · pasted text · DOI"] --> B["Extract references<br/>(PDF.js, or OCR for scans)"]
    B --> C{"Look up by<br/>identifier and title"}
    C --> D["CrossRef"]
    C --> E["Semantic Scholar"]
    C --> F["OpenAlex"]
    D & E & F --> G{"Verified?"}
    G -- "no" --> H["DBLP · DataCite"]
    G -- "yes" --> I["Compare field by field"]
    H --> I
    I --> J["Verdict + evidence"]
    J --> K["Explore · Export"]
```

---

## Features

<details open>
<summary><b>Checking</b></summary>

<br>

| Feature | What it does |
|:--|:--|
| Many inputs | PDF (several at once), BibTeX, pasted references, DOI or paper URL |
| Scanned PDFs | Text recognition runs in the browser when a PDF has no text layer |
| Name-aware matching | Handles accents (Léost), particles (van der Berg), double surnames, family-name-first order, suffixes, organisations and non-Latin scripts |
| Extra sources | DBLP and DataCite are asked when the main three cannot verify a reference |
| Duplicates | Flags the same DOI or title listed twice |
| In-text citations | Finds references never cited and citation numbers missing from the list |
| Preprints | Points an arXiv reference to its published version when one exists |

</details>

<details open>
<summary><b>Exploring</b></summary>

<br>

| View | What you see |
|:--|:--|
| **Live scan** | Dots flow from each database to each reference as it is checked |
| **Citation galaxy** | Who cites whom within your list, clustered by topic. Drag stars, select one to open its result, save as an image |
| **Timeline** | Play the cited literature year by year |
| **Health profile** | Verified share, recency, venue variety, open access and self-citation |
| **World map** | Countries of the cited authors' institutions |
| **Missing papers** | Works several of your references cite that are not in your list |
| **PDF view** | Each reference highlighted on the original page, coloured by verdict |

</details>

<details open>
<summary><b>Acting on the results</b></summary>

<br>

| Feature | What it does |
|:--|:--|
| Suggested corrections | Formatted reference and BibTeX, one click to copy |
| Annotated BibTeX export | Adds missing DOI, journal, volume or pages to verified entries and comments on problems. Nothing you wrote is overwritten |
| Review how it is cited | Shows the citing sentences beside the abstract, with a copyable prompt. You judge the claim |
| On-device relevance score | Optional topic-similarity check using a small model in your browser. It cannot tell whether a paper supports a claim |
| Report card | Download a summary image |
| Exports | CSV, JSON and BibTeX |
| Free full text | Links to open-access copies when the databases know one |

</details>

<details>
<summary><b>Experience</b></summary>

<br>

Light and dark themes · installable as an app · opens offline (lookups still need internet) · works on phones · reduced-motion friendly

</details>

---

## Privacy

| | |
|:--|:--|
| **Stays in your browser** | The PDF itself, text recognition, the relevance model and all charts |
| **Sent to the databases** | Reference text and identifiers, to CrossRef, Semantic Scholar, OpenAlex, DBLP and DataCite, so they can be searched |
| **Downloaded when needed** | PDF.js, Tesseract.js, TopoJSON and the relevance model, from public CDNs, only when a feature uses them |
| **Never** | Accounts, tracking, or storage of your documents |

---

## Run it

**Online:** open the [live app](https://cvaskar.github.io/citationcheck.github.io/).

**Locally:**

```bash
git clone https://github.com/cvaskar/citationcheck.github.io.git
cd citationcheck.github.io
python3 -m http.server 8000   # then open http://localhost:8000
```

Opening `index.html` directly also works for checking. Installing as an app and the offline copy need a served `http://localhost` or `https` address. Keep the other files (`insights.js`, `sw.js`, `manifest.webmanifest`, the icons) next to `index.html`.

**Deploy your own:** fork the repo and turn on GitHub Pages. Before you do, set your own contact email in `CONTACT_EMAIL` inside `index.html`. It is sent to CrossRef and OpenAlex so they can reach you if your traffic causes problems.

---

## What is in the repo

| File | Purpose |
|:--|:--|
| `index.html` | The app: input, matching, verdicts, results |
| `insights.js` | Galaxy, live scan, timeline, health profile, map, missing papers, relevance, OCR, install |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | Offline copy and installable app |
| `assets/banner.svg` | The banner above |
| `.github/workflows/` | GitHub Pages deployment |

---

## Honest limits

- Databases miss things: very new papers, books, theses, reports and non-English work are often absent.
- PDF extraction is imperfect, especially with two-column layouts and scans. Check the extracted text when a result surprises you.
- Public APIs have rate limits, so a long list can be slow and some references may come back as **Couldn't check**.
- Author matching covers many name styles, but different romanisations of one name can still be flagged for review.

---

## Built on

[CrossRef](https://www.crossref.org/) · [Semantic Scholar](https://www.semanticscholar.org/) · [OpenAlex](https://openalex.org/) · [DBLP](https://dblp.org/) · [DataCite](https://datacite.org/) · [PDF.js](https://mozilla.github.io/pdf.js/) · [Tesseract.js](https://tesseract.projectnaptha.com/) · [Transformers.js](https://huggingface.co/docs/transformers.js) · [TopoJSON](https://github.com/topojson/topojson)

<div align="center">

<br>

**MIT licensed** · made for researchers, reviewers and editors who would rather check than hope

</div>
