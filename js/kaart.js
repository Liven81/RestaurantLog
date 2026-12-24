let map;
let kaartMarkers = [];


/* =====================================================
   GROTE RESTAURANTKAART
   ===================================================== */

function toonKaart() {

    if (map) {

        setTimeout(function () {

            map.invalidateSize();

        }, 100);

        /* Markers telkens verversen, zodat zaken die
           intussen op/van de wenslijst gingen (v2.14)
           kloppen. */
        laadRestaurantsOpKaart();

        return;
    }


    // Kaart opent standaard rond België

    map = L.map("map").setView(
        [50.85, 4.35],
        8
    );


    L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            attribution: "© OpenStreetMap"
        }
    ).addTo(map);


    laadRestaurantsOpKaart();

}


/* =====================================================
   RESTAURANTS OP DE KAART
   ===================================================== */

async function laadRestaurantsOpKaart() {

    // Bestaande markers verwijderen

    kaartMarkers.forEach(
        function(marker) {

            map.removeLayer(marker);

        }
    );


    kaartMarkers = [];


    alleRestaurantsOphalen(
        function(restaurants) {

            restaurants.forEach(
                function(restaurant) {

                    // Alle zaken met een bekende
                    // locatie krijgen een pin (v2.15):
                    // gewone, verborgen én
                    // wenslijstzaken, elk met een
                    // eigen pinkleur. Zonder
                    // coördinaten geen pin.

                    if (
                        restaurant.lat &&
                        restaurant.lng
                    ) {

                        plaatsMarker(
                            restaurant
                        );

                    }

                }
            );

        }
    );

}


/* =====================================================
   MARKER PLAATSEN
   ===================================================== */

/* Pinkleuren per categorie (v2.15), gelijk aan de
   legenda op de kaartpagina. */
const KAART_PIN_KLEUREN = {
    normaal: "#e67e22",
    wenslijst: "#8e44ad",
    /* Verborgen zaken krijgen bewust dezelfde
       kleur als gewone zaken (Lieven, v2.16);
       alleen de popup vermeldt "Verborgen". */
    verborgen: "#e67e22"
};


/* Categorie van een zaak op de kaart. Een zaak die
   tegelijk verborgen én wenslijst is, krijgt de
   wenslijstkleur: "nog te bezoeken" is de actievere
   status. */
function kaartCategorie(restaurant) {

    if (restaurant.wenslijst === true) {
        return "wenslijst";
    }

    if (restaurant.verborgen === true) {
        return "verborgen";
    }

    return "normaal";

}


function kaartPinIcoon(kleur) {

    return L.divIcon({
        className: "kaart-pin",
        html:
            '<svg width="28" height="40" viewBox="0 0 28 40" ' +
            'xmlns="http://www.w3.org/2000/svg">' +
            '<path d="M14 0C6.3 0 0 6.3 0 14c0 10.5 14 26 14 26s14-15.5 14-26C28 6.3 21.7 0 14 0z" ' +
            'fill="' + kleur + '" stroke="#ffffff" stroke-width="2"/>' +
            '<circle cx="14" cy="14" r="5.5" fill="#ffffff"/>' +
            "</svg>",
        iconSize: [28, 40],
        iconAnchor: [14, 40],
        popupAnchor: [0, -36]
    });

}


function kaartOntsnap(tekst) {

    return String(tekst == null ? "" : tekst)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

}


function plaatsMarker(restaurant) {

    let categorie =
        kaartCategorie(restaurant);

    let marker =
        L.marker(
            [
                restaurant.lat,
                restaurant.lng
            ],
            {
                icon: kaartPinIcoon(
                    KAART_PIN_KLEUREN[categorie]
                )
            }
        ).addTo(map);


    let categorieLabel = "";

    if (categorie === "wenslijst") {
        categorieLabel =
            "<br>📌 " + t("kaartLegendaWenslijst");
    }
    else if (categorie === "verborgen") {
        categorieLabel =
            "<br>👁️ " + t("kaartLegendaVerborgen");
    }


    marker.bindPopup(

        "<b>" +
        kaartOntsnap(restaurant.naam) +
        "</b><br>" +
        kaartOntsnap(restaurant.gemeente) +
        categorieLabel +
        '<br><a href="#" onclick="openRestaurant(' +
        restaurant.id +
        '); return false;">' +
        t("kaartBekijkZaak") +
        "</a>"

    );


    kaartMarkers.push(
        marker
    );

}


/* =====================================================
   LOCATIE INSTELLEN
   ===================================================== */

async function locatieInstellen() {

    if (!huidigRestaurant) {

        return;

    }


    let zoekterm =
        huidigRestaurant.naam +
        " " +
        huidigRestaurant.gemeente;


    let url =
        "https://nominatim.openstreetmap.org/search" +
        "?format=json" +
        "&limit=5" +
        "&q=" +
        encodeURIComponent(
            zoekterm
        );


    try {

        let response =
            await fetch(url);


        let resultaten =
            await response.json();


        if (
            resultaten.length === 0
        ) {

            toonHandmatigAdres();

            return;

        }


        toonLocatieResultaten(
            resultaten
        );


    }
    catch(error) {

        console.error(
            "Fout bij zoeken locatie:",
            error
        );


        toonHandmatigAdres();

    }

}


/* =====================================================
   GEVONDEN LOCATIES TONEN
   ===================================================== */

