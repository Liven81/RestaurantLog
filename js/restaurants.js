/* =====================================================
   RESTAURANTS
===================================================== */



/* =====================================================
   IN DE BUURT (idee 2)
   Sorteert bestaande zaken met coördinaten op afstand
   vanaf de huidige locatie. De locatie wordt alleen
   op dit toestel gebruikt: niets wordt bewaard of
   gesynchroniseerd.
===================================================== */

let inDeBuurtActief = false;
let inDeBuurtPositie = null;
let inDeBuurtBezig = false;


function heeftLocatie(restaurant){

    return restaurant &&
        restaurant.lat !== null &&
        restaurant.lat !== undefined &&
        restaurant.lat !== "" &&
        restaurant.lng !== null &&
        restaurant.lng !== undefined &&
        restaurant.lng !== "" &&
        isFinite(Number(restaurant.lat)) &&
        isFinite(Number(restaurant.lng));

}


/* Afstand in meters (haversine). */
function afstandMeters(lat1, lng1, lat2, lng2){

    let aardstraal = 6371000;
    let rad = Math.PI / 180;
    let dLat = (lat2 - lat1) * rad;
    let dLng = (lng2 - lng1) * rad;
    let a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * rad) *
        Math.cos(lat2 * rad) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);

    return 2 * aardstraal *
        Math.asin(Math.min(1, Math.sqrt(a)));

}


/* "350 m" onder 1 km, daarna "2,4 km" (NL/FR komma,
   EN punt). */
function afstandTekst(meters){

    if(meters < 1000){

        let afgerond = meters >= 100
            ? Math.round(meters / 10) * 10
            : Math.round(meters);

        return afgerond + " m";

    }

    let km = meters / 1000;
    let tekst = km >= 100
        ? String(Math.round(km))
        : km.toFixed(1).replace(/\.0$/, "");

    if(
        typeof huidigeTaal === "undefined" ||
        huidigeTaal !== "en"
    ){
        tekst = tekst.replace(".", ",");
    }

    return tekst + " km";

}


function inDeBuurtKnopBijwerken(){

    let knop = document.getElementById("inDeBuurtKnop");
    let allesKnop = document.getElementById("toonAllesKnop");

    if(knop){

        knop.disabled = inDeBuurtBezig;
        knop.setAttribute(
            "aria-pressed",
            inDeBuurtActief ? "true" : "false"
        );
        knop.classList.toggle(
            "actief",
            inDeBuurtActief
        );
        knop.textContent = inDeBuurtBezig
            ? t("inDeBuurtBezig")
            : t("inDeBuurt");

    }

    if(allesKnop){
        allesKnop.classList.toggle(
            "hidden",
            !inDeBuurtActief
        );
    }

    actiefFilterChipsBijwerken();

}


function inDeBuurtStatusTonen(tekst, isFout){

    let status =
        document.getElementById("inDeBuurtStatus");

    if(!status){
        return;
    }

    if(!tekst){
        status.textContent = "";
        status.classList.add("hidden");
        return;
    }

    status.textContent = tekst;
    status.classList.remove("hidden");
    status.classList.toggle("fout", !!isFout);

}


function locatieFoutTekst(fout){

    if(fout && fout.code === 1){
        return t("locatieGeweigerd");
    }

    if(fout && fout.code === 3){
        return t("locatieTimeout");
    }

    return t("locatieNietBeschikbaar");

}


function inDeBuurtWisselen(){

    if(inDeBuurtBezig){
        return;
    }

    if(inDeBuurtActief){
        inDeBuurtUit();
        return;
    }

    if(
        typeof navigator === "undefined" ||
        !navigator.geolocation ||
        !navigator.geolocation.getCurrentPosition
    ){
        inDeBuurtStatusTonen(
            t("locatieNietOndersteund"),
            true
        );
        return;
    }

    inDeBuurtBezig = true;
    inDeBuurtStatusTonen("", false);
    inDeBuurtKnopBijwerken();

    navigator.geolocation.getCurrentPosition(
        function(positie){

            inDeBuurtBezig = false;
            inDeBuurtActief = true;
            inDeBuurtPositie = {
                lat: positie.coords.latitude,
                lng: positie.coords.longitude
            };
            inDeBuurtStatusTonen("", false);
            inDeBuurtKnopBijwerken();
            toonRestaurants();

        },
        function(fout){

            inDeBuurtBezig = false;
            inDeBuurtActief = false;
            inDeBuurtPositie = null;
            inDeBuurtKnopBijwerken();
            inDeBuurtStatusTonen(
                locatieFoutTekst(fout),
                true
            );

        },
        {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 60000
        }
    );

}


function inDeBuurtUit(){

    inDeBuurtActief = false;
    inDeBuurtPositie = null;
    inDeBuurtStatusTonen("", false);
    inDeBuurtKnopBijwerken();
    toonRestaurants();

}


/* Zaken met coördinaten, dichtstbij eerst. Verborgen
   zaken blijven verborgen en wenslijstzaken staan
   alleen op hun eigen pagina (v2.14); het zoekveld
   filtert mee. */
function inDeBuurtLijst(zoekterm){

    let zichtbaar = restaurants.filter(
        function(r){

            if(
                r.verborgen === true ||
                r.wenslijst === true
            ){
                return false;
            }

            let naam = (r.naam || "").toLowerCase();
            let gemeente =
                (r.gemeente || "").toLowerCase();

            return naam.includes(zoekterm) ||
                gemeente.includes(zoekterm);

        }
    );

    let zonderLocatie = zichtbaar.filter(
        function(r){
            return !heeftLocatie(r);
        }
    ).length;

    let metAfstand = zichtbaar
        .filter(heeftLocatie)
        .map(function(r){

            return {
                restaurant: r,
                afstand: afstandMeters(
                    inDeBuurtPositie.lat,
                    inDeBuurtPositie.lng,
                    Number(r.lat),
                    Number(r.lng)
                )
            };

        })
        .sort(function(a, b){
            return a.afstand - b.afstand;
        });

    return {
        items: metAfstand,
        zonderLocatie: zonderLocatie
    };

}


