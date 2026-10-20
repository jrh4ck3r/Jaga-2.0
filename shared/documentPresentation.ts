/** Presentation only. Never changes stored inputs, approval state or retained HTML. */
const internalBanner = /^(?:FINAL CONTENT(?:\s*[-\u2014]\s*PENDING EXECUTION AND LEGAL REVIEW)?|DRAFT\s*[-\u2014\u2022]\s*(?:PENDING LEGAL REVIEW|FOR REVIEW ONLY)|DRAF\s*[-\u2022]\s*UNTUK SEMAKAN SAHAJA|NOT FOR SIGNATURE|Internal Review|Template Preview|Developer Notes)\s*:?$/i;
export function customerDocumentText(value: unknown): string {
  return String(value ?? '').split('\n').filter(line => !internalBanner.test(line.trim()))
    .join('\n')
    .replace(/\s*\(?actual execution date, not the PDF preparation date\)?/gi, '')
    // Legacy titles and parenthetical separators retain their two sides. Authored
    // financial sentences use explicit punctuation in workforceDocuments instead.
    .replace(/\s*[\u2013\u2014]\s*/g, ' - ');
}

/** Retained snapshots are immutable: require a new version rather than rewrite them. */
export function assertCustomerDocumentText(text: string): void {
  if (/\u2014|actual execution date, not the PDF preparation date|FINAL CONTENT|DRAFT\s*[-\u2014\u2022]\s*(?:PENDING LEGAL REVIEW|FOR REVIEW ONLY)|NOT FOR SIGNATURE|Internal Review|Template Preview|Developer Notes/i.test(text.replace(/\s+/g, ' '))) {
    throw new Error('This document uses an earlier presentation. Save a new draft version before downloading a PDF.');
  }
}
