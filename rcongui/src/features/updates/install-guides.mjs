// Keep the installation walkthrough available within the authenticated RCON.
// The same instructions accompany the v0.9.47 release notes.
export const guides = {
  de: {
    title: "RCON als Web-App",
    intro: "Wähle dein Gerät. Du brauchst die HTTPS-Adresse deines RCON und eine Verbindung zum Server.",
    qr: "Scanne den Code mit der Handykamera oder gib diese Adresse im Browser ein. Der Code öffnet nur dein RCON und meldet dich nicht an.",
    insecure: "Öffne dein RCON über seine sichere HTTPS-Adresse. Frag bei Bedarf deine Serververwaltung danach.",
    back: "Zurück",
    done: "Fertig",
    help: "Der Menüpunkt fehlt?",
    android: {
      title: "Android mit Google Chrome",
      steps: [
        [
          "RCON in Chrome öffnen",
          "Starte Chrome auf deinem Handy und rufe dein RCON auf. Wenn du es gerade in einer Chat-App siehst, kopiere die Adresse zuerst in Chrome."
        ],
        [
          "Das Browsermenü öffnen",
          "Tippe neben der Adressleiste auf die drei Punkte ⋮. Gemeint ist das Menü von Chrome, nicht „Mehr“ unten im RCON."
        ],
        [
          "Installation auswählen",
          "Tippe auf „Installieren und Verknüpfung erstellen“. Je nach Chrome-Version steht dort „App installieren“ oder „Zum Startbildschirm hinzufügen“."
        ],
        [
          "Bestätigen",
          "Wähle „Installieren“ und bestätige die Nachfrage. Wenn du zwischen App und Verknüpfung wählen kannst, nimm die App."
        ],
        [
          "RCON starten",
          "Suche das Frontline-Symbol auf dem Startbildschirm oder in der App-Liste. Öffne es, melde dich bei Bedarf an und wechsle zu „Live“."
        ]
      ],
      tip: "Prüfe, ob Frontline bereits in deiner App-Liste steht. Öffne sonst die HTTPS-Adresse in einem normalen Chrome-Tab. Eine reine Verknüpfung kann die Seite weiterhin im Browser öffnen."
    },
    ios: {
      title: "iPhone mit Safari",
      steps: [
        [
          "RCON in Safari öffnen",
          "Starte Safari auf dem iPhone und gib die Adresse deines RCON ein. Öffne einen Link aus einer Chat-App direkt in Safari."
        ],
        [
          "Die Seite teilen",
          "Tippe neben der Adressleiste auf das Seitenmenü und dann auf „Teilen“. Siehst du bereits das Quadrat mit dem Pfeil nach oben, tippe direkt darauf."
        ],
        [
          "Zum Home-Bildschirm hinzufügen",
          "Scrolle im Teilen-Menü nach unten und wähle „Zu Home-Bildschirm hinzufügen“."
        ],
        [
          "Als Web-App speichern",
          "Falls „Als Web-App öffnen“ angeboten wird, schalte es ein. Lass den Namen Frontline stehen oder gib einen eigenen ein und tippe auf „Hinzufügen“."
        ],
        [
          "RCON starten",
          "Gehe zum Home-Bildschirm und tippe auf das neue Symbol. Melde dich bei Bedarf erneut an. Unter „Live“ findest du die Spielerliste."
        ]
      ],
      tip: "Scrolle im Teilen-Menü ganz nach unten. Öffne „Aktionen bearbeiten“ und füge die Aktion für den Home-Bildschirm hinzu. Öffne danach das Teilen-Menü erneut."
    }
  },
  en: {
    title: "RCON as a web app",
    intro: "Choose your device. You’ll need your RCON’s HTTPS address and a connection to the server.",
    qr: "Scan with your phone’s camera or enter this address in your browser. The code only opens your RCON. It won’t sign you in.",
    insecure: "Open your RCON at its secure HTTPS address. Ask your server administrator for it if you need help.",
    back: "Back",
    done: "Done",
    help: "Can’t find the option?",
    android: {
      title: "Android with Google Chrome",
      steps: [
        [
          "Open RCON in Chrome",
          "Launch Chrome on your phone and enter your RCON address. If you opened a link inside a chat app, copy the address into Chrome first."
        ],
        [
          "Open the browser menu",
          "Tap the three dots ⋮ next to the address bar. Use Chrome’s menu, not the More tab at the bottom of RCON."
        ],
        [
          "Choose the install option",
          "Tap “Install and create shortcut”. Some Chrome versions call this “Install app” or “Add to Home screen”."
        ],
        [
          "Confirm installation",
          "Tap “Install” and confirm when prompted. If you can choose between an app and a shortcut, select the app."
        ],
        [
          "Launch RCON",
          "Look for the Frontline icon on your home screen or in your app list. Tap it, sign in if prompted and open Live."
        ]
      ],
      tip: "Check whether Frontline is already in your app list. Otherwise, open the HTTPS address in a regular Chrome tab. A shortcut alone may still open the site in your browser."
    },
    ios: {
      title: "iPhone with Safari",
      steps: [
        [
          "Open RCON in Safari",
          "Launch Safari on your iPhone and enter your RCON address. If you received a link in a chat app, open it in Safari."
        ],
        [
          "Share the page",
          "Tap the Page Menu next to the address bar, then tap Share. If you see the square with an arrow pointing up, tap it directly."
        ],
        [
          "Add it to your Home Screen",
          "Scroll down the Share menu and tap “Add to Home Screen”."
        ],
        [
          "Save as a web app",
          "If you see “Open as Web App”, turn it on. Keep the Frontline name or enter your own and tap “Add”."
        ],
        [
          "Launch RCON",
          "Return to your Home Screen and tap the new icon. Sign in again if prompted. Open Live to see the player list."
        ]
      ],
      tip: "Scroll to the bottom of the Share menu and tap “Edit Actions”. Add the Home Screen action, then open the Share menu again."
    }
  },
  fr: {
    title: "RCON en app web",
    intro: "Choisissez votre appareil. Vous aurez besoin de l’adresse HTTPS de votre RCON et d’une connexion au serveur.",
    qr: "Scannez ce code avec l’appareil photo du téléphone ou saisissez cette adresse dans le navigateur. Le code ouvre votre RCON sans vous connecter à votre compte.",
    insecure: "Ouvrez votre RCON à son adresse HTTPS sécurisée. Demandez-la à votre administrateur si nécessaire.",
    back: "Retour",
    done: "Terminé",
    help: "L’option n’apparaît pas ?",
    android: {
      title: "Android avec Google Chrome",
      steps: [
        [
          "Ouvrir le RCON dans Chrome",
          "Lancez Chrome sur votre téléphone et saisissez l’adresse de votre RCON. Si le lien s’est ouvert dans une messagerie, copiez d’abord l’adresse dans Chrome."
        ],
        [
          "Ouvrir le menu du navigateur",
          "Touchez les trois points ⋮ à côté de la barre d’adresse. Utilisez le menu de Chrome, et non l’onglet « Plus » en bas du RCON."
        ],
        [
          "Choisir l’installation",
          "Touchez « Installer et créer un raccourci ». Selon la version de Chrome, l’option peut s’appeler « Installer l’application » ou « Ajouter à l’écran d’accueil »."
        ],
        [
          "Confirmer l’installation",
          "Touchez « Installer » et confirmez. Si vous avez le choix entre l’application et un raccourci, choisissez l’application."
        ],
        [
          "Lancer le RCON",
          "Repérez l’icône Frontline sur l’écran d’accueil ou dans la liste des applications. Touchez-la, connectez-vous si nécessaire et ouvrez la vue en direct."
        ]
      ],
      tip: "Vérifiez si Frontline figure déjà dans vos applications. Sinon, ouvrez l’adresse HTTPS dans un onglet Chrome standard. Un simple raccourci peut ouvrir le site dans le navigateur."
    },
    ios: {
      title: "iPhone avec Safari",
      steps: [
        [
          "Ouvrir le RCON dans Safari",
          "Lancez Safari sur l’iPhone et saisissez l’adresse de votre RCON. Si vous avez reçu le lien dans une messagerie, ouvrez-le dans Safari."
        ],
        [
          "Partager la page",
          "Touchez le menu de la page près de la barre d’adresse, puis « Partager ». Si vous voyez le carré avec la flèche vers le haut, touchez-le directement."
        ],
        [
          "Ajouter à l’écran d’accueil",
          "Faites défiler le menu de partage et choisissez « Sur l’écran d’accueil »."
        ],
        [
          "Enregistrer l’app web",
          "Activez « Ouvrir comme app web » si cette option est proposée. Gardez le nom Frontline ou saisissez un autre nom, puis touchez « Ajouter »."
        ],
        [
          "Lancer le RCON",
          "Revenez à l’écran d’accueil et touchez la nouvelle icône. Reconnectez-vous si nécessaire. Ouvrez la vue en direct pour retrouver la liste des joueurs."
        ]
      ],
      tip: "En bas du menu de partage, touchez « Modifier les actions ». Ajoutez l’action pour l’écran d’accueil, puis rouvrez le menu de partage."
    }
  }
};
