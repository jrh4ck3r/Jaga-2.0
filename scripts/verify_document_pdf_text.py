"""Fail closed on unextractable PDFs, em dashes and internal presentation labels.

Native-print PDFs have selectable text. Raster exports additionally require the
DOM guard in corporatePdfExport; an empty extraction is never counted as a pass.
"""
import re
import sys
from pathlib import Path
from pypdf import PdfReader

FORBIDDEN = re.compile(
    r"\u2014|actual execution date, not the PDF preparation date|FINAL CONTENT|"
    r"DRAFT\s*[-\u2014\u2022]\s*(?:PENDING LEGAL REVIEW|FOR REVIEW ONLY)|"
    r"NOT FOR SIGNATURE|Internal Review|Template Preview|Developer Notes", re.I)


def verify(path):
    reader = PdfReader(path)
    for number, page in enumerate(reader.pages, 1):
        text = page.extract_text() or ''
        if not text.strip():
            raise ValueError(f'{path.name}: page {number} has no extractable text')
        match = FORBIDDEN.search(re.sub(r'\s+', ' ', text))
        if match:
            raise ValueError(f'{path.name}: page {number}: prohibited text {match.group()!r}')
    if FORBIDDEN.search(str(reader.metadata)):
        raise ValueError(f'{path.name}: prohibited PDF metadata')
    print(f'PASS {path.name}: {len(reader.pages)} pages, extracted text and metadata')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        raise SystemExit('Usage: verify_document_pdf_text.py PDF [PDF ...]')
    for argument in sys.argv[1:]:
        verify(Path(argument))
