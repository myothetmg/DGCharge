export function normalizeMyanmarPhone(input: string): string | null {
  let v = input.trim().replace(/[၀-၉]/g, d => String('၀၁၂၃၄၅၆၇၈၉'.indexOf(d))).replace(/[\s()-]/g, '');
  if (v.startsWith('+95')) v = v.slice(3);
  else if (v.startsWith('95')) v = v.slice(2);
  else if (v.startsWith('0')) v = v.slice(1);
  return /^9[0-9]{7,9}$/.test(v) ? `+95${v}` : null;
}
