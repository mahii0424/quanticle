/**
 * Standard genetic code: DNA/RNA codon → amino acid mapping.
 * Codons are in RNA format (U instead of T).
 */
export const CODON_MAP: Record<string, string> = {
  AUG: "M (Met)", UUU: "F (Phe)", UUC: "F (Phe)", UUA: "L (Leu)", UUG: "L (Leu)",
  UCU: "S (Ser)", UCC: "S (Ser)", UCA: "S (Ser)", UCG: "S (Ser)",
  UAU: "Y (Tyr)", UAC: "Y (Tyr)", UAA: "STOP", UAG: "STOP", UGA: "STOP",
  UGU: "C (Cys)", UGC: "C (Cys)", UGG: "W (Trp)", CUU: "L (Leu)",
  CUC: "L (Leu)", CUA: "L (Leu)", CUG: "L (Leu)", CCU: "P (Pro)",
  CCC: "P (Pro)", CCA: "P (Pro)", CCG: "P (Pro)", CAU: "H (His)",
  CAC: "H (His)", CAA: "Q (Gln)", CAG: "Q (Gln)", CGU: "R (Arg)",
  CGC: "R (Arg)", CGA: "R (Arg)", CGG: "R (Arg)", AUU: "I (Ile)",
  AUC: "I (Ile)", AUA: "I (Ile)", ACU: "T (Thr)", ACC: "T (Thr)",
  ACA: "T (Thr)", ACG: "T (Thr)", AAU: "N (Asn)", AAC: "N (Asn)",
  AAA: "K (Lys)", AAG: "K (Lys)", AGU: "S (Ser)", AGC: "S (Ser)",
  AGA: "R (Arg)", AGG: "R (Arg)", GUU: "V (Val)", GUC: "V (Val)",
  GUA: "V (Val)", GUG: "V (Val)", GCU: "A (Ala)", GCC: "A (Ala)",
  GCA: "A (Ala)", GCG: "A (Ala)", GAU: "D (Asp)", GAC: "D (Asp)",
  GAA: "E (Glu)", GAG: "E (Glu)", GGU: "G (Gly)", GGC: "G (Gly)",
  GGA: "G (Gly)", GGG: "G (Gly)"
};

/**
 * Convert a DNA string to RNA by replacing T→U.
 * Strips non-ATCGN characters.
 */
export function dnaToRna(dna: string): string {
  return dna.toUpperCase().replace(/[^ATCGN]/g, "").replace(/T/g, "U");
}

/**
 * Translate an RNA string to an amino acid sequence using the standard genetic code.
 * Returns an array of { codon, aminoAcid, position } objects. STOP codons have aminoAcid "STOP".
 */
export function translateRna(rna: string): Array<{ codon: string; aminoAcid: string; position: number }> {
  const results: Array<{ codon: string; aminoAcid: string; position: number }> = [];
  for (let i = 0; i + 3 <= rna.length; i += 3) {
    const codon = rna.substring(i, i + 3);
    if (codon.includes("N") || codon.includes("?")) {
      results.push({ codon, aminoAcid: "X (Any)", position: i });
    } else {
      results.push({ codon, aminoAcid: CODON_MAP[codon] || "X (Unknown)", position: i });
    }
  }
  return results;
}

/**
 * Convenience: DNA → RNA → protein sequence in one call.
 */
export function translateDna(dna: string): Array<{ codon: string; aminoAcid: string; position: number }> {
  const rna = dnaToRna(dna);
  return translateRna(rna);
}

/**
 * Get the single-letter amino acid from a full codon entry like "M (Met)".
 */
export function oneLetterAA(full: string): string {
  return full.charAt(0);
}

/**
 * Returns whether an amino acid type is hydrophobic, charged, or polar.
 */
export function getAminoAcidCategory(aa: string): "hydrophobic" | "charged" | "polar" | "other" {
  const letter = oneLetterAA(aa);
  const hydrophobic = ["A", "V", "L", "I", "P", "F", "W", "M", "G"];
  const charged = ["R", "H", "K", "D", "E"];
  const polar = ["S", "T", "C", "Y", "N", "Q"];
  if (hydrophobic.includes(letter)) return "hydrophobic";
  if (charged.includes(letter)) return "charged";
  if (polar.includes(letter)) return "polar";
  return "other";
}
