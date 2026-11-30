# Bere per iPhone (prova, con xtool)

Su iPhone l'equivalente dell'APK è il file `.ipa`. Questo progetto apre l'app di prova in una WebView nativa e si
compila senza Mac con [xtool](https://github.com/xtool-org/xtool) 1.24.0 dentro Ubuntu (WSL).

**Stato (30/11/2026):** compila con l'SDK di Xcode 27.2 e produce `Bere.ipa` non firmato; non ancora provato su un iPhone.

## Limiti
- **Niente promemoria push**: una WebView non ha il Web Push. Il Web Push resta nella PWA aggiunta alla Home da Safari.
  Per averli qui servono notifiche native (locali, oppure APNs con account Apple a pagamento).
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
4. Per installare sull'iPhone: `sudo apt install usbmuxd` e collegamento USB con `usbipd`.

## Compilare
Meglio da una copia dentro Ubuntu: su `/mnt/c` è lento.

```bash
rm -rf ~/bere-ios && cp -r /mnt/c/Users/<utente>/bere-app/ios ~/bere-ios && cd ~/bere-ios
xtool dev build --configuration release --ipa   # crea xtool/Bere.ipa, non firmato
xtool install xtool/Bere.ipa                    # firma e installa sull'iPhone collegato
```
