# RefCheck

### Does your citation actually exist?

RefCheck is a lightweight browser based citation verification tool that helps researchers, students, reviewers, and editors quickly check whether references are real.

Simply upload a PDF, paste a list of references, or enter a DOI. RefCheck searches multiple scholarly databases in real time and tells you whether each citation can be verified.

The goal is simple.

Help people catch missing, hallucinated, or incorrect references before submitting or publishing a paper.

Everything runs inside your browser and no files are stored anywhere.

## Why I built this

AI writing tools have made academic writing much faster, but they have also introduced a new problem.

Hallucinated citations.

It is surprisingly easy for language models to generate references that look completely legitimate but do not actually exist.

Manually checking dozens or hundreds of citations is time consuming and frustrating.

RefCheck automates that process.

Instead of opening multiple websites and searching one paper at a time, you can verify an entire reference list in a single place.

## Features

✅ Upload a PDF and automatically extract references

✅ Paste references in multiple citation styles

✅ Verify citations using multiple scholarly databases

✅ See which details match, with a one-glance integrity overview

✅ Try a built-in example

✅ Flag retracted works that the databases mark

✅ See publication year and publisher charts

✅ Download a report card image

✅ Light and dark themes

✅ Detect potentially hallucinated references

✅ Support DOI and paper URL lookups

✅ Export reports as CSV or JSON

✅ Work entirely in the browser

✅ Require no account and no signup

## How it works

### Extract references

If you upload a PDF, PDF.js reads the document directly in your browser.

RefCheck locates the references section and separates individual citations.

### Search multiple databases

Each reference is searched against CrossRef, Semantic Scholar, and OpenAlex.

### Compare metadata

RefCheck compares the title, first author, publication year and DOI with the closest database record, and shows the comparison field by field.

### Generate a report

Each reference is marked as Verified, Needs review, Not found, or Couldn't check (the databases did not answer). A verdict is a lead to check, not proof.

## Privacy

Privacy was a priority from the beginning.

Your files are never uploaded to a server. Reference text is sent to CrossRef, Semantic Scholar and OpenAlex so it can be searched.

PDF processing happens entirely inside your browser.

No accounts are required.

No personal data is collected.

No documents are stored.

## Technologies used

HTML

CSS

Vanilla JavaScript

PDF.js

CrossRef API

Semantic Scholar API

OpenAlex API

No backend is required.

The project can be deployed directly on GitHub Pages.

## Who this is for

Researchers

Graduate students

PhD candidates

Peer reviewers

Journal editors

Conference organizers

Academic institutions

Anyone who wants to verify citations quickly


No installation is required.

## License

This project is available under the MIT License.