function toonInDeBuurt(zoekterm){

    let lijst = document.getElementById("lijst");
    let resultaat = inDeBuurtLijst(zoekterm || "");

    lijst.innerHTML = "";

    let kop = document.createElement("div");
    kop.className = "in-de-buurt-kop";

    let titel = document.createElement("h3");
    titel.textContent = t("inDeBuurtTitel");
    kop.appendChild(titel);

    let uitleg = document.createElement("p");
    uitleg.textContent = t("inDeBuurtUitleg");
    kop.appendChild(uitleg);

    if(resultaat.zonderLocatie > 0){

        let nota = document.createElement("p");
        nota.className = "in-de-buurt-nota";
        nota.textContent = t("inDeBuurtGeenLocatie")
            .replace(
                "{aantal}",
                resultaat.zonderLocatie
            );
        kop.appendChild(nota);

    }

    lijst.appendChild(kop);

    if(resultaat.items.length === 0){

        let leeg = document.createElement("p");
        leeg.className = "geen-resultaten";
        leeg.textContent = t("inDeBuurtGeenZaken");
        lijst.appendChild(leeg);
        return;

    }

    resultaat.items.forEach(function(item){

        let r = item.restaurant;

        let kaart = document.createElement("div");
        kaart.className = "restaurant-card";
        kaart.onclick = function(){
            openRestaurant(r.id);
        };

        let rij = document.createElement("div");
        rij.className = "restaurant-naam";

        let links = document.createElement("span");
        links.textContent = r.naam;

        let gemeente = document.createElement("span");
        gemeente.className = "gemeente";
        gemeente.textContent = r.gemeente
            ? " " + r.gemeente
            : "";
        links.appendChild(gemeente);
        rij.appendChild(links);

        if(r.favoriet){

            let hart = document.createElement("span");
            hart.className = "restaurant-favoriet";
            hart.textContent = "❤️";
            rij.appendChild(hart);

        }

        kaart.appendChild(rij);

        let info = document.createElement("div");
        info.className = "restaurant-info";

        let afstand = document.createElement("span");
        afstand.className = "restaurant-afstand";
        afstand.textContent =
            "📍 " + afstandTekst(item.afstand);
        info.appendChild(afstand);

        kaart.appendChild(info);
        lijst.appendChild(kaart);

    });

}


/* =====================================================
   NAAMVOORSTELLEN VIA OPENSTREETMAP (idee 10)
   Tijdens het typen van de naam zoeken we mee via
   Nominatim (zoals de kaart al doet). Een voorstel
   vult naam, gemeente en lat/lng in; het formulier
   heeft geen straatvelden, dus het adres tonen we
   alleen in het voorstel zelf. OSM heeft geen foto's
   van zaken. Handmatig typen blijft altijd werken.
===================================================== */

let naamVoorstelTimer = null;
let naamVoorstelVolgnummer = 0;
let naamVoorstelAbort = null;
let gekozenVoorstelLocatie = null;
let gekozenVoorstelAdres = "";


function naamVoorstelUrl(zoekterm, gemeente){

    let vraag = zoekterm;

    if(gemeente){
        vraag += ", " + gemeente;
    }

    return "https://nominatim.openstreetmap.org/search" +
        "?format=json" +
        "&limit=5" +
        "&addressdetails=1" +
        "&accept-language=nl" +
        "&q=" + encodeURIComponent(vraag);

}


function voorstelNaam(resultaat){

    if(resultaat.name){
        return resultaat.name;
    }

    let adres = resultaat.address || {};
    let kandidaten = [
        adres.amenity,
        adres.shop,
        adres.tourism,
        adres.leisure,
        adres.building
    ];

    for(let i = 0; i < kandidaten.length; i++){
        if(kandidaten[i]){
            return kandidaten[i];
        }
    }

    return (resultaat.display_name || "")
        .split(",")[0]
        .trim();

}


function voorstelGemeente(resultaat){

    let adres = resultaat.address || {};

    return adres.city ||
        adres.town ||
        adres.village ||
        adres.municipality ||
        adres.county ||
        "";

}


function voorstelAdresTekst(resultaat){

    let adres = resultaat.address || {};
    let delen = [];

    let straat = [adres.road, adres.house_number]
        .filter(Boolean)
        .join(" ");

    if(straat){
        delen.push(straat);
    }

    let plaats = [adres.postcode, voorstelGemeente(resultaat)]
        .filter(Boolean)
        .join(" ");

    if(plaats){
        delen.push(plaats);
    }

    if(delen.length === 0){
        return resultaat.display_name || "";
    }

    return delen.join(", ");

}


/* Melding van de overgenomen locatie tonen. Blijft
   staan als de naam daarna aangepast wordt: de
   overgenomen coördinaten/gemeente blijven gelden
   tot een ander voorstel gekozen wordt. */
function naamVoorstelGekozenMelding(blok){

    if(!blok || !gekozenVoorstelLocatie){
        return;
    }

    let melding = document.createElement("p");
    melding.className = "naam-voorstel-gekozen";
    melding.textContent =
        t("naamLocatieOvergenomen").replace(
            "{adres}",
            gekozenVoorstelAdres
        );
    blok.appendChild(melding);

}


function naamVoorstellenVerbergen(){

    let blok =
        document.getElementById("naamVoorstellen");

    if(blok){
        blok.innerHTML = "";
        if(gekozenVoorstelLocatie){
            blok.classList.remove("hidden");
            naamVoorstelGekozenMelding(blok);
        }
        else{
            blok.classList.add("hidden");
        }
    }

}


function naamVoorstellenTonen(resultaten){

    let blok =
        document.getElementById("naamVoorstellen");

    if(!blok){
        return;
    }

    blok.innerHTML = "";
    blok.classList.remove("hidden");
    naamVoorstelGekozenMelding(blok);

    if(!resultaten || resultaten.length === 0){

        let leeg = document.createElement("p");
        leeg.className = "naam-voorstel-leeg";
        leeg.textContent = t("naamGeenVoorstellen");
        blok.appendChild(leeg);
        return;

    }

    resultaten.forEach(function(resultaat){

        let knop = document.createElement("button");
        knop.type = "button";
        knop.className = "naam-voorstel";

        let naam = document.createElement("span");
        naam.className = "naam-voorstel-naam";
        naam.textContent = voorstelNaam(resultaat);
        knop.appendChild(naam);

        let adres = document.createElement("span");
        adres.className = "naam-voorstel-adres";
        adres.textContent =
            voorstelAdresTekst(resultaat);
        knop.appendChild(adres);

        knop.onclick = function(){
            naamVoorstelKiezen(resultaat);
        };

        blok.appendChild(knop);

    });

    let bron = document.createElement("p");
    bron.className = "naam-voorstel-bron";
    bron.textContent = t("naamVoorstellenBron");
    blok.appendChild(bron);

}


