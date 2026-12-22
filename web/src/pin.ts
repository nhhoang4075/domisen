const APP_PIN = /^\d{4,12}$/;

export function pinProblem(next: string, again: string): string | undefined {
  if (next && !APP_PIN.test(next)) return "PIN mới phải gồm 4 đến 12 chữ số";
  if (again && next !== again) return "Hai lần nhập PIN mới chưa giống nhau";
  return undefined;
}
