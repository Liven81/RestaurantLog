/* =====================================================
   STATISTIEKEN (v2.11)
   Puur berekend uit lokale data; werkt ook uitgelogd.
===================================================== */

function statsDatum(datum){

    if(!datum){
        return null;
    }

    let delen = String(datum).split("-");

    if(delen.length < 3){
        return null;
    }

    let jaar = Number(delen[0]);
    let maand = Number(delen[1]);
    let dag = Number(delen[2]);

    if(!jaar || !maand || !dag){
        return null;
    }

    return { jaar: jaar, maand: maand, dag: dag,
             tekst: String(datum).slice(0, 10) };

}


function berekenStatistieken(
    alleRestaurants, alleBezoeken, aantalFotos, nu
){

    nu = nu || new Date();

    let ditJaar = nu.getFullYear();

    /* Wenslijstzaken (nog te bezoeken, v2.14) tellen
       niet mee in de totalen: die gaan over de
       bezochte/log-zaken. Hun aantal tonen we apart. */
    let totaalWenslijst = (alleRestaurants || [])
        .filter(function(r){
            return r.wenslijst === true &&
                r.verborgen !== true;
        }).length;

    let restaurants = (alleRestaurants || []).filter(
        function(r){
            return r.verborgen !== true &&
                r.wenslijst !== true;
        }
    );

    let perId = {};

    restaurants.forEach(function(r){
        perId[String(r.id)] = r;
    });

    /* Alleen bezoeken bij een bestaande, niet-verborgen
       zaak tellen mee. */
    let bezoeken = (alleBezoeken || []).filter(
        function(b){
            return !!perId[String(b.restaurantId)];
        }
    );

    let perRestaurant = {};
    let perJaar = {};
    let perMaandDitJaar = {};
    let perKeuken = {};
    let perGemeente = {};
    let eersteBezoek = {};
    let laatsteBezoek = {};
    let bezoekenDitJaar = 0;
    let bezoekenVorigJaar = 0;

    bezoeken.forEach(function(b){

        let id = String(b.restaurantId);
        let restaurant = perId[id];

        perRestaurant[id] =
            (perRestaurant[id] || 0) + 1;

        let keuken = (restaurant.keuken || "").trim();
        let gemeente =
            (restaurant.gemeente || "").trim();

        if(keuken){
            perKeuken[keuken] =
                (perKeuken[keuken] || 0) + 1;
        }

        if(gemeente){
            perGemeente[gemeente] =
                (perGemeente[gemeente] || 0) + 1;
        }

        let datum = statsDatum(b.datum);

        if(!datum){
            return;
        }

        perJaar[datum.jaar] =
            (perJaar[datum.jaar] || 0) + 1;

        if(datum.jaar === ditJaar){
            bezoekenDitJaar++;
            perMaandDitJaar[datum.maand] =
                (perMaandDitJaar[datum.maand] || 0) + 1;
        }

        if(datum.jaar === ditJaar - 1){
            bezoekenVorigJaar++;
        }

        if(
            !eersteBezoek[id] ||
            datum.tekst < eersteBezoek[id]
        ){
            eersteBezoek[id] = datum.tekst;
        }

        if(
            !laatsteBezoek[id] ||
            datum.tekst > laatsteBezoek[id]
        ){
            laatsteBezoek[id] = datum.tekst;
        }

    });

    function topUitMap(map){

        let beste = null;

        Object.keys(map).forEach(function(sleutel){

            if(
                !beste ||
                map[sleutel] > beste.aantal ||
                (
                    map[sleutel] === beste.aantal &&
                    sleutel.localeCompare(beste.naam) < 0
                )
            ){
                beste = {
                    naam: sleutel,
                    aantal: map[sleutel]
                };
            }

        });

        return beste;

    }

    let meestBezocht = Object.keys(perRestaurant)
        .map(function(id){
            return {
                restaurant: perId[id],
                aantal: perRestaurant[id]
            };
        })
        .sort(function(a, b){
            return b.aantal - a.aantal ||
                (a.restaurant.naam || "").localeCompare(
                    b.restaurant.naam || ""
                );
        })
        .slice(0, 5);

    /* Langst niet bezocht: alleen zaken mét bezoek;
       wenslijstzaken (nog te bezoeken) tellen niet mee. */
    let langstNietBezocht = restaurants
        .filter(function(r){
            return r.wenslijst !== true &&
                !!laatsteBezoek[String(r.id)];
        })
        .map(function(r){
            return {
                restaurant: r,
                laatste: laatsteBezoek[String(r.id)]
            };
        })
        .sort(function(a, b){
            return a.laatste < b.laatste ? -1 :
                a.laatste > b.laatste ? 1 : 0;
        })
        .slice(0, 3);

    /* Nieuwe zaken dit jaar = eerste bezoek dit jaar
       (er is geen aanmaakdatum op een zaak). */
    let nieuwDitJaar = restaurants
        .filter(function(r){

            let eerste =
                eersteBezoek[String(r.id)];

            return eerste &&
                Number(eerste.slice(0, 4)) === ditJaar;

        })
        .sort(function(a, b){
            return (a.naam || "").localeCompare(
                b.naam || ""
            );
        });

    let jaren = Object.keys(perJaar)
        .map(Number)
        .sort(function(a, b){ return a - b; })
        .map(function(jaar){
            return {
                jaar: jaar,
                aantal: perJaar[jaar]
            };
        });

    let maanden = [];

    for(let maand = 1; maand <= 12; maand++){
        maanden.push({
            maand: maand,
            aantal: perMaandDitJaar[maand] || 0
        });
    }

    return {
        totaalRestaurants: restaurants.length,
        totaalBezoeken: bezoeken.length,
        totaalFavorieten: restaurants.filter(
            function(r){ return r.favoriet === true; }
        ).length,
        totaalFotos: aantalFotos || 0,
        totaalWenslijst: totaalWenslijst,
        ditJaar: ditJaar,
        bezoekenDitJaar: bezoekenDitJaar,
        bezoekenVorigJaar: bezoekenVorigJaar,
        jaren: jaren,
        maanden: maanden,
        meestBezocht: meestBezocht,
        favorieteKeuken: topUitMap(perKeuken),
        favorieteGemeente: topUitMap(perGemeente),
        langstNietBezocht: langstNietBezocht,
        nieuwDitJaar: nieuwDitJaar
    };

}