function naamVoorstelKiezen(resultaat){

    let naamVeld = document.getElementById("naam");
    let gemeenteVeld =
        document.getElementById("gemeente");

    if(naamVeld){
        naamVeld.value = voorstelNaam(resultaat);
    }

    let gemeente = voorstelGemeente(resultaat);

    if(gemeenteVeld && gemeente){
        gemeenteVeld.value = gemeente;
    }

    gekozenVoorstelLocatie = {
        lat: Number(resultaat.lat),
        lng: Number(resultaat.lon)
    };
    gekozenVoorstelAdres =
        voorstelAdresTekst(resultaat);

    let blok =
        document.getElementById("naamVoorstellen");

    if(blok){

        blok.innerHTML = "";
        blok.classList.remove("hidden");
        naamVoorstelGekozenMelding(blok);

    }

}


function naamGewijzigd(){

    /* Naam aanpassen na een keuze mag: de overgenomen
       coördinaten en gemeente blijven staan (de naam
       uit OSM is niet altijd zoals Lieven hem wil).
       Alleen een ander voorstel kiezen vervangt ze. */

    if(
        typeof bewerkModus !== "undefined" &&
        bewerkModus
    ){
        naamVoorstellenVerbergen();
        return;
    }

    let naamVeld = document.getElementById("naam");
    let zoekterm = naamVeld
        ? naamVeld.value.trim()
        : "";

    if(naamVoorstelTimer){
        clearTimeout(naamVoorstelTimer);
        naamVoorstelTimer = null;
    }

    /* Lopende aanvraag ongeldig maken. */
    naamVoorstelVolgnummer++;

    if(naamVoorstelAbort){
        naamVoorstelAbort.abort();
        naamVoorstelAbort = null;
    }

    if(zoekterm.length < 3){
        naamVoorstellenVerbergen();
        return;
    }

    naamVoorstelTimer = setTimeout(
        function(){
            naamVoorstellenZoeken(zoekterm);
        },
        500
    );

}


async function naamVoorstellenZoeken(zoekterm){

    let volgnummer = ++naamVoorstelVolgnummer;

    let gemeenteVeld =
        document.getElementById("gemeente");
    let gemeente = gemeenteVeld
        ? gemeenteVeld.value.trim()
        : "";

    let blok =
        document.getElementById("naamVoorstellen");

    if(blok){

        blok.innerHTML = "";
        blok.classList.remove("hidden");
        naamVoorstelGekozenMelding(blok);

        let bezig = document.createElement("p");
        bezig.className = "naam-voorstel-leeg";
        bezig.textContent = t("naamVoorstellenZoeken");
        blok.appendChild(bezig);

    }

    let opties = {};

    if(typeof AbortController !== "undefined"){
        naamVoorstelAbort = new AbortController();
        opties.signal = naamVoorstelAbort.signal;
    }

    try{

        let antwoord = await fetch(
            naamVoorstelUrl(zoekterm, gemeente),
            opties
        );

        if(volgnummer !== naamVoorstelVolgnummer){
            return;
        }

        if(!antwoord.ok){
            naamVoorstellenVerbergen();
            return;
        }

        let resultaten = await antwoord.json();

        /* Verouderd antwoord (er is intussen verder
           getypt): negeren. */
        if(volgnummer !== naamVoorstelVolgnummer){
            return;
        }

        naamVoorstellenTonen(resultaten);

    }
    catch(fout){

        /* Netwerkfout of afgebroken: stil verbergen,
           handmatig typen blijft werken. */
        if(volgnummer === naamVoorstelVolgnummer){
            naamVoorstellenVerbergen();
        }

    }

}


/* Voorstel-staat opruimen bij openen/sluiten van het
   formulier en na opslaan. */
function naamVoorstelReset(){

    gekozenVoorstelLocatie = null;
    gekozenVoorstelAdres = "";
    naamVoorstelVolgnummer++;

    if(naamVoorstelTimer){
        clearTimeout(naamVoorstelTimer);
        naamVoorstelTimer = null;
    }

    if(naamVoorstelAbort){
        naamVoorstelAbort.abort();
        naamVoorstelAbort = null;
    }

    naamVoorstellenVerbergen();

}


/* =====================================================
   RESTAURANTLIJST TONEN
===================================================== */


function wenslijstAantal(){

    return restaurants.filter(
        function(r){
            return r.wenslijst === true &&
                r.verborgen !== true;
        }
    ).length;

}

function wenslijstFilterKnopBijwerken(){

    let knop = document.getElementById(
        "wenslijstFilterKnop"
    );

    if(!knop){
        actiefFilterChipsBijwerken();
        return;
    }

    knop.textContent =
        t("wenslijstFilter") +
        " (" + wenslijstAantal() + ")";

    actiefFilterChipsBijwerken();

}


/* Actieve-filterchip bovenaan de lijst (v2.13).
   De knoppen staan onder de lijst; deze chip toont
   alleen dat in-de-buurt aanstaat en zet het met
   één tik weer uit. De wenslijst is sinds v2.14
   een eigen pagina, geen filter meer. */
function actiefFilterChipsBijwerken(){

    let balk = document.getElementById(
        "actiefFilterChips"
    );
    let chipBuurt = document.getElementById(
        "chipInDeBuurt"
    );
    if(!balk || !chipBuurt){
        return;
    }

    chipBuurt.classList.toggle(
        "hidden", !inDeBuurtActief
    );
    chipBuurt.textContent =
        t("inDeBuurt") + " ✕";

    balk.classList.toggle(
        "hidden", !inDeBuurtActief
    );

}

