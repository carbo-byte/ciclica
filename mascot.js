// Luna, la mascotte di Ciclica: un pipistrello-gatto con la luna in fronte.
// Regole (da Duolingo, Finch, Headspace e dalle linee guida sul tono):
// - una sola apparizione per schermata, piccola, mai davanti a un'azione;
// - reagisce allo stato reale, non giudica e non fa sensi di colpa;
// - le frasi cambiano ogni giorno (non a ogni apertura) per non stancare;
// - sugli avvisi medici seri si fa da parte: il testo resta serio e senza faccine;
// - si può spegnere da Altro.
import { h } from './ui.js';

export const NAME = 'Luna';
export const MOODS = ['felice', 'sorpresa', 'triste', 'arrabbiata'];
export const isOn = (st) => st.settings.mascot !== false;

export function img(mood = 'felice', cls = '') {
  return h('img', { src: `mascot/${mood}.webp`, alt: '', class: `luna ${cls}`.trim(), width: 480, height: 480, decoding: 'async', draggable: 'false' });
}

// Frasi per situazione. {x} viene sostituito dai dati del momento.
const LINES = {
  welcome: ['felice', ['Piacere, sono Luna! Registra il tuo metodo e ci penso io a ricordarti tutto.']],
  ok: ['felice', ['Tutto in regola. Io intanto tengo il conto dei giorni.', 'Giornata tranquilla. Se ti va, segna come ti senti.', 'Niente da fare oggi. Me ne sto qui a fare la guardia alla luna.', 'Tutto sotto controllo. Bella sensazione, vero?']],
  logged: ['felice', ['Diario di oggi fatto. Ai conti penso io.', 'Segnato tutto. Più dati, previsioni migliori.']],
  dueToday: ['felice', ['Oggi alle {time}: {action}. Te lo ricordo io.', 'Appuntamento di oggi: {action} alle {time}.']],
  dueSoon: ['felice', ['Domani alle {time}: {action}.']],
  pause: ['felice', ['Settimana di pausa. Il sanguinamento di solito arriva dopo 2–3 giorni.', 'Pausa: goditi questi giorni, al rientro ci penso io.']],
  periodSoon: ['sorpresa', ['Il ciclo potrebbe arrivare {when}. Tieni un assorbente in borsa.', 'Ci siamo quasi: ciclo previsto {when}.']],
  periodDay1: ['sorpresa', ['Ciclo arrivato! Segna com\'è oggi, al resto penso io.']],
  period: ['felice', ['Giorno {day} del ciclo. Acqua, calma e qualcosa di caldo.', 'Giorno {day}. Prenditi il tempo che ti serve.']],
  periodPain: ['triste', ['Giornata pesante, lo so. Se il dolore non passa con gli antidolorifici, senti il medico.']],
  late: ['sorpresa', ['Il ciclo è in ritardo. Niente panico: qui sotto trovi cosa sapere.']],
  confirm: ['triste', ['Mi sa che un promemoria è passato senza conferma. L\'hai fatto?']],
  overdue: ['arrabbiata', ['Ehi, era l\'ora di {action}! Fallo appena puoi.']],
  outOver: ['arrabbiata', ['L\'anello è fuori da troppo tempo! Leggi qui sotto cosa fare.']],
  pillLate: ['arrabbiata', ['La pillola di oggi manca all\'appello! Qui sotto trovi cosa fare.']],
};

// Indice del giorno: la frase cambia una volta al giorno
const dayIndex = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5);

export function line(key, vars = {}, offset = 0) {
  const [mood, list] = LINES[key] || LINES.ok;
  const t = list[(dayIndex() + offset) % list.length];
  return { mood, text: t.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? ''), count: list.length };
}

// Fumetto con Luna: tocca per la frase successiva (piccolo rimbalzo)
export function greeter(key, vars) {
  let off = 0;
  const l = line(key, vars);
  const pic = img(l.mood, 'luna-hero');
  const text = h('p', { class: 'bubble-t' }, l.text);
  const bubble = h('div', { class: 'bubble', role: 'status' }, text);
  const btn = h('button', { class: 'luna-btn', 'aria-label': `${NAME}: ${l.text}`, onclick: () => {
    off++;
    const n = line(key, vars, off);
    text.textContent = n.text;
    btn.setAttribute('aria-label', `${NAME}: ${n.text}`);
    pic.classList.remove('hop'); void pic.offsetWidth; pic.classList.add('hop');
  } }, pic);
  return { pic: btn, bubble, mood: l.mood };
}
