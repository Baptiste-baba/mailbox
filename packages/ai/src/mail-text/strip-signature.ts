const SIGNATURE_SEPARATOR = /^--[ \t]?$/;
const MOBILE_FOOTER = /^\s*(Envoyé de mon iPhone|Sent from my iPhone|Envoyé depuis.*)\s*$/i;

export function stripSignature(text: string): string {
  const lines = text.split('\n');
  const separatorAt = lines.findIndex((line) => SIGNATURE_SEPARATOR.test(line));
  const bodyLines = separatorAt === -1 ? lines : lines.slice(0, separatorAt);
  while (bodyLines.length > 0 && bodyLines[bodyLines.length - 1]?.trim() === '') bodyLines.pop();
  const last = bodyLines.at(-1);
  if (last !== undefined && MOBILE_FOOTER.test(last)) bodyLines.pop();
  return bodyLines.join('\n');
}