/* Aparte wenslijstpagina (v2.14), zoals de verborgen
   zaken: wenslijstzaken staan niet in de algemene
   lijst, alleen hier. */
function toonWenslijstPagina(){

    toonPagina("wenslijstPage");

}


function toonWenslijst(){

    wenslijstFilterKnopBijwerken();

    let lijst = document.getElementById(
        "wenslijstLijst"
    );

    if(!lijst){
        return;
    }

    let zaken = restaurants
        .filter(function(r){
            return r.wenslijst === true &&
                r.verborgen !== true;
        })
        .sort(function(a, b){
            return (a.naam || "").localeCompare(
                b.naam || ""
            );
        });

    if(zaken.length === 0){

        lijst.innerHTML =
            "<p class='geen-resultaten'>" +
            t("wenslijstLeeg") +
            "</p>";

        return;

    }

    lijst.innerHTML = zaken.map(function(r){

        return `
            <div
                class="restaurant-card"
                onclick="openRestaurant(${r.id})"
            >
                <div class="restaurant-naam">
                    <span>
                        📌 ${r.naam}
                        <span class="gemeente">
                            ${r.gemeente || ""}
                        </span>
                    </span>
                </div>
                <div class="restaurant-info">
                    ${r.keuken ? `
                    <span>🍴 ${r.keuken}</span>
                    ` : ""}
                    <button
                        type="button"
                        class="deel-knop-klein"
                        onclick="event.stopPropagation(); deelRestaurant(${r.id})"
                    >📤 ${t("delen")}</button>
                </div>
            </div>
        `;

    }).join("");

}


function toonRestaurants(){

    wenslijstFilterKnopBijwerken();

    let verborgenKnop =
        document.getElementById(
            "verborgenRestaurantsKnop"
        );

    if(verborgenKnop){
        verborgenKnop.style.display = "";
    }


    let lijst =
        document.getElementById("lijst");


    lijst.innerHTML = "";


    // Zoekterm ophalen

    let zoekveld =
        document.getElementById("zoekRestaurant");


    let zoekterm =
        zoekveld
        ? zoekveld.value
            .toLowerCase()
            .trim()
        : "";


    /* In de buurt actief: gesorteerd op afstand
       tonen in plaats van alfabetisch. */
    if(inDeBuurtActief && inDeBuurtPositie){
        toonInDeBuurt(zoekterm);
        return;
    }


    // Filteren op naam of gemeente
    // Verborgen zaken en wenslijstzaken (eigen
    // pagina, v2.14) worden hier niet getoond

    let gefilterdeRestaurants =
        restaurants.filter(
            function(r){

                if(
                    r.verborgen === true ||
                    r.wenslijst === true
                ){
                    return false;
                }


                let naam =
                    (r.naam || "")
                    .toLowerCase();


                let gemeente =
                    (r.gemeente || "")
                    .toLowerCase();


                return (
                    naam.includes(zoekterm) ||
                    gemeente.includes(zoekterm)
                );

            }
        );


    // Alfabetisch sorteren

    let gesorteerdeRestaurants =
        [...gefilterdeRestaurants].sort(
            (a, b) =>
                a.naam.localeCompare(
                    b.naam
                )
        );


    // Geen resultaten

    if(
        gesorteerdeRestaurants.length === 0
    ){

        lijst.innerHTML =
            "<p class='geen-resultaten'>" +
            t("geenResultaten") +
            "</p>";

        return;

    }


    /*
     * Bezoeken ophalen.
     *
     * We hebben deze nodig om op het kaartje
     * de gemiddelde score en het aantal
     * bezoeken te kunnen tonen.
     */

    alleBezoekenOphalen(
        function(bezoeken){

            gesorteerdeRestaurants.forEach(
                function(r){

let restaurantBezoeken =
    bezoeken.filter(
        function(b){

            return Number(
                b.restaurantId
            ) === Number(
                r.id
            );

        }
    );


/*
 * Alle bezoeken tellen mee voor het aantal bezoeken.
 */

let aantalBezoeken =
    restaurantBezoeken.length;


/*
 * Voor de gemiddelde score tellen alleen
 * bezoeken met een echte score mee.
 *
 * Score 0 = geen score / lege sterren.
 */

let bezoekenMetScore =
    restaurantBezoeken.filter(
        function(b){

            return Number(b.score) > 0;

        }
    );


let gemiddeldeScore = 0;


if(bezoekenMetScore.length > 0){

    let totaal =
        bezoekenMetScore.reduce(
            function(som, b){

                return som +
                    Number(b.score);

            },
            0
        );


    gemiddeldeScore =
        totaal /
        bezoekenMetScore.length;

}

                    /*
                     * Score tonen als halve/volle
                     * sterren.
                     *
                     * We ronden af naar het
                     * dichtstbijzijnde geheel.
                     */

                    let scoreTekst = "";


                    if(TOON_SCORE && aantalBezoeken > 0){

 let afgerondeScore =
    Math.round(
        gemiddeldeScore * 2
    ) / 2;


let volleSterren =
    Math.floor(
        afgerondeScore
    );


let halveSterren =
    afgerondeScore % 1 !== 0
        ? 1
        : 0;


scoreTekst =
    "⭐".repeat(
        volleSterren
    ) +
    (
        halveSterren
            ? "⯨"
            : ""
    );

                    }


/* =================================================
   AANTAL BEZOEKEN VERTALEN
================================================= */

let bezoekTekst = "";

if(aantalBezoeken === 1){

    bezoekTekst =
        "1 " +
        t("bezoekEnkelvoud");

}
else if(aantalBezoeken > 1){

    bezoekTekst =
        aantalBezoeken +
        " " +
        t("bezoekMeervoud");

}


                    /*
                     * Restaurantkaartje
                     */

                    lijst.innerHTML += `

                        <div
                            class="restaurant-card"
                            onclick="openRestaurant(${r.id})"
                        >

                            <div class="restaurant-naam">

                                <span>
                                    ${r.naam}

                                    <span class="gemeente">
                                        ${r.gemeente}
                                    </span>
                                </span>


                                ${
                                    r.favoriet
                                    ? '<span class="restaurant-favoriet">❤️</span>'
                                    : ""
                                }

                            </div>


                            ${
                                aantalBezoeken > 0
                                ? `
                                    <div class="restaurant-info">

                                        ${TOON_SCORE ? `<span class="restaurant-score">
                                            ${scoreTekst}
                                        </span>` : ""}

                                        <span class="restaurant-bezoeken">
                                            ${bezoekTekst}
                                        </span>


                                    </div>
                                `
                                : ""
                            }

                        </div>

                    `;

                }
            );

        }
    );

}


