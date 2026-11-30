# Bere per iPhone (prova, con xtool)

Su iPhone l'equivalente dell'APK è il file `.ipa`. Questo progetto apre l'app di prova in una WebView nativa e si
compila senza Mac con [xtool](https://github.com/xtool-org/xtool) 1.24.0 dentro Ubuntu (WSL).

**Stato (30/11/2026):** compila con l'SDK di Xcode 27.2 e si installa su un iPhone con account gratuito. Notifiche,
pulsanti sul Watch e AirPods compilano ma non sono ancora stati provati su un dispositivo.

L'IPA contiene l'app di prova (`npm run build:dev`, copiata in `web/`): si prova senza pubblicare niente. I dati stanno
solo sull'iPhone.

## Cosa fa di nativo
- **Promemoria locali**: la pagina calcola i prossimi 7 giorni (`src/native/plan.ts`), `Reminders.swift` li programma.
  Al massimo 56 alla volta, poi «Apri Bere». Nessun server: funzionano anche senza rete.
- **Apple Watch**: con l'iPhone bloccato le notifiche arrivano sul polso, con «Bevuto» e «Tra 15 min» (3 volte al massimo).
- **AirPods**: con Bere in primo piano il promemoria si sente; due cenni di «sì» segnano la bevuta. Si attiva in Stato notifiche.
- **Siri**: un Comando rapido che apre `bere://bevi` o `bere://bevi?ml=300` (1-2000). Serve aver attivato le notifiche.

## Limiti
- **App per Apple Watch**: xtool 1.24.0 non sa impacchettarla. Servono Xcode (Mac) e una firma diversa.
- **AirPods in background**: iOS non lascia ascoltare i cenni con l'app chiusa. Resta «Annuncia le notifiche» di iOS.
- **Con l'app vera**: PWA e app nativa sullo stesso iPhone darebbero promemoria doppi. Da risolvere prima di usarla lì.
- **Account Apple gratuito**: la firma dura 7 giorni, poi va reinstallata; solo sui propri dispositivi.
- **App Store / TestFlight**: xtool 1.24.0 non carica sullo store (issue 117, ancora aperta) e mette un prefisso al
  bundle ID. Serve l'account da 99 $/anno, e Apple può rifiutare un'app che è solo un sito (linea guida 4.2).

## Preparazione (una volta)
xtool 1.24.0 e Swift 6.4.3 stanno in `~/.local/opt` di Ubuntu. In ogni terminale Ubuntu:

```bash
export PATH="$HOME/.local/opt/swift-6.4.3/usr/bin:$HOME/.local/bin:$PATH"
```

1. Scaricare **Xcode 27.2** (`.xip`) da <https://developer.apple.com/download/all/?q=Xcode>.
2. `xtool setup`: chiede l'accesso Apple e il percorso del file, ad esempio `/mnt/c/Users/<utente>/Downloads/Xcode_27.2.xip`.
3. Serve anche `zip` per creare l'`.ipa`.
4. Per installare sull'iPhone: app **Dispositivi Apple** (Microsoft Store) aperta in Windows e, in Ubuntu,
   `python3 mux-relay.py` in un terminale a parte. `usbipd` con `usbmuxd` si blocca durante l'installazione (issue 247).
5. La prima volta, sull'iPhone: Modalità sviluppatore e Impostazioni › Generali › VPN e gestione dispositivi › Autorizza.

## Compilare
Meglio da una copia dentro Ubuntu: su `/mnt/c` è lento.

In Windows: `npm run build:dev`, poi copiare `dist/dev` in `ios/web`. In Ubuntu:

```bash
rm -rf ~/bere-ios && cp -r /mnt/c/Users/<utente>/bere-app/ios ~/bere-ios && cd ~/bere-ios
xtool dev build --configuration release --ipa   # crea xtool/Bere.ipa, non firmato
export USBMUXD_SOCKET_ADDRESS=127.0.0.1:27016
xtool install xtool/Bere.ipa                    # firma e installa sull'iPhone collegato
```
