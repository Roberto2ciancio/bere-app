# Bere sul Play Store: materiale pronto

Tutto quello che serve per compilare la Play Console, da copiare e incollare. Le immagini sono in questa cartella.
Le parti segnate **[TU]** le può decidere o fare solo Roberto.

## Scheda dello store (italiano)

**Nome dell'app** (max 30): `Bere: bevi acqua con Glu`

**Descrizione breve** (max 80):
`Promemoria per bere acqua con Glu: serie, livelli e sfide con amici e gruppi.`

**Descrizione completa** (max 4000):

```
Bere ti ricorda di bere acqua durante la giornata, con Glu: una goccia che si riempie mentre bevi, si fa assetata se ti dimentichi e mette la corona quando tieni la serie.

PROMEMORIA CHE TI CAPISCONO
• Scegli ogni quanto e in quali ore: Bere ti avvisa anche ad app chiusa.
• Dalla notifica segni «Bevuto» o rimandi di 15 minuti, senza aprire l'app.
• Gli orari imparano dalle tue abitudini; in vacanza metti in pausa.

UN OBIETTIVO GIUSTO PER TE
• L'obiettivo si calcola dal tuo peso e sale nei giorni caldi o quando fai allenamento.
• Caffè, tè e altre bevande contano per quello che idratano davvero, e tieni d'occhio la caffeina.

MOTIVAZIONE
• Serie di giorni a obiettivo, con il salva-serie per le giornate storte.
• Livelli da Goccia a Oceano e nuovi Glu da sbloccare: Menta, Limone, Fragola, Cocco e Notte.
• Lo storico di 7 e 30 giorni e l'immagine della settimana da condividere.

CON GLI AMICI
• Aggiungi gli amici con un codice o crea gruppi privati per famiglia, ufficio o squadra.
• Classifica della settimana, reazioni, sproni e sfide 1 contro 1.
• Solo i tuoi amici e chi è nei tuoi gruppi vede il tuo nome. Puoi bloccare o segnalare chiunque.

RISPETTA LA TUA PRIVACY
• Niente pubblicità e niente strumenti di tracciamento.
• Puoi scaricare i tuoi dati ed eliminare il profilo quando vuoi, dall'app.

Bere è un aiuto per ricordarti di bere, non un dispositivo medico: per esigenze di salute particolari chiedi al tuo medico.
```

**Categoria**: Salute e fitness. **Tag** suggeriti: Salute, Fitness, Abitudini.
**Contatti**: email **[TU]** (meglio una del dominio, es. `ciao@<dominio>`), sito `https://<dominio>/` (per ora
`https://roberto2ciancio.github.io/bere-app/`).
**Privacy**: `https://<dominio>/privacy.html` (per ora `https://roberto2ciancio.github.io/bere-app/privacy.html`).

### Immagini

| File | Uso |
|---|---|
| `icona-512.png` | Icona dell'app (512×512, PNG 32 bit) |
| `grafica-1024x500.png` | Grafica in primo piano |
| `screenshot-1-oggi.png` … `screenshot-4-tema-scuro.png` | Screenshot del telefono (1082×1922, 9:16), dati finti |

Gli screenshot si rifanno con `.superpowers/sdd/store/store.spec.ts` (Playwright sull'app di prova).

## Contenuti dell'app (Play Console › Policy › Contenuti dell'app)

- **Norme sulla privacy**: URL qui sopra.
- **Annunci**: l'app **non** contiene annunci.
- **Accesso all'app**: tutte o alcune funzioni richiedono l'accesso → istruzioni per i revisori (sotto).
- **Classificazione dei contenuti (IARC)**: categoria «Tutte le altre app» / «Social o comunicazione: no» —
  violenza, sesso, linguaggio volgare, droghe, gioco d'azzardo: **no**. Interazione tra utenti: **sì** (nome, foto,
  reazioni tra amici e gruppi privati; nessuna chat libera). Condivisione della posizione con altri utenti: **no**.
  Acquisti digitali: **no**. Atteso: PEGI 3 / Per tutti, con nota «Interazione tra utenti».
- **Pubblico di destinazione**: 13–15, 16–17, 18+ (l'app chiede 14 anni o più all'iscrizione). Non rivolta ai
  bambini; nessun elemento che attragga i bambini sotto i 13 anni.