/* =====================================================
   RESTAURANT OPSLAAN
===================================================== */

function opslaan(){

    let restaurant = {

        naam:
            document.getElementById("naam").value,

        gemeente:
            document.getElementById("gemeente").value,

        keuken:
            keukenWaarde(),

        favoriet:
            false,

        verborgen:
            false,

        wenslijst:
            !!(
                document.getElementById(
                    "wenslijstVinkje"
                ) &&
                document.getElementById(
                    "wenslijstVinkje"
                ).checked
            )

    };


    /* =================================================
       BESTAAND RESTAURANT AANPASSEN
    ================================================= */

    if(bewerkModus){

        restaurant.id =
            huidigRestaurant.id;


        // Bestaande locatie behouden
        restaurant.lat =
            huidigRestaurant.lat;

        restaurant.lng =
            huidigRestaurant.lng;


        // Bestaande favoriet behouden
        restaurant.favoriet =
            huidigRestaurant.favoriet || false;


        // Bestaande verborgen-status behouden
        restaurant.verborgen =
            huidigRestaurant.verborgen || false;


        restaurantAanpassen(
            restaurant
        );


        let index =
            restaurants.findIndex(
                r => r.id === restaurant.id
            );


        if(index !== -1){

            restaurants[index] =
                restaurant;

        }


        huidigRestaurant =
            restaurant;


        bewerkModus =
            false;

        document
            .getElementById(
                "nieuwRestaurantForm"
            )
            .classList
            .add("hidden");

        restaurantFormTitel("nieuweHorecazaakTitel");

        toonRestaurants();

        /* Terug naar de detailpagina met de nieuwe naam. */
        document.getElementById("detailNaam").innerHTML =
            restaurant.naam;
        document.getElementById("detailGemeente").innerHTML =
            "📍 " + restaurant.gemeente;
        document.getElementById("detailKeuken").innerHTML =
            restaurant.keuken
            ? "🍴 " + restaurant.keuken
            : "";

        updateWenslijstKnop();

        toonPagina("detailPage");

    }

    else{

        /* Locatie van een gekozen OSM-voorstel
           overnemen (idee 10). */
        if(gekozenVoorstelLocatie){
            restaurant.lat = gekozenVoorstelLocatie.lat;
            restaurant.lng = gekozenVoorstelLocatie.lng;
        }

        restaurantOpslaan(
            restaurant,
            function(nieuwRestaurant){

                restaurants.push(
                    nieuwRestaurant
                );


                toonRestaurants();

                /* Wenslijstzaak staat bewust niet in
                   de algemene lijst (v2.14): zeg waar
                   ze wel staat. */
                if(nieuwRestaurant.wenslijst === true){
                    alert(
                        t("wenslijstToegevoegd")
                            .replace(
                                "{naam}",
                                nieuwRestaurant.naam || ""
                            )
                    );
                }


                document
                    .getElementById(
                        "nieuwRestaurantForm"
                    )
                    .classList
                    .add("hidden");

            }
        );

    }


    /* Alleen de velden van dit formulier leegmaken.
       Vroeger werd hier meteen toonRestaurants() en een
       globale input-clear gedaan, nog vóór het nieuwe
       restaurant in de lijst stond: de asynchrone
       lijst-render kon dan de oude lijst (zonder de
       nieuwe zaak) als laatste tonen (idee 6). Nu
       ververst de lijst pas in de callback hierboven,
       nadat het restaurant echt toegevoegd is. */

    ["naam", "gemeente", "andereKeuken"].forEach(
        function(id){

            let veld = document.getElementById(id);

            if(veld){
                veld.value = "";
            }

        }
    );

    let keukenSelect =
        document.getElementById("keukenSelect");

    if(keukenSelect){
        keukenSelect.value = "";
    }

    naamVoorstelReset();

}


/* =====================================================
   RESTAURANT OPENEN
===================================================== */

function openRestaurant(id){

    if(
        typeof bezoekFormulierMagWeg === "function" &&
        !bezoekFormulierMagWeg()
    ){
        return;
    }

    let restaurant =
        restaurants.find(
            r => r.id === id
        );


    if(!restaurant){
        return;
    }


    huidigRestaurant =
        restaurant;


    huidigBezoek =
        null;

    bezoekBewerkModus =
        false;


    document
        .getElementById(
            "bezoekDatum"
        )
        .value =
        "";


    document
        .getElementById(
            "bezoekScore"
        )
        .value =
        "0";


    document
        .getElementById(
            "bezoekOpmerking"
        )
        .value =
        "";


    document
        .getElementById(
            "nieuwBezoekForm"
        )
        .classList
        .add("hidden");

    if(typeof bezoekFormReset === "function"){
        bezoekFormReset();
    }


    document
        .getElementById(
            "detailNaam"
        )
        .innerHTML =
        restaurant.naam;


    document
        .getElementById(
            "detailGemeente"
        )
        .innerHTML =
        "📍 " + restaurant.gemeente;


    document
        .getElementById(
            "detailKeuken"
        )
        .innerHTML =
        restaurant.keuken
        ? "🍴 " + restaurant.keuken
        : "";


    updateFavorietKnop();

    updateVerbergenKnop();

    updateWenslijstKnop();

    deelStatusTonen("");

    toonBezoeken();

    toonRestaurantFotos();

    if(typeof toonBijlagen === "function"){
        toonBijlagen();
    }

    // Meer opties altijd standaard dicht
    let meerOpties =
        document.querySelector(".meer-opties");

    if( meerOpties ){
        meerOpties.removeAttribute("open");
    }    

    toonPagina(
        "detailPage"
    );

}


