# Fusha – Arabisk bog 1

En lille sprogapp i stil med Duolingo til at lære klassisk arabisk (fusha), bygget på *Arabisk bog 1*.

**[Åbn appen → zahe0026.github.io/Learning-Arabic-App](https://zahe0026.github.io/Learning-Arabic-App/)**

- 22 Dars fra bogen plus 4 ekstra afsnit fra undervisningen (kasus, pronomener, verbumsbøjning, spørgeord)
- Regler forklaret på dansk med eksempler og huskeregler
- Ordforråd med lyd (browserens indbyggede oplæsning, hvis der findes en arabisk stemme)
- Øvelser: multiple choice, byg sætninger med brikker, find par
- Hjerter, XP, streak og en repetitionsliste med de opgaver, man har svaret forkert på

## Kør appen

Åbn https://zahe0026.github.io/Learning-Arabic-App/ – der skal ikke installeres noget.

Vil du køre den lokalt, så start en lille webserver i mappen, fx `npx serve .` eller `python -m http.server`,
og åbn adressen den viser. (At dobbeltklikke på `index.html` virker i de fleste browsere, men ikke alle.)
Skrifttyperne (Amiri og Rubik) hentes fra Google Fonts, så uden internet bruges en reserve-skrift.

Uden database gemmes fremgang i browserens `localStorage` (nøglen `fusha-v1`), dvs. kun på den enhed og i den browser, man bruger.
Med database (se nedenfor) logger eleverne ind, og fremgangen gemmes også online.

## Database, login og lærer-dashboard (Supabase)

Appen kan kobles til en gratis [Supabase](https://supabase.com)-database. Så får man:

- **Login** med brugernavn og kode. Læreren opretter eleverne og giver dem en startkode. Første gang de logger ind, vælger de selv en ny kode.
- **Fremgang i skyen.** Eleverne kan skifte mellem telefon og computer. Uden net gemmes alt lokalt og sendes, når der er forbindelse igen.
- **Lærer-dashboard** (knappen med initialerne øverst til højre → *Lærer-dashboard*):
  - **Overblik:** fremgang, hvor langt hver elev er nået, XP, streak, andel rigtige svar, aktivitet denne uge og hvornår de sidst var aktive. Tryk på en elev for detaljer.
  - **Hvem mangler hvad:** for hver Dars, hvem der er færdige, i gang eller ikke startet.
  - **Svære opgaver:** de lektioner og opgaver, flest svarer forkert på.
  - **Elever og hold:** opret elever og hold, giv en ny kode, slå en bruger fra eller til, eller slet den.

### Opsætning (ca. 10 minutter)

1. Opret en gratis konto og et nyt projekt på https://supabase.com (vælg fx regionen *Central EU (Frankfurt)*).
2. Åbn `supabase/schema.sql`, og ret de tre værdier helt nederst: dit brugernavn, dit navn og en startkode.
3. I Supabase: **SQL Editor → New query**, indsæt hele filen, og tryk **Run**.
4. Gå til **Project Settings → API** (eller knappen **Connect**), og kopiér *Project URL* og den offentlige nøgle
   (*anon public* eller *publishable*) ind i `js/config.js`.
   Brug **aldrig** nøglen *service_role*/*secret* i appen.
5. Commit og push. Åbn appen, log ind med dit lærer-brugernavn, og vælg en ny kode.

`schema.sql` kan køres igen senere (fx efter en opdatering) uden at slette data.

**Sikkerhed:** Tabellerne ligger i et skema (`fusha`), som appen ikke kan læse direkte. Appen kan kun kalde funktionerne
`fusha_*`, og de tjekker selv, hvem der er logget ind, og om brugeren er lærer. Koder gemmes kun som bcrypt-hash. Efter 8 forkerte
forsøg låses brugeren i 10 minutter. Har en elev glemt sin kode, giver læreren en ny under *Elever og hold*.

## Læg den online med GitHub Pages

1. Opret et repository på GitHub og push denne mappe.
2. Gå til **Settings → Pages**, vælg branch `main` og mappen `/ (root)`.
3. Appen ligger derefter på `https://<brugernavn>.github.io/<repo>/` – for dette repo: https://zahe0026.github.io/Learning-Arabic-App/

## Struktur i koden

```
index.html          Siden: topbjælke, forside, sti, lektionsskærm, login og dashboard
css/style.css       Design: farver, skrift, layout, mobil og mørk tilstand
js/config.js        Forbindelse til Supabase (tomme felter = ingen login)
js/data.js          Indhold: ord, regler, huskeregler og øvelser for alle Dars
js/cloud.js         Login, skift kode og synkronisering af fremgang
js/app.js           Logik: forside, sti, regelark, lektioner, XP og fremgang
js/admin.js         Lærer-dashboardet
supabase/schema.sql Databasen: tabeller, sikkerhed og funktioner
```

`data.js` indlæses før `app.js`. Vil du rette indhold, er det næsten altid kun `data.js`, du skal ændre.

| I `data.js` | Hvad |
|---|---|
| `W1` … `W22` | Ordlister: `[arabisk, translitteration, dansk]` |
| `R1` … `R22`, `RE1` … `RE4` | Regelkort: `{h, p, ex, husk}` |
| `DARS` | Hver Dars med titel, farve, regler, ord og lektioner |
| `mc(...)`, `bd(...)`, `L(...)` | Hjælpere til multiple choice, sætningsbygning og regelkort |

| I `app.js` | Hvad |
|---|---|
| `front()`, `home()` | Forsiden og stien |
| `start()`, `show()`, `check()` | Lektionsmotoren |

En ny Dars tilføjes med `DARS.push({...})` i `data.js`, før linjen `const lab=`.
