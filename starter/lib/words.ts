/** The guest page's own words. A rental's words come from its file. */
import type { Lang } from "./time.ts";

const en = {
  welcome: (n: string | null) => (n ? `Welcome, ${n}` : "Welcome"),
  doorCode: "Door code",
  works: (from: string, to: string) => `Works ${from} to ${to}.`,
  codeLater: (at: string) => `Your door code shows here ${at}.`,
  codeHost: "Your host will send you the way in.",
  wifi: "Wi-Fi", network: "Network", password: "Password",
  wifiLater: (at: string) => `The password shows here ${at}.`,
  copy: "Copy", copied: "Copied", notCopied: "Press and hold to copy",
  times: "Check-in and checkout", checkIn: "Check-in", checkOut: "Checkout",
  toGo: (n: number) => (n === 1 ? "You arrive tomorrow" : `${n} days until you arrive`),
  arriveToday: "You arrive today",
  night: (n: number, of: number) => (n === of ? "Last night" : `Night ${n} of ${of}`),
  leaveToday: "Checkout is today", before: "Before you leave", over: "This stay is over. Thank you for visiting!",
  rules: "House rules", guide: "How things work", textHost: "Text the host",
};
const es: typeof en = {
  welcome: (n) => (n ? `Te damos la bienvenida, ${n}` : "Te damos la bienvenida"),
  doorCode: "Código de la puerta",
  works: (from, to) => `Funciona del ${from} al ${to}`.replace(/\.?$/, "."),
  codeLater: (at) => `El código aparece aquí el ${at}`.replace(/\.?$/, "."),
  codeHost: "Tu anfitrión te dirá cómo entrar.",
  wifi: "Wi-Fi", network: "Red", password: "Contraseña",
  wifiLater: (at) => `La contraseña aparece aquí el ${at}`.replace(/\.?$/, "."),
  copy: "Copiar", copied: "Copiado", notCopied: "Mantén presionado para copiar",
  times: "Entrada y salida", checkIn: "Entrada", checkOut: "Salida",
  toGo: (n) => (n === 1 ? "Llegas mañana" : `Faltan ${n} días para tu llegada`),
  arriveToday: "Llegas hoy",
  night: (n, of) => (n === of ? "Última noche" : `Noche ${n} de ${of}`),
  leaveToday: "La salida es hoy", before: "Antes de irte", over: "Esta estadía terminó. ¡Gracias por tu visita!",
  rules: "Reglas de la casa", guide: "Cómo funciona todo", textHost: "Escribir al anfitrión",
};
export const WORDS: Record<Lang, typeof en> = { en, es };