- **App per la salute**: funzioni di benessere (monitoraggio dell'acqua e delle abitudini), **non** app medica,
  nessun dispositivo medico, nessun uso di Health Connect.
- **App per notizie / governo / prestiti / VPN / COVID**: no.
- **ID pubblicità**: l'app non usa l'ID pubblicità.
- **Funzioni finanziarie**: nessuna.

## Sicurezza dei dati (Data safety)

Risposte generali: raccoglie dati **sì**; li condivide con terze parti **no** (Supabase, il servizio push del telefono
e Open-Meteo trattano i dati per conto di Bere: sono fornitori, non «condivisione»); dati cifrati in transito **sì**
(HTTPS); l'utente può chiedere l'eliminazione **sì** (dall'app e da `cancella-account.html`).

| Tipo di dato (categoria Google) | Raccolto | Obbligatorio? | Perché |
|---|---|---|---|
| Informazioni personali › Nome | sì | obbligatorio | Funzionalità dell'app (nome in classifica) |
| Informazioni personali › Indirizzo email | sì | obbligatorio | Gestione dell'account |
| Salute e fitness › Informazioni sulla salute (acqua, caffeina, peso per l'obiettivo) | sì | obbligatorio | Funzionalità dell'app |
| Salute e fitness › Informazioni sull'attività fisica («Ho fatto allenamento») | sì | facoltativo | Funzionalità dell'app |
| Posizione › Posizione approssimativa (città o ~10 km, per il meteo) | sì | facoltativo | Funzionalità dell'app |
| Foto e video › Foto (foto profilo e sfondo) | sì | facoltativo | Funzionalità dell'app, personalizzazione |
| Messaggi › Altri contenuti generati dagli utenti (suggerimenti e segnalazioni) | sì | facoltativo | Assistenza, sicurezza |
| Attività nell'app › Interazioni (reazioni, sproni, sfide) | sì | facoltativo | Funzionalità dell'app |
| ID dispositivo o altri ID (iscrizione alle notifiche push) | sì | facoltativo | Funzionalità dell'app (promemoria) |
| Info e prestazioni dell'app › Log degli arresti anomali | sì | obbligatorio | Analisi, per correggere errori |

Nessun dato è raccolto per pubblicità o marketing; nessun dato è venduto. La data di nascita serve solo a controllare
l'età all'iscrizione e **non** viene salvata.

## Istruzioni per i revisori (Accesso all'app)

**[TU]** crea un profilo di prova nell'app vera (es. con un indirizzo `+review` della tua email) e scrivi qui le
credenziali solo nella Play Console, non nel repository.

```
Bere si usa dopo l'accesso. Profilo di prova: email e password indicate qui sotto.
Per vedere le funzioni sociali (Classifica, reazioni, sfide, blocco): il profilo di prova è già amico di un secondo
profilo di prova. In Classifica, il pulsante ⋯ accanto a una persona apre «Blocca» e «Segnala».
Le persone bloccate si sbloccano in Profilo › Account e privacy › Privacy.
L'eliminazione del profilo è in Profilo › Account e privacy › Elimina profilo.
L'app è disponibile solo in italiano.
```

## Test chiuso: messaggio per trovare i tester

Servono almeno 12 tester iscritti per 14 giorni di fila: invitane 20. Crea un Gruppo Google (es. `bere-tester`),
mettilo come elenco dei tester del test chiuso e manda questo messaggio:

```
Ciao! Sto pubblicando Bere, la mia app per ricordarsi di bere acqua (con Glu, la goccia 💧), sul Play Store.
Google chiede che almeno 12 persone la provino per 2 settimane prima dell'uscita: mi dai una mano?
1. Entra in questo gruppo con il tuo account Google: <link del Gruppo Google>
2. Apri questo link dal telefono Android e tocca «Diventa tester»: <link di partecipazione al test>
3. Installa Bere dal Play Store e tienila installata per almeno 14 giorni (basta aprirla ogni tanto).
Se trovi qualcosa che non va, scrivimelo o usa Profilo › Aiuto e suggerimenti. Grazie! 🙏
```

## Cambio di dominio (da fare prima del test chiuso)

Quando c'è il dominio **[TU: compralo e dimmi il nome]**, il cambio tocca questi punti, da fare in un solo commit:

1. `vite.config.ts`: `base` da `/bere-app/` a `/` (e `/dev/` per l'app di prova); `public/CNAME` con il dominio.
2. `public/.well-known/assetlinks.json` (oggi è nel sito `roberto2ciancio.github.io`, alla radice), con l'impronta della
   chiave attuale **e** quella di Play App Signing.
3. `android/twa-manifest.json`: `host`, `startUrl`, `iconUrl`, scorciatoie, `webManifestUrl`; `appVersionCode` 4.
4. Workflow, `playwright.config.ts`, `src/share/drawWeekCard.ts` e i test che citano `/bere-app/`.
5. Supabase › Authentication › URL Configuration: Site URL e Redirect URL del nuovo dominio **[TU]**.
6. GitHub › Settings › Pages: dominio personalizzato e «Enforce HTTPS» **[TU]**; DNS del dominio verso GitHub Pages **[TU]**.
7. Vecchio indirizzo: una pagina che rimanda al nuovo dominio. Gli utenti rifanno l'accesso e riattivano le notifiche.

Il nome del pacchetto Android (`io.github.roberto2ciancio.bere`) resta uguale: dopo la pubblicazione non si può
cambiare, e non serve.
