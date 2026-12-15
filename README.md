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

Fremgang gemmes i browserens `localStorage` (nøglen `fusha-v1`), dvs. kun på den enhed og i den browser, man bruger.

## Læg den online med GitHub Pages

1. Opret et repository på GitHub og push denne mappe.
2. Gå til **Settings → Pages**, vælg branch `main` og mappen `/ (root)`.
3. Appen ligger derefter på `https://<brugernavn>.github.io/<repo>/` – for dette repo: https://zahe0026.github.io/Learning-Arabic-App/

## Struktur i koden

```
index.html      Siden: topbjælke, forside, sti, lektionsskærm
css/style.css   Design: farver, skrift, layout, mobil og mørk tilstand
js/data.js      Indhold: ord, regler, huskeregler og øvelser for alle Dars
js/app.js       Logik: forside, sti, regelark, lektioner, XP og fremgang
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
