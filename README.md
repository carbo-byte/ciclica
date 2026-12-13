# Ciclica

Diario del ciclo pensato per chi usa l'**anello vaginale** (NuvaRing e simili). È una web app installabile (PWA): funziona offline e salva i dati **solo sul telefono**.

## Cosa fa
- **Tutti i metodi**: anello, pillola (21/7, 24/4, senza pausa), cerotto, iniezione, impianto, spirale ormonale o al rame, nessun metodo.
- **Calendario come centro**: tocchi un giorno e registri cosa è successo (passato) o pianifichi cosa farai (futuro, con ora). Ogni evento pianificato può avere il suo avviso nel Calendario di iPhone. Le previsioni partono dagli eventi pianificati; quelli passati vanno confermati.
- **Promemoria** nel Calendario di iPhone (file .ics), proposti dopo ogni registrazione: togli/inserisci, pillola giornaliera, ciclo previsto (avviso la sera prima).
- **Previsione del ciclo**:
  - metodi con pausa (anello, cerotto, pillola): sanguinamento da sospensione = rimozione o inizio pausa + mediana personale dei giorni di ritardo;
  - altri metodi: algoritmo ispirato a freeperiod, cioè mediana degli ultimi 6 cicli validi (15–90 giorni), fascia di incertezza da MAD × 1,5, giorni "probabili" e "possibili" calcolati con una distribuzione normale; se la variabilità supera ±7 giorni segnala cicli irregolari.
- Diario (sanguinamento, sintomi, umore, dolore, farmaci, rapporti, note), analisi, report per il medico, PIN, backup/ripristino, CSV.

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
