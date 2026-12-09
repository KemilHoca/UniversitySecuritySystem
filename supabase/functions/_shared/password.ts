// Parola politikası (Supabase Auth ayarıyla aynı): en az 10 karakter,
// küçük harf, büyük harf ve rakam.
export function passwordPolicyError(password: string): string | null {
  if (typeof password !== "string" || password.length < 10) return "Parola en az 10 karakter olmalıdır.";
  if (password.length > 72) return "Parola en fazla 72 karakter olabilir.";
  if (!/[a-z]/.test(password)) return "Parola en az bir küçük harf içermelidir.";
  if (!/[A-Z]/.test(password)) return "Parola en az bir büyük harf içermelidir.";
  if (!/[0-9]/.test(password)) return "Parola en az bir rakam içermelidir.";
  return null;
}

/** Politikaya uyan rastgele geçici parola (yalnızca bir kez gösterilir, saklanmaz). */
export function generatePassword(length = 14): string {
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const all = lower + upper + digits;
  const pick = (set: string) => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
  const chars = [pick(lower), pick(upper), pick(digits)];
  while (chars.length < length) chars.push(pick(all));
  // Fisher–Yates karıştırma
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
