# Pussel i Spelhörnan – design

## Varför
Spelhörnan ska få ett pusselspel, **Pussel**, gjort för Emmy. Den lättaste nivån ska passa en 2-åring, och svårare nivåer ska passa större barn och vuxna.
Spelet ska kännas modernt och lekfullt, vara lätt att använda med fingrarna och fungera på familjens gamla Samsung-platta.

## Mål
- **Välj bild:** 10 bilder att välja mellan. Tre finns redan i `www/games/pussel/bilder/` (1448 × 1086, webp). Användaren tar fram resten med ChatGPT.
- **Välj form på bitarna:**
  - *Rutor:* fyrkantiga med rundade hörn.
  - *Klassiska:* knoppar och hål.
  - *Vågiga:* mjuka vågor i stället för knoppar.
- **Välj antal bitar:** cirka 9, 16, 24, 35 och 48 (rutnät 3×3, 4×4, 6×4, 7×5 och 8×6).
- **Två vyer som man växlar mellan:**
  1. **Högen:** alla bitar som inte är lagda ligger utspridda så att man ser dem. Man drar runt dem med fingret, och trycker på en bit för att välja den. Den valda biten markeras.
  2. **Pusslet:** bordet med ramen och det som redan är lagt. Den valda biten följer med hit och ligger redo att dras till sin plats. Lagda bitar kan flyttas.
  - En tydlig knapp växlar fram och tillbaka mellan vyerna. Man kan välja en bit i högen och gå till pusslet med den, sedan tillbaka, och så vidare.
- **Kameran i pusselvyn** är lutad lite i 3D, som helikopterperspektiv. Ett finger flyttar kameran, två fingrar zoomar (nyp). En knapp centrerar igen.
- **Hjälp för de minsta:**
  - En bit snäpper fast när den släpps nära rätt plats. Ju färre bitar, desto mer generöst.
  - Bilden syns svagt på bordet. Det kan stängas av.
- **När pusslet är klart:** fyrverkeri, rösten säger "Bra jobbat!", och hela bilden visas.
- Samma inställningsmeny, regelruta, bakåtpil och avbryt-ruta som de andra spelen. Musik och ljud. En rad i portalen.

## Inte med
- Datorspelare, poäng eller tävling. Man pusslar själv eller tillsammans.
- Rotera bitar. Alla bitar ligger rättvända, vilket passar en 2-åring.
- Egna foton.

## Detta får inte hända
- Det blir pilligt. Bitar och knappar ska vara stora nog för små fingrar. På nivån med 9 bitar ska varje bit vara stor.
- Det blir för tungt för den gamla plattan. 48 bitar ska kunna dras utan att det hackar.
- Billiga emojier. Använd SVG-ikonerna i `shared/icons.js`.

## Begränsningar
- Bara HTML, CSS och ES-moduler, utan byggsteg och utan nya bibliotek, som resten av `www/`.
- Det ska fungera offline. Bilderna hamnar automatiskt i offline-listan.
- Plattan liggande. Det ska också fungera på mobil.

## Sätt vi övervägde
- **A. Samma teknik som de andra spelen – VALD av användaren.** Bitarna skärs ur bilden med vanliga webbfunktioner (SVG-form som mask eller klipp). Bordet lutas med CSS 3D. Flytt och nyp görs med pointer-händelser. Det är lätt för plattan och kräver inga nya bibliotek.
- **B. Riktig 3D-motor (WebGL).** Valdes bort: den är tung på den gamla plattan och kräver ett stort bibliotek.

## Det användaren har bestämt
- Spelet heter **Pussel**.
- 10 bilder (tre finns), olika former på bitarna och olika antal bitar, med den lättaste nivån på 8–12 bitar för en 2-åring.
- Två vyer, högen och pusslet, med en vald bit som följer med mellan dem.
- 3D-kamera uppifrån med flytt och nyp på plattan.
- Samma inställningsmeny som Blåbärsjakten.
- Bygg med sätt A.

### Hur bitarna läggs (användarens svar)
- **Lösa bitar:** en bit som släpps i pusselvyn utan att fastna ligger kvar löst på bordet, utanför eller ovanpå ramen. Flera lösa bitar kan ligga på bordet samtidigt.
- **Läge "2 år" eller "3 år och äldre":** väljs på valskärmen.
  - **2 år:** en bit fastnar bara på sin rätta plats. Lagda bitar ligger still. Pusslet är klart när alla bitar sitter.
  - **3 år och äldre:** en bit fastnar på den ruta i rutnätet som är närmast, även om den är fel. Lagda bitar kan flyttas igen. Pusslet är klart först när alla bitar sitter på sin rätta plats.
- **Upptagen ruta:** lägger man en bit på en ruta där det redan ligger en bit, knuffas den gamla biten åt sidan till en ledig plats på bordet strax intill, och blir lös. Det kan bara ligga en bit på varje ruta.
- **Dubbeltryck på en bit** i pusselvyn skickar den tillbaka till högen. Det gäller lösa bitar, och lagda bitar i läget "3 år och äldre".
- **Kanten följer med:** när man drar en bit nära skärmens kant i pusselvyn (till exempel när man har zoomat in) glider kameran sakta åt det hållet, uppåt, nedåt, åt vänster eller åt höger. Ju närmare kanten, desto snabbare. Så kan man ta med en bit över hela pusslet.
- **En bit i taget** följer med mellan vyerna. Man väljer en bit i högen och växlar vy. Det går inte att dra en bit direkt från högen till pusslet. Från pusslet kan en lös bit läggas tillbaka i högen.

## Mina förslag (byggaren kan justera)
- **Valskärmen:** först ett rutnät med bilderna som stora kort, sedan form och antal bitar som piller, som "Välj bana" i de andra spelen. Allt sparas till nästa gång.
- **Pågående pussel sparas** i `localStorage`, och man får frågan "Fortsätta pusslet?".
- **Röst:** några korta repliker med berättarrösten, till exempel "Välj en bild", "Bra jobbat!" och "Hitta en bit i högen". De görs med `scripts/make-voices-eleven.mjs --pussel`.
- **Musik:** en eller två lugna, glada låtar. Ljuden är mjuka: ett "klick" när en bit snäpper fast.
- **Bitarnas ordning:** i högen blandas bitarna. Kantbitar kan sorteras först med en knapp på högre nivåer.

## Lämnas till byggaren
- Exakta former på knoppar och vågor, och hur bitarna skärs (SVG `clipPath`, CSS `mask` eller canvas), så länge det är snabbt på plattan.
- Layouten för de två vyerna och knappen som växlar.
- Exakt hur generöst bitarna snäpper på varje nivå.
- Testerna: logiken för rutnät, kanter och snäpp, i `test/logic.test.js`.