/* =====================================================
   RESTAURANT VERWIJDEREN
===================================================== */

function verwijderen(){

    if(
        typeof syncVerwijderenToegestaan === "function" &&
        !syncVerwijderenToegestaan()
    ){
        return;
    }

    if(!huidigRestaurant){
        return;
    }


    let bevestiging =
        confirm(
            t(
                "verwijderenBevestiging"
            )
        );


    if(!bevestiging){
        return;
    }


    restaurantVerwijderen(
        huidigRestaurant.id
    );


    restaurants =
        restaurants.filter(
            r =>
                r.id !==
                huidigRestaurant.id
        );


    huidigRestaurant =
        null;


    toonRestaurants();


    toonPagina(
        "restaurantsPage"
    );

}



/* Formulier-titel zetten (nieuw vs bewerken). */
function restaurantFormTitel(sleutel){
    let titel = document.getElementById("restaurantFormTitel");
    if(titel){
        titel.setAttribute("data-i18n", sleutel);
        titel.textContent = t(sleutel);
    }
}

function restaurantFormLeegmaken(){
    ["naam", "gemeente", "andereKeuken"].forEach(function(id){
        let veld = document.getElementById(id);
        if(veld){ veld.value = ""; }
    });
    let select = document.getElementById("keukenSelect");
    if(select){ select.value = ""; }
    let andere = document.getElementById("andereKeuken");
    if(andere){ andere.classList.add("hidden"); }
    let vinkje = document.getElementById("wenslijstVinkje");
    if(vinkje){ vinkje.checked = false; }
    naamVoorstelReset();
}

function annuleerRestaurantForm(){
    let wasBewerken = bewerkModus;
    bewerkModus = false;
    document.getElementById("nieuwRestaurantForm").classList.add("hidden");
    restaurantFormLeegmaken();
    restaurantFormTitel("nieuweHorecazaakTitel");
    if(wasBewerken && huidigRestaurant){
        toonPagina("detailPage");
    }
}

/* =====================================================
   RESTAURANT BEWERKEN
===================================================== */

function bewerken(){

    if(!huidigRestaurant){
        return;
    }


    bewerkModus =
        true;

    naamVoorstelReset();


    document
        .getElementById(
            "naam"
        )
        .value =
        huidigRestaurant.naam;


    document
        .getElementById(
            "gemeente"
        )
        .value =
        huidigRestaurant.gemeente;


    /*
       LET OP:
       In index.html heet de keuken-select
       "keukenSelect".
    */

    let keukenSelect =
        document.getElementById("keukenSelect");

    keukenSelect.value =
        huidigRestaurant.keuken || "";

    /* Keuken die niet in de lijst staat: via "Andere". */
    if(keukenSelect.value !== (huidigRestaurant.keuken || "")){
        keukenSelect.value = "Andere";
        let andere =
            document.getElementById("andereKeuken");
        andere.value = huidigRestaurant.keuken || "";
        andere.classList.remove("hidden");
    }
    else{
        document
            .getElementById("andereKeuken")
            .classList.add("hidden");
    }

    let wensVinkje =
        document.getElementById("wenslijstVinkje");

    if(wensVinkje){
        wensVinkje.checked =
            huidigRestaurant.wenslijst === true;
    }

    restaurantFormTitel("horecazaakBewerken");

    if(toonPagina("restaurantsPage") === false){
        bewerkModus = false;
        return;
    }

    /* Formulier echt tonen (bug v2.6: bleef verborgen,
       Lieven belandde alleen op de lijst). */
    let formulier =
        document.getElementById("nieuwRestaurantForm");
    formulier.classList.remove("hidden");
    formulier.scrollIntoView({behavior: "smooth", block: "start"});

}


/* =====================================================
   FAVORIET KNOP BIJWERKEN
===================================================== */

function updateFavorietKnop(){

    let knop =
        document.getElementById(
            "favorietKnop"
        );


    if(!knop){
        return;
    }


    if(
        huidigRestaurant &&
        huidigRestaurant.favoriet
    ){

        knop.innerHTML =
            t("favoriet");

    }
    else{

        knop.innerHTML =
            t("geenFavoriet");

    }

}


/* =====================================================
   FAVORIET WISSELEN
===================================================== */

function favorietWisselen(){

    if(!huidigRestaurant){
        return;
    }


    huidigRestaurant.favoriet =
        !huidigRestaurant.favoriet;


    restaurantAanpassen(
        huidigRestaurant
    );


    let index =
        restaurants.findIndex(
            r =>
                r.id ===
                huidigRestaurant.id
        );


    if(index !== -1){

        restaurants[index] =
            huidigRestaurant;

    }


    updateFavorietKnop();


    /*
       Ook de restaurantlijst onmiddellijk
       bijwerken.
    */

    toonRestaurants();

}


/* =====================================================
   VERBERGEN KNOP BIJWERKEN
===================================================== */

function updateVerbergenKnop(){

    let knop =
        document.getElementById(
            "verborgenKnop"
        );


    if(
        !knop ||
        !huidigRestaurant
    ){

        return;

    }


    if(
        huidigRestaurant.verborgen === true
    ){

        knop.innerHTML =
            t("opnieuwTonen");

    }
    else{

        knop.innerHTML =
            t("verbergenUitLijst");

    }

}


/* =====================================================
   HORECAZAAK VERBERGEN / OPNIEUW TONEN
===================================================== */

function verborgenWisselen(){

    if(!huidigRestaurant){
        return;
    }


    huidigRestaurant.verborgen =
        huidigRestaurant.verborgen !== true;


    restaurantAanpassen(
        huidigRestaurant
    );


    let index =
        restaurants.findIndex(
            r =>
                r.id ===
                huidigRestaurant.id
        );


    if(index !== -1){

        restaurants[index] =
            huidigRestaurant;

    }


    updateVerbergenKnop();


    // Normale lijst onmiddellijk verversen
    toonRestaurants();

}


/* =====================================================
   VERBORGEN HORECAZAKEN TONEN
===================================================== */

