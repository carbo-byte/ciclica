# Ciclica

Diario del ciclo pensato per chi usa l'**anello vaginale** (NuvaRing e simili). È una web app installabile (PWA): funziona offline e salva i dati **solo sul telefono**.

## Cosa fa
- **Anello al centro**: giorno X di 21, data e ora in cui toglierlo, settimana di pausa con la data del nuovo anello. C'è anche lo schema continuo (anello nuovo subito, senza pausa).
- **"L'anello è uscito"**: cronometro con il limite di 3 ore indicato nel foglietto italiano e avvisi se lo superi.
- **Avvisi di sicurezza** dal foglietto: anello dentro oltre 21 o 28 giorni, pausa più lunga di 7 giorni.
- **Previsione del sanguinamento da sospensione**, calcolata dalla data di rimozione e affinata sullo storico personale. Con l'anello non c'è una "finestra fertile" da prevedere, quindi non la mostra.
- **Diario del giorno**: sanguinamento (spotting, leggero, medio, abbondante), 20 sintomi (tra cui fastidio anello, secchezza, irritazione) più quelli personalizzati, umore, dolore da 0 a 10, antidolorifici, rapporti, note.
- **Calendario** con giorni con l'anello, inserimenti e rimozioni, sanguinamenti e previsioni. Si possono inserire anche dati passati.
- **Analisi**: puntualità, quanti giorni dopo la rimozione arriva il sanguinamento e quanto dura, spotting con l'anello inserito, sintomi per settimana dell'anello o per la pausa.
- **Report per il medico**, stampabile o salvabile come PDF.
- **Promemoria**: un file `.ics` per il Calendario di iPhone, con un avviso all'ora giusta e uno un'ora prima.
- Contatore degli anelli rimasti nella confezione, blocco con PIN, backup e ripristino in JSON, esportazione CSV, tema chiaro e scuro.
- Altri metodi: "nessuno" (ciclo naturale con previsioni) o "altro ormonale" (solo diario).

## Struttura
Codice statico, senza dipendenze né build:
tutti i file nella stessa cartella (moduli ES, `sw.js` per l'offline, `manifest.webmanifest`, icone PNG).

Per provarla in locale:
```bash
python3 -m http.server 8765
```

## Pubblicazione
Per l'installazione su iPhone serve un indirizzo **HTTPS**. Basta un hosting statico gratuito (GitHub Pages, Netlify, Cloudflare Pages) a cui caricare questa cartella così com'è. Il sito non contiene dati personali: quelli restano nel telefono.

Dopo ogni modifica, cambia `VERSION` in `sw.js` (es. `ciclica-v2`), così i telefoni scaricano la nuova versione.

## Installazione su iPhone
Safari → apri l'indirizzo → Condividi → **Aggiungi alla schermata Home** → apri Ciclica dall'icona.
