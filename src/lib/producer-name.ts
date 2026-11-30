export function normalize(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/&/g, " et ").replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\bst\b/g, "saint").replace(/\bste\b/g, "sainte").trim();
}

export const letterCount = (value: string) => normalize(value).replace(/[^\p{L}]/gu, "").length;