function toonVerborgenRestaurants(){

    inDeBuurtActief = false;
    inDeBuurtPositie = null;
    inDeBuurtStatusTonen("", false);
    inDeBuurtKnopBijwerken();

    let verborgenKnop =
        document.getElementById(
            "verborgenRestaurantsKnop"
        );

    if(verborgenKnop){
        verborgenKnop.style.display = "none";
    }


    let lijst =
        document.getElementById("lijst");


    lijst.innerHTML = "";


    let verborgenRestaurants =
        restaurants.filter(
            function(r){

                return r.verborgen === true;

            }
        );


    // Geen verborgen zaken
    if(
        verborgenRestaurants.length === 0
    ){

        lijst.innerHTML = `

            <p class="geen-resultaten">
                ${t("geenVerborgen")}
            </p>

            <button
                onclick="toonRestaurants()"
            >
                ${t("terugNaarAlle")}
            </button>

        `;

        return;

    }


    // Titel
    lijst.innerHTML = `

        <div class="verborgen-header">

            <h2>
                ${t("verborgenHorecazaken")}
            </h2>

            <p>
                ${t("verborgenUitleg")}
            </p>

        </div>

    `;


    // Alfabetisch sorteren
    verborgenRestaurants.sort(
        function(a, b){

            return a.naam.localeCompare(
                b.naam
            );

        }
    );


    verborgenRestaurants.forEach(
        function(r){

            lijst.innerHTML += `

                <div
                    class="restaurant-card"
                    onclick="openRestaurant(${r.id})"
                >

                    <h3>

                        👁️ ${r.naam}

                        <span class="gemeente">
                            ${r.gemeente}
                        </span>

                    </h3>

                </div>

            `;

        }
    );


    lijst.innerHTML += `

        <button
            onclick="toonRestaurants()"
        >
            ${t("terugNaarAlle")}
        </button>

    `;

}


/* =====================================================
   FAVORIETEN TONEN
===================================================== */

function toonFavorieten(){

    let lijst =
        document.getElementById(
            "favorietenLijst"
        );


    lijst.innerHTML = "";


    let favorieten =
        restaurants.filter(
            r =>
                r.favoriet === true &&
                r.verborgen !== true &&
                r.wenslijst !== true
        );


    if(favorieten.length === 0){

        lijst.innerHTML =
            "<p>" +
            t("geenFavorieten") +
            "</p>";

        return;

    }


    favorieten.forEach(
        function(r){

            lijst.innerHTML += `

                <div
                    class="restaurant"
                    onclick="openRestaurant(${r.id})"
                >

                    <h3>
                        ❤️ ${r.naam}
                    </h3>


                    ${TOON_SCORE ? `<b>
                        ${"⭐".repeat(
                            Number(r.score || 0)
                        )}
                    </b>` : ""}


                    <p>
                        📍 ${r.gemeente}
                    </p>


                    <p>
                        🍴 ${r.keuken || ""}
                    </p>

                </div>

            `;

        }
    );

}


/* =====================================================
   GOOGLE MAPS
===================================================== */

function openGoogleMaps(){

    if(!huidigRestaurant){
        return;
    }


    let zoekterm =
        huidigRestaurant.naam +
        " " +
        huidigRestaurant.gemeente;


    let url =
        "https://www.google.com/maps/search/?api=1&query="
        +
        encodeURIComponent(
            zoekterm
        );


    window.open(
        url,
        "_blank"
    );

}


/* =====================================================
   NIEUW RESTAURANT
===================================================== */

function nieuwRestaurant(){

    bewerkModus = false;

    restaurantFormLeegmaken();

    restaurantFormTitel("nieuweHorecazaakTitel");

    let formulier =
        document.getElementById("nieuwRestaurantForm");

    formulier.classList.remove("hidden");

    formulier.scrollIntoView({behavior: "smooth", block: "start"});

}


/* =====================================================
   KEUKEN GEWIJZIGD
===================================================== */

function keukenGewijzigd(){

    let keuze =
        document
            .getElementById(
                "keukenSelect"
            )
            .value;


    let veld =
        document.getElementById(
            "andereKeuken"
        );


    if(
        keuze === "Andere"
    ){

        veld
            .classList
            .remove("hidden");

    }
    else{

        veld
            .classList
            .add("hidden");

        veld.value = "";

    }

}


/* =====================================================
   KEUKENWAARDE
===================================================== */

function keukenWaarde(){

    let keuze =
        document
            .getElementById(
                "keukenSelect"
            )
            .value;


    if(
        keuze === "Andere"
    ){

        return document
            .getElementById(
                "andereKeuken"
            )
            .value;

    }


    return keuze;

}


/* =====================================================
   RESTAURANTFOTO'S TOEVOEGEN
===================================================== */

function restaurantFotosToevoegen(
    event
){

    if(!huidigRestaurant){
        return;
    }


    let bestanden =
        event.target.files;


    Array.from(
        bestanden
    ).forEach(
        function(bestand){

            let reader =
                new FileReader();


            reader.onload =
                function(e){

                    let foto = {

                        restaurantId:
                            huidigRestaurant.id,

                        data:
                            e.target.result,

                        datum:
                            new Date()
                                .toISOString()

                    };


                    fotoRestaurantOpslaan(
                        foto,
                        function(){

                            toonRestaurantFotos();

                        }
                    );

                };


            reader.readAsDataURL(
                bestand
            );

        }
    );


    // Input leegmaken zodat
    // dezelfde foto opnieuw gekozen kan worden

    event.target.value = "";

}


/* =====================================================
   RESTAURANTFOTO'S TONEN
===================================================== */

function toonRestaurantFotos(){

    if(!huidigRestaurant){
        return;
    }


    let container =
        document.getElementById(
            "restaurantFotos"
        );


    container.innerHTML = "";


    /* v2.18: geen foto's = geen sectie (geen titel,
       geen lege ruimte). Sectie verschijnt pas zodra
       er minstens één foto is. */
    let sectie =
        document.getElementById(
            "fotosSectie"
        );

    if(sectie){
        sectie.classList.add("hidden");
    }


    fotosRestaurantOphalen(
        huidigRestaurant.id,
        function(fotos){

            if(sectie){
                sectie.classList.toggle(
                    "hidden",
                    !fotos || fotos.length === 0
                );
            }

            fotos.forEach(
                function(foto){

                    container.innerHTML += `

                        <div
                            class="foto-item"
                            onclick="toonGroteFoto('${foto.data}')"
                        >

                            <img
                                src="${foto.data}"
                            >

                            <button
                                type="button"
                                class="foto-verwijder"
                                title="${t("fotoVerwijderen")}"
                                aria-label="${t("fotoVerwijderen")}"
                                onclick="event.stopPropagation(); restaurantFotoVerwijderen(${foto.id})"
                            >
                                🗑
                            </button>

                        </div>

                    `;

                }
            );

        }
    );

}


