export function validateRegistration(login: string, password: string) {
  if (!/^[A-Za-z0-9_*.-]{3,15}$/.test(login.trim())) {
    return "Loqin 3-15 simvol olmalıdır (hərf, rəqəm, _ * . -)";
  }
  if (password.length < 6 || password.length > 20) {
    return "Parol 6-20 simvol olmalıdır";
  }
  return null;
}