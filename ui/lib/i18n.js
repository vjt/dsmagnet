// English, and Italian when the browser asks for it.

export const STRINGS = {
  en: {
    account: "Account",
    password: "Password",
    otp: "2-step code (if enabled)",
    ratio: "ratio {ratio}",
    login: "Log in",
    logout: "Log out",
    paste: "Paste from clipboard",
    folder: "Folder",
    choose: "Choose…",
    use_folder: "Use this folder",
    shares: "Shared folders",
    cancel: "Cancel",
    add: "Add",
    added: "Added.",
    not_url: "Not a magnet or URL.",
    no_tasks: "No downloads.",
    pause: "Pause",
    resume: "Resume",
    delete: "Delete",
    remove: "Remove",
    confirm_remove: "Remove “{title}” from the list? The files stay.",
    clear_done: "Clear done ({n})",
    confirm_clear: "Remove {n} finished downloads from the list? The files stay.",
    confirm_delete: "Delete “{title}”?",
    session_expired: "Session expired, log in again.",
    otp_needed: "Enter the 2-step verification code.",
    network_error: "Cannot reach DSM.",
    "error.code": "Error {code}",
    "status.waiting": "waiting",
    "status.downloading": "downloading",
    "status.paused": "paused",
    "status.finishing": "finishing",
    "status.finished": "done",
    "status.hash_checking": "checking",
    "status.preseeding": "preseeding",
    "status.seeding": "seeding",
    "status.seeding_pct": "seeding {pct}%",
    "status.filehosting_waiting": "waiting for host",
    "status.extracting": "extracting",
    "status.error": "error {code}",
    "status.unknown": "status {code}",
    "login.err.105": "No permission.",
    "login.err.400": "Wrong account or password.",
    "login.err.401": "Account disabled.",
    "login.err.402": "Permission denied.",
    "login.err.404": "Wrong 2-step code.",
    "login.err.406": "Set up 2-step verification in DSM first.",
    "login.err.407": "This IP address is blocked.",
    "task.err.105": "No permission.",
    "task.err.401": "Number of download tasks has reached the maximum limit.",
    "task.err.402": "You are not authorized to access this folder.",
    "task.err.403": "Destination folder does not exist.",
    "task.err.521": "Failed to finish the requested operation.",
    "task.err.522": "No writeable shared folder found.",
    "task.err.523": "Quota reached.",
    "task.err.543": "Temporary download location no longer exists.",
    "task.err.544": "Download not found.",
    "task.err.545": "Only available during the download schedule.",
    "task.err.1900": "Download Station does not accept this URL.",
    "task.err.1902": "The link cannot be added.",
    "task.err.1908": "Download Station's download service is disabled.",
    "task.err.1914": "The folder's file system does not allow files over 4 GB.",
    "task.err.1915": "Already in the download queue.",
    "task.err.1916": "Already in the destination folder.",
    "task.err.1917": "Choose a destination folder first.",
  },
  it: {
    account: "Account",
    password: "Password",
    otp: "Codice di verifica (se attivo)",
    ratio: "rapporto {ratio}",
    login: "Accedi",
    logout: "Esci",
    paste: "Incolla dagli appunti",
    folder: "Cartella",
    choose: "Scegli…",
    use_folder: "Usa questa cartella",
    shares: "Cartelle condivise",
    cancel: "Annulla",
    add: "Aggiungi",
    added: "Aggiunto.",
    not_url: "Non è un magnet né un URL.",
    no_tasks: "Nessun download.",
    pause: "Pausa",
    resume: "Riprendi",
    delete: "Elimina",
    remove: "Togli",
    confirm_remove: "Togliere “{title}” dalla lista? I file restano.",
    clear_done: "Togli completati ({n})",
    confirm_clear: "Togliere {n} download completati dalla lista? I file restano.",
    confirm_delete: "Eliminare “{title}”?",
    session_expired: "Sessione scaduta, accedi di nuovo.",
    otp_needed: "Inserisci il codice di verifica in due passaggi.",
    network_error: "DSM non risponde.",
    "error.code": "Errore {code}",
    "status.waiting": "in attesa",
    "status.downloading": "in download",
    "status.paused": "in pausa",
    "status.finishing": "in chiusura",
    "status.finished": "completato",
    "status.hash_checking": "verifica",
    "status.preseeding": "pre-seeding",
    "status.seeding": "in seed",
    "status.seeding_pct": "in seed {pct}%",
    "status.filehosting_waiting": "in attesa dell'host",
    "status.extracting": "estrazione",
    "status.error": "errore {code}",
    "status.unknown": "stato {code}",
    "login.err.105": "Permesso negato.",
    "login.err.400": "Account o password errati.",
    "login.err.401": "Account disattivato.",
    "login.err.402": "Permesso negato.",
    "login.err.404": "Codice di verifica errato.",
    "login.err.406": "Prima attiva la verifica in due passaggi in DSM.",
    "login.err.407": "Questo indirizzo IP è bloccato.",
    "task.err.105": "Permesso negato.",
    "task.err.401": "Raggiunto il numero massimo di download.",
    "task.err.402": "Non hai accesso a questa cartella.",
    "task.err.403": "La cartella di destinazione non esiste.",
    "task.err.521": "Operazione non riuscita.",
    "task.err.522": "Nessuna cartella condivisa scrivibile.",
    "task.err.523": "Quota esaurita.",
    "task.err.543": "La cartella temporanea dei download non esiste più.",
    "task.err.544": "Download non trovato.",
    "task.err.545": "Disponibile solo negli orari di download programmati.",
    "task.err.1900": "Download Station non accetta questo URL.",
    "task.err.1902": "Il link non può essere aggiunto.",
    "task.err.1908": "Il servizio di download di Download Station è spento.",
    "task.err.1914": "Il file system della cartella non accetta file oltre 4 GB.",
    "task.err.1915": "Già nella coda dei download.",
    "task.err.1916": "Già nella cartella di destinazione.",
    "task.err.1917": "Scegli prima una cartella di destinazione.",
  },
};

let lang = "en";

export function setLang(next) {
  lang = Object.hasOwn(STRINGS, next) ? next : "en";
}

/** "it" when the first of the browser's languages that we have is Italian, else "en". */
export function pickLang(languages) {
  for (const l of languages) {
    const base = String(l).toLowerCase().split("-")[0];
    if (Object.hasOwn(STRINGS, base)) return base;
  }
  return "en";
}

export function t(key, vars = {}) {
  const s = STRINGS[lang][key] ?? STRINGS.en[key];
  if (s === undefined) return key;
  return s.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
}

/** "Error N", plus a readable message when the code is known; `context` is "login" or "task". */
export function errorMessage(context, code) {
  const head = t("error.code", { code });
  const key = `${context}.err.${code}`;
  return Object.hasOwn(STRINGS[lang], key) ? `${head}: ${t(key)}` : head;
}