/* =====================================================
   RESTAURANTFOTO VERWIJDEREN
===================================================== */

function restaurantFotoVerwijderen(
    id
){

    if(
        typeof syncVerwijderenToegestaan === "function" &&
        !syncVerwijderenToegestaan()
    ){
        return;
    }

    let bevestiging =
        confirm(
            t(
                "fotoVerwijderenBevestiging"
            )
        );


    if(!bevestiging){
        return;
    }


    fotoRestaurantVerwijderen(
        id
    );


    setTimeout(
        function(){

            toonRestaurantFotos();

        },
        100
    );

}


/* =====================================================
   GROTE FOTO TONEN
===================================================== */

function toonGroteFoto(
    data
){

    let modal =
        document.getElementById(
            "fotoModal"
        );


    let groteFoto =
        document.getElementById(
            "groteFoto"
        );


    groteFoto.src =
        data;


    modal
        .classList
        .remove("hidden");

}


/* =====================================================
   GROTE FOTO SLUITEN
===================================================== */

function sluitGroteFoto(){

    let modal =
        document.getElementById(
            "fotoModal"
        );


    let groteFoto =
        document.getElementById(
            "groteFoto"
        );


    modal
        .classList
        .add("hidden");


    groteFoto.src =
        "";

}


/* =====================================================
   WENSLIJST: NOG TE BEZOEKEN (v2.12)
   ===================================================== */

function updateWenslijstKnop(){

    let knop =
        document.getElementById("wenslijstKnop");

    let badge =
        document.getElementById("detailWenslijstBadge");

    let opLijst = !!(
        huidigRestaurant &&
        huidigRestaurant.wenslijst === true
    );

    if(knop){
        knop.innerHTML = opLijst
            ? t("wenslijstVerwijderen")
            : t("wenslijstToevoegen");
    }

    if(badge){
        badge.textContent = opLijst
            ? "📌 " + t("wenslijst")
            : "";
        badge.classList.toggle("hidden", !opLijst);
    }

}


function wenslijstWisselen(){

    if(!huidigRestaurant){
        return;
    }

    /* Toevoegen/wijzigen mag ook een lid (Romina);
       dit is geen verwijdering. */
    huidigRestaurant.wenslijst =
        huidigRestaurant.wenslijst !== true;

    restaurantAanpassen(huidigRestaurant);

    let index = restaurants.findIndex(
        r => r.id === huidigRestaurant.id
    );

    if(index !== -1){
        restaurants[index] = huidigRestaurant;
    }

    updateWenslijstKnop();
    toonRestaurants();

}


/* =====================================================
   DELEN (v2.12)
   ===================================================== */

function deelUrl(restaurant){

    let lat = Number(restaurant.lat);
    let lng = Number(restaurant.lng);

    let query =
        restaurant.lat !== null &&
        restaurant.lat !== undefined &&
        restaurant.lng !== null &&
        restaurant.lng !== undefined &&
        isFinite(lat) && isFinite(lng)
            ? lat + "," + lng
            : (
                (restaurant.naam || "") + " " +
                (restaurant.gemeente || "")
            ).trim();

    return "https://www.google.com/maps/search/" +
        "?api=1&query=" + encodeURIComponent(query);

}


function deelTekstVoor(restaurant){

    let tekst = t("deelTekst")
        .replace("{naam}", restaurant.naam || "")
        .replace(
            "{gemeente}",
            restaurant.gemeente || ""
        );

    if(!restaurant.gemeente){
        tekst = tekst.replace(" ()", "");
    }

    return tekst;

}


function deelStatusTonen(tekst){

    ["deelStatus", "wenslijstDeelStatus"]
        .forEach(function(id){

            let status =
                document.getElementById(id);

            if(status){
                status.textContent = tekst || "";
                status.classList.toggle(
                    "hidden", !tekst
                );
            }

        });

}


async function deelRestaurant(id){

    let restaurant =
        id === null || id === undefined
            ? huidigRestaurant
            : restaurants.find(
                r => Number(r.id) === Number(id)
            );

    if(!restaurant){
        return "mislukt";
    }

    let tekst = deelTekstVoor(restaurant);
    let url = deelUrl(restaurant);

    if(
        typeof navigator !== "undefined" &&
        navigator.share
    ){

        try{

            await navigator.share({
                title: restaurant.naam || "",
                text: tekst,
                url: url
            });

            return "gedeeld";

        }
        catch(fout){

            if(
                fout &&
                fout.name === "AbortError"
            ){
                return "geannuleerd";
            }

            /* Anders: val terug op kopiëren. */

        }

    }

    let volledig = tekst + "\n" + url;
    let gekopieerd = false;

    if(
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        navigator.clipboard.writeText
    ){

        try{
            await navigator.clipboard.writeText(
                volledig
            );
            gekopieerd = true;
        }
        catch(fout){}

    }

    if(!gekopieerd &&
        typeof document !== "undefined"){

        let veld =
            document.createElement("textarea");

        veld.value = volledig;
        veld.style.position = "fixed";
        veld.style.opacity = "0";
        document.body.appendChild(veld);
        veld.select();

        try{
            gekopieerd =
                document.execCommand("copy");
        }
        catch(fout){}

        veld.remove();

    }

    if(gekopieerd){

        deelStatusTonen(t("deelGekopieerd"));

        /* Vanuit de lijst is de detail-status niet
           zichtbaar: dan een melding. */
        if(
            id !== null && id !== undefined &&
            typeof alert === "function"
        ){
            alert(t("deelGekopieerd"));
        }

        return "gekopieerd";

    }

    deelStatusTonen(volledig);

    return "mislukt";

}