function statsEsc(tekst){

    return String(tekst === null ||
        tekst === undefined ? "" : tekst)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

}


function statsTekst(sleutel, waarden){

    let tekst = t(sleutel);

    Object.keys(waarden || {}).forEach(
        function(sleutelWaarde){
            tekst = tekst.replace(
                "{" + sleutelWaarde + "}",
                waarden[sleutelWaarde]
            );
        }
    );

    return tekst;

}


function statsBalken(rijen){

    let max = 0;

    rijen.forEach(function(rij){
        if(rij.aantal > max){
            max = rij.aantal;
        }
    });

    return rijen.map(function(rij){

        let breedte = max > 0
            ? Math.round(rij.aantal / max * 100)
            : 0;

        return '<div class="stats-balk-rij">' +
            '<span class="stats-balk-label">' +
                statsEsc(rij.label) +
            '</span>' +
            '<span class="stats-balk-spoor">' +
                '<span class="stats-balk" style="width:' +
                    breedte + '%"></span>' +
            '</span>' +
            '<span class="stats-balk-aantal">' +
                rij.aantal +
            '</span>' +
        '</div>';

    }).join("");

}


function statsRestaurantRij(restaurant, rechts){

    return '<button type="button" ' +
        'class="stats-restaurant-rij" ' +
        'onclick="openRestaurant(' +
            Number(restaurant.id) + ')">' +
        '<span class="stats-restaurant-naam">' +
            statsEsc(restaurant.naam) +
            (restaurant.gemeente
                ? ' <span class="gemeente">' +
                    statsEsc(restaurant.gemeente) +
                  '</span>'
                : "") +
        '</span>' +
        '<span class="stats-restaurant-rechts">' +
            statsEsc(rechts) +
        '</span>' +
    '</button>';

}


function toonStatistieken(){

    let inhoud =
        document.getElementById("statistiekenInhoud");

    if(!inhoud){
        return;
    }

    alleBezoekenOphalen(function(bezoeken){

        alleRestaurantFotosOphalen(
            function(fotosRestaurant){

                alleBezoekFotosOphalen(
                    function(fotosBezoek){

                        let stats =
                            berekenStatistieken(
                                restaurants,
                                bezoeken,
                                fotosRestaurant.length +
                                    fotosBezoek.length
                            );

                        inhoud.innerHTML =
                            statsHtml(stats);

                    }
                );

            }
        );

    });

}


