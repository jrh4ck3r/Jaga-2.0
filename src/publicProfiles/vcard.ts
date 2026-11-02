import { business, founder, founderUrl } from './content';

/** RFC 2426 text escaping; untrusted newlines can never introduce properties. */
export function escapeVCardText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
}

/** Fold UTF-8 lines at 75 octets without splitting a Unicode code point. */
export function foldVCardLine(line: string): string {
  const encoder = new TextEncoder();
  let result = '', bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) { result += '\r\n '; bytes = 1; }
    result += character;
    bytes += size;
  }
  return result;
}

export function createFounderVCard(): string {
  const text = escapeVCardText;
  return [
    'BEGIN:VCARD', 'VERSION:3.0',
    `N:${text(founder.familyName)};${text(founder.givenName)};;;`,
    `FN:${text(founder.name)}`, `ORG:${text(business.registeredName)}`,
    `TITLE:${text(founder.role)}`, `TEL;TYPE=WORK,VOICE:${business.phone}`,
    `EMAIL;TYPE=INTERNET,WORK:${business.email}`, `URL:${founderUrl}`,
    'END:VCARD',
  ].map(foldVCardLine).join('\r\n') + '\r\n';
}

export function downloadFounderVCard() {
  const url = URL.createObjectURL(new Blob([createFounderVCard()], { type: 'text/vcard;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url; link.download = 'Tharshann-Rao-JAGA.vcf';
  document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