function toonLocatieResultaten(
    resultaten
) {

    verwijderLocatieBlok();


    let blok =
        document.createElement(
            "div"
        );


    blok.id =
        "locatieResultaten";


    blok.className =
        "card";


    blok.innerHTML =
        "<h3>" +
        t("kaartKiesLocatie") +
        "</h3>" +

        "<p>" +
        t("kaartKiesLocatieUitleg") +
        "</p>";


    resultaten.forEach(
        function(resultaat) {

            let knop =
                document.createElement(
                    "button"
                );


            knop.innerHTML =
                "📍 " +
                resultaat.display_name;


            knop.onclick =
                function() {

                    bevestigLocatie(
                        resultaat
                    );

                };


            blok.appendChild(
                knop
            );

        }
    );


    // Mogelijkheid om zelf een adres in te geven

    let handmatig =
        document.createElement(
            "button"
        );


    handmatig.innerHTML =
        t("straatHuisnummer");


    handmatig.onclick =
        function() {

            toonHandmatigAdres();

        };


    blok.appendChild(
        handmatig
    );


    voegLocatieBlokToe(
        blok
    );

}


/* =====================================================
   HANDMATIG ADRES INGEVEN
   ===================================================== */

function toonHandmatigAdres() {

    verwijderLocatieBlok();


    let blok =
        document.createElement(
            "div"
        );


    blok.id =
        "locatieResultaten";


    blok.className =
        "card";


    blok.innerHTML = `

        <h3>${t("locatieIngeven")}</h3>

        <p>
            ${t("adresRestaurant")}
        </p>

        <label>
            ${t("straat")}
        </label>

        <input
            id="locatieStraat"
            placeholder="${t("voorbeeldZeedijk")}"
        >

        <label>
            ${t("huisnummer")}
        </label>

        <input
            id="locatieHuisnummer"
            placeholder="${t("voorbeeldHuisnummer")}"
        >

        <label>
            ${t("gemeente")}
        </label>

        <input
            id="locatieGemeente"
            value="${huidigRestaurant.gemeente || ""}"
        >

        <button
            onclick="zoekHandmatigAdres()"
        >
            ${t("zoekAdres")}
        </button>

        <button
            onclick="locatieInstellen()"
        >
            ${t("zoekRestaurantOpnieuw")}
        </button>

    `;


    voegLocatieBlokToe(
        blok
    );

}


/* =====================================================
   HANDMATIG ADRES ZOEKEN
   ===================================================== */

async function zoekHandmatigAdres() {

    let straat =
        document.getElementById(
            "locatieStraat"
        ).value.trim();


    let huisnummer =
        document.getElementById(
            "locatieHuisnummer"
        ).value.trim();


    let gemeente =
        document.getElementById(
            "locatieGemeente"
        ).value.trim();


    if (
        straat === "" ||
        huisnummer === "" ||
        gemeente === ""
    ) {

        alert(
            t("vulAdresIn")
        );

        return;

    }


    let zoekterm =
        straat +
        " " +
        huisnummer +
        ", " +
        gemeente;


    let url =
        "https://nominatim.openstreetmap.org/search" +
        "?format=json" +
        "&limit=5" +
        "&q=" +
        encodeURIComponent(
            zoekterm
        );


    try {

        let response =
            await fetch(url);


        let resultaten =
            await response.json();


        if (
            resultaten.length === 0
        ) {

            alert(
                t("adresNietGevonden")
            );

            return;

        }


        toonAdresResultaten(
            resultaten
        );

    }
    catch(error) {

        console.error(
            "Fout bij zoeken adres:",
            error
        );


        alert(
            t("foutZoekenAdres")
        );

    }

}


/* =====================================================
   ADRESRESULTATEN TONEN
   ===================================================== */

function toonAdresResultaten(
    resultaten
) {

    verwijderLocatieBlok();


    let blok =
        document.createElement(
            "div"
        );


    blok.id =
        "locatieResultaten";


    blok.className =
        "card";


    blok.innerHTML =
        "<h3>" +
        t("adresGevonden") +
        "</h3>" +

        "<p>" +
        t("kiesJuisteAdres") +
        "</p>";


    resultaten.forEach(
        function(resultaat) {

            let knop =
                document.createElement(
                    "button"
                );


            knop.innerHTML =
                "📍 " +
                resultaat.display_name;


            knop.onclick =
                function() {

                    bevestigLocatie(
                        resultaat
                    );

                };


            blok.appendChild(
                knop
            );

        }
    );


    voegLocatieBlokToe(
        blok
    );

}


/* =====================================================
   LOCATIE BEVESTIGEN
   ===================================================== */

function bevestigLocatie(
    resultaat
) {

    if (!huidigRestaurant) {

        return;

    }


    let bevestiging =
        confirm(

            t("locatieGebruiken") +
            "\n\n" +
            resultaat.display_name

        );


    if (!bevestiging) {

        return;

    }


    huidigRestaurant.lat =
        parseFloat(
            resultaat.lat
        );


    huidigRestaurant.lng =
        parseFloat(
            resultaat.lon
        );


    restaurantAanpassen(
        huidigRestaurant
    );


    let index =
        restaurants.findIndex(
            function(r) {

                return (
                    r.id ===
                    huidigRestaurant.id
                );

            }
        );


    if (index !== -1) {

        restaurants[index] =
            huidigRestaurant;

    }


    verwijderLocatieBlok();


    alert(
        t("locatieOpgeslagen")
    );

}


/* =====================================================
   HULPFUNCTIES
   ===================================================== */

function voegLocatieBlokToe(
    blok
) {

    let detail =
        document.getElementById(
            "detailPage"
        );


    let detailCard =
        detail.querySelector(
            ".detail-card"
        );


    detailCard.appendChild(
        blok
    );

}


function verwijderLocatieBlok() {

    let bestaand =
        document.getElementById(
            "locatieResultaten"
        );


    if (bestaand) {

        bestaand.remove();

    }

}