function statsHtml(stats){

    if(
        stats.totaalRestaurants === 0 &&
        stats.totaalBezoeken === 0 &&
        !stats.totaalWenslijst
    ){
        return '<p class="geen-resultaten">' +
            statsEsc(t("statsLeeg")) + '</p>';
    }

    let html = "";

    /* Totalen */
    html += '<div class="stats-totalen">' +
        [
            [stats.totaalRestaurants,
                t("statsZaken")],
            [stats.totaalBezoeken,
                t("statsBezoeken")],
            [stats.totaalFavorieten,
                t("statsFavorieten")],
            [stats.totaalFotos,
                t("statsFotos")],
            [stats.totaalWenslijst || 0,
                "📌 " + t("statsWenslijst")]
        ].map(function(paar){
            return '<div class="stats-totaal">' +
                '<strong>' + paar[0] + '</strong>' +
                '<span>' + statsEsc(paar[1]) +
                '</span></div>';
        }).join("") +
    '</div>';

    /* Dit jaar tegenover vorig jaar */
    let verschil =
        stats.bezoekenDitJaar -
        stats.bezoekenVorigJaar;

    html += '<div class="card stats-kaart">' +
        '<h3>' + statsEsc(statsTekst(
            "statsDitJaarTitel",
            { jaar: stats.ditJaar }
        )) + '</h3>' +
        '<p>' + statsEsc(statsTekst(
            "statsDitJaarTekst",
            {
                ditJaar: stats.bezoekenDitJaar,
                jaar: stats.ditJaar,
                vorigJaar: stats.bezoekenVorigJaar,
                vorigJaarNr: stats.ditJaar - 1,
                verschil: (verschil > 0 ? "+" : "") +
                    verschil
            }
        )) + '</p>' +
        '<p>' + statsEsc(statsTekst(
            "statsNieuwDitJaar",
            {
                aantal: stats.nieuwDitJaar.length,
                jaar: stats.ditJaar
            }
        )) + '</p>';

    stats.nieuwDitJaar.forEach(function(r){
        html += statsRestaurantRij(r, "");
    });

    html += '</div>';

    /* Bezoeken per jaar */
    if(stats.jaren.length > 0){

        html += '<div class="card stats-kaart">' +
            '<h3>' + statsEsc(t("statsPerJaar")) +
            '</h3>' +
            statsBalken(stats.jaren.map(
                function(rij){
                    return {
                        label: String(rij.jaar),
                        aantal: rij.aantal
                    };
                }
            )) +
        '</div>';

    }

    /* Bezoeken per maand dit jaar */
    html += '<div class="card stats-kaart">' +
        '<h3>' + statsEsc(statsTekst(
            "statsPerMaand",
            { jaar: stats.ditJaar }
        )) + '</h3>' +
        statsBalken(stats.maanden.map(
            function(rij){

                let label = new Date(
                    stats.ditJaar, rij.maand - 1, 1
                ).toLocaleDateString(
                    huidigeTaal || "nl",
                    { month: "short" }
                );

                return {
                    label: label,
                    aantal: rij.aantal
                };

            }
        )) +
    '</div>';

    /* Meest bezocht */
    if(stats.meestBezocht.length > 0){

        html += '<div class="card stats-kaart">' +
            '<h3>' + statsEsc(t("statsMeestBezocht")) +
            '</h3>';

        stats.meestBezocht.forEach(function(item){
            html += statsRestaurantRij(
                item.restaurant,
                item.aantal + "×"
            );
        });

        html += '</div>';

    }

    /* Favoriete keuken en gemeente */
    if(stats.favorieteKeuken ||
        stats.favorieteGemeente){

        html += '<div class="card stats-kaart">';

        if(stats.favorieteKeuken){
            html += '<p>' + statsEsc(statsTekst(
                "statsFavorieteKeuken",
                {
                    naam: stats.favorieteKeuken.naam,
                    aantal:
                        stats.favorieteKeuken.aantal
                }
            )) + '</p>';
        }

        if(stats.favorieteGemeente){
            html += '<p>' + statsEsc(statsTekst(
                "statsFavorieteGemeente",
                {
                    naam:
                        stats.favorieteGemeente.naam,
                    aantal:
                        stats.favorieteGemeente.aantal
                }
            )) + '</p>';
        }

        html += '</div>';

    }

    /* Langst niet bezocht */
    if(stats.langstNietBezocht.length > 0){

        html += '<div class="card stats-kaart">' +
            '<h3>' + statsEsc(
                t("statsLangstNietBezocht")
            ) + '</h3>';

        stats.langstNietBezocht.forEach(
            function(item){

                let datumTekst =
                    typeof datumFormaat === "function"
                        ? datumFormaat(item.laatste)
                        : item.laatste;

                html += statsRestaurantRij(
                    item.restaurant,
                    datumTekst
                );

            }
        );

        html += '</div>';

    }

    return html;

}
