/* =====================================================
   RESTAURANTS
===================================================== */


/* =====================================================
   RESTAURANTLIJST TONEN
===================================================== */

function toonRestaurants(){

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


    // Filteren op naam of gemeente
    // Verborgen horecazaken worden niet getoond

    let gefilterdeRestaurants =
        restaurants.filter(
            function(r){

                if(r.verborgen === true){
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
            false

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

        toonRestaurants();

    }

    else{

        restaurantOpslaan(
            restaurant,
            function(nieuwRestaurant){

                restaurants.push(
                    nieuwRestaurant
                );


                toonRestaurants();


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

    toonBezoeken();

    toonRestaurantFotos();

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


/* =====================================================
   RESTAURANT BEWERKEN
===================================================== */

function bewerken(){

    if(!huidigRestaurant){
        return;
    }


    bewerkModus =
        true;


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

    document
        .getElementById(
            "keukenSelect"
        )
        .value =
        huidigRestaurant.keuken;


    toonPagina(
        "restaurantsPage"
    );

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
                r.verborgen !== true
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

    document
        .getElementById(
            "nieuwRestaurantForm"
        )
        .classList
        .remove("hidden");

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


    fotosRestaurantOphalen(
        huidigRestaurant.id,
        function(fotos){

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
                                class="foto-verwijder"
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
   SNEL BEZOEK REGISTREREN (idee 4)
   Knop op de horecapagina -> zaak kiezen (zoekbaar)
   -> nieuw-bezoekformulier met vandaag ingevuld.
   ===================================================== */

function snelBezoekTonen(){

    let paneel =
        document.getElementById("snelBezoekPaneel");

    if(!paneel){
        return;
    }

    let openen =
        paneel.classList.contains("hidden");

    paneel.classList.toggle("hidden", !openen);

    if(openen){

        let zoek =
            document.getElementById("snelBezoekZoek");

        if(zoek){
            zoek.value = "";
        }

        snelBezoekLijstTonen();

    }

}

function snelBezoekLijstTonen(){

    let container =
        document.getElementById("snelBezoekLijst");

    if(!container){
        return;
    }

    let zoekveld =
        document.getElementById("snelBezoekZoek");

    let zoekterm =
        zoekveld
            ? zoekveld.value.toLowerCase().trim()
            : "";

    container.innerHTML = "";

    let kandidaten = restaurants
        .filter(function(r){

            if(r.verborgen === true){
                return false;
            }

            return (
                (r.naam || "").toLowerCase()
                    .includes(zoekterm) ||
                (r.gemeente || "").toLowerCase()
                    .includes(zoekterm)
            );

        })
        .sort(function(a, b){
            return a.naam.localeCompare(b.naam);
        });

    if(kandidaten.length === 0){

        let leeg = document.createElement("p");
        leeg.className = "geen-resultaten";
        leeg.textContent = t("geenResultaten");
        container.appendChild(leeg);

    }

    kandidaten.forEach(function(r){

        let knop = document.createElement("button");
        knop.type = "button";
        knop.className = "snel-bezoek-zaak";
        knop.textContent =
            r.naam +
            (r.gemeente ? " — " + r.gemeente : "");
        knop.onclick = function(){
            snelBezoekKiezen(r.id);
        };
        container.appendChild(knop);

    });

    let nieuwKnop = document.createElement("button");
    nieuwKnop.type = "button";
    nieuwKnop.className = "snel-bezoek-nieuw primair";
    nieuwKnop.textContent = t("nieuweHorecazaak");
    nieuwKnop.onclick = function(){

        document
            .getElementById("snelBezoekPaneel")
            .classList
            .add("hidden");

        nieuwRestaurant();

    };
    container.appendChild(nieuwKnop);

}

function snelBezoekKiezen(id){

    document
        .getElementById("snelBezoekPaneel")
        .classList
        .add("hidden");

    openRestaurant(id);

    if(
        huidigRestaurant &&
        Number(huidigRestaurant.id) === Number(id)
    ){

        nieuwBezoek();

        let formulier =
            document.getElementById("nieuwBezoekForm");

        if(formulier && formulier.scrollIntoView){
            formulier.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        }

    }

}
