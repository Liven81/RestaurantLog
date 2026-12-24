
/* =====================================================
   BEZOEKEN
   ===================================================== */

let uploadBezig = {};


/* =====================================================
   NIET-OPGESLAGEN BEZOEK WAARSCHUWING (idee 8)
   Snapshot van het formulier bij openen; wijkt de
   inhoud af en navigeert de gebruiker weg zonder
   opslaan, dan eerst bevestigen.
   ===================================================== */

let bezoekFormSnapshot = null;
let bezoekFotoGekozen = false;

function bezoekFormWaarden(){

    let datum = document.getElementById("bezoekDatum");
    let score = document.getElementById("bezoekScore");
    let opmerking =
        document.getElementById("bezoekOpmerking");

    return [
        datum ? datum.value : "",
        TOON_SCORE && score ? score.value : "",
        opmerking ? opmerking.value : ""
    ].join("|");

}

function bezoekFormSnapshotNemen(){

    bezoekFormSnapshot = bezoekFormWaarden();
    bezoekFotoGekozen = false;

}

function bezoekFormReset(){

    bezoekFormSnapshot = null;
    bezoekFotoGekozen = false;

}

function bezoekFormIsVuile(){

    let formulier =
        document.getElementById("nieuwBezoekForm");

    if(
        !formulier ||
        formulier.classList.contains("hidden") ||
        bezoekFormSnapshot === null
    ){
        return false;
    }

    return bezoekFotoGekozen ||
        bezoekFormWaarden() !== bezoekFormSnapshot;

}

/* true = weggaan mag; false = gebruiker blijft. */
function bezoekFormulierMagWeg(){

    if(!bezoekFormIsVuile()){
        return true;
    }

    if(confirm(t("bezoekNietOpgeslagen"))){
        bezoekFormReset();
        return true;
    }

    return false;

}

/* Foto gekozen in het formulier telt als wijziging. */
document.addEventListener("change", function(event){

    if(
        event.target &&
        event.target.type === "file" &&
        String(event.target.id || "")
            .indexOf("fotoBezoekInput") === 0 &&
        event.target.files &&
        event.target.files.length > 0
    ){
        bezoekFotoGekozen = true;
    }

});

/* Pagina sluiten/herladen met vuil formulier. */
window.addEventListener("beforeunload", function(event){

    if(bezoekFormIsVuile()){
        event.preventDefault();
        event.returnValue = "";
    }

});


/* =====================================================
   DATUMFORMAAT
   ===================================================== */

function datumFormaat(datum){

    let d =
        new Date(datum);

    let taalCode =
        huidigeTaal === "fr"
            ? "fr-BE"
            : huidigeTaal === "en"
                ? "en-GB"
                : "nl-BE";

    return d.toLocaleDateString(
        taalCode,
        {
            day: "2-digit",
            month: "short",
            year: "numeric"
        }
    );

}

/* =====================================================
   SCORE STERREN
   ===================================================== */


function scoreKiezen(score){

    let veld =
        document.getElementById(
            "bezoekScore"
        );

    if(!veld){
        return;
    }


    veld.value =
        score;


    scoreSterrenTonen(
        score
    );

}

function scoreSterKiezen(sterNummer){

    scoreKiezen(
        sterNummer
    );

}

function halveSterToevoegen(){

    let veld =
        document.getElementById(
            "bezoekScore"
        );


    if(!veld){
        return;
    }


    let huidigeScore =
        Number(veld.value) || 0;


    /*
     * Halve ster toevoegen
     */

    if(
        huidigeScore === 0
    ){

        huidigeScore = 0.5;

    }
    else if(
        Number.isInteger(
            huidigeScore
        )
    ){

        huidigeScore += 0.5;

    }
    else{

        huidigeScore -= 0.5;

    }


    /*
     * Maximum 5
     */

    if(huidigeScore > 5){

        huidigeScore = 5;

    }


    scoreKiezen(
        huidigeScore
    );

}

/* =====================================================
   SCORE STERREN TONEN
   ===================================================== */

function scoreSterrenTonen(score){

    let sterren =
        document.querySelectorAll(
            ".score-ster"
        );

    score =
        Number(score) || 0;


    sterren.forEach(
        function(ster){

            let sterScore =
                Number(
                    ster.dataset.score
                );


            /*
             * Volledige ster
             */

            if(
                score >= sterScore
            ){

                ster.innerHTML =
                    "⭐";

            }


            /*
             * Halve ster
             */

            else if(
                score === sterScore - 0.5
            ){

                ster.innerHTML =
                    "⯨";

            }


            /*
             * Lege ster
             */

            else{

                ster.innerHTML =
                    "☆";

            }

        }
    );

}

/* =====================================================
   BEZOEKEN TONEN
   ===================================================== */

function toonBezoeken(){

    let lijst =
        document.getElementById(
            "bezoekenLijst"
        );

    if(!lijst){
        return;
    }

    if(!huidigRestaurant){
        lijst.innerHTML = "";
        return;
    }

    bezoekenOphalen(
        huidigRestaurant.id,
        function(bezoeken){

            /* Nieuwste bezoek eerst */

            bezoeken.sort(
                function(a, b){

                    return b.datum.localeCompare(
                        a.datum
                    );

                }
            );


            lijst.innerHTML = "";


            if(bezoeken.length === 0){

                lijst.innerHTML =
                    "<p class='geen-resultaten'>" +
                    t("geenBezoeken") +
                    "</p>";

                return;

            }


            bezoeken.forEach(
                function(b){

                    lijst.innerHTML += `

<div class="bezoek-card">

    <div class="bezoek-header">

        <span
            class="bezoek-datum"
            onclick="openBezoek(${b.id})"
        >
            ${datumFormaat(b.datum)}
        </span>


${TOON_SCORE ? `
<span class="bezoek-score">

    ${
        Number(b.score) === 0
            ? "☆"
            : "⭐".repeat(
                Math.floor(
                    Number(b.score)
                )
            ) +
            (
                Number(b.score) % 1 !== 0
                    ? "⯨"
                    : ""
            )
    }

</span>` : ""}


        <button
            class="verwijder-bezoek"
            onclick="event.stopPropagation(); bezoekVerwijderen(${b.id})"
            title="${t("bezoekVerwijderen")}"
        >
            🗑
        </button>

    </div>


   ${b.opmerking
    ? `<div class="opmerking-tekst">${b.opmerking}</div>`
    : ""
}


    <div
        id="fotoActie_${b.id}"
    ></div>


    <div
        id="fotoBezoek_${b.id}"
        class="foto-grid"
    ></div>

</div>

`;

                    toonBezoekFotos(
                        b.id
                    );

                }
            );

        }
    );

}


/* =====================================================
   NIEUW BEZOEK
   ===================================================== */

function nieuwBezoek(){

    if(!bezoekFormulierMagWeg()){
        return;
    }

    bezoekBewerkModus =
        false;

    huidigBezoek =
        null;


    document
        .getElementById(
            "nieuwBezoekForm"
        )
        .classList
        .remove(
            "hidden"
        );


    document
        .getElementById(
            "bezoekDatum"
        )
        .value =
        new Date()
            .toISOString()
            .split("T")[0];


    document
        .getElementById(
            "bezoekScore"
        )
        .value =
        "";

        scoreSterrenTonen(0);


    document
        .getElementById(
            "bezoekOpmerking"
        )
        .value =
        "";


    /*
     * Bij een nieuw bezoek blijft de
     * bestaande lijst zichtbaar.
     */

    document
        .getElementById(
            "bezoekenLijst"
        )
        .classList
        .remove(
            "hidden"
        );


    /*
     * Oude fotoknop uit formulier verwijderen.
     */

    let oudeFotoActie =
        document.getElementById(
            "fotoActieFormulier"
        );

    if(oudeFotoActie){
        oudeFotoActie.remove();
    }

    bezoekFormSnapshotNemen();

}


/* =====================================================
   BEZOEK OPSLAAN
   ===================================================== */

function bezoekOpslaanNieuw(){

    let datum =
        document.getElementById(
            "bezoekDatum"
        ).value;


    let score =
        document.getElementById(
            "bezoekScore"
        ).value;


    let opmerking =
        document.getElementById(
            "bezoekOpmerking"
        ).value.trim();


    /* =============================================
       DATUM IS VERPLICHT
       ============================================= */

    if(!datum){

        alert(
            "Vul eerst een datum in."
        );

        return;

    }


    /* =============================================
       BESTAAND BEZOEK AANPASSEN
       ============================================= */

    if(bezoekBewerkModus){

        if(!huidigBezoek){
            return;
        }


        huidigBezoek.datum =
            datum;


        huidigBezoek.score =
            score;


        huidigBezoek.opmerking =
            opmerking;


        bezoekAanpassen(
            huidigBezoek
        );


        bezoekBewerkModus =
            false;

        bezoekFormReset();


        document
            .getElementById(
                "nieuwBezoekForm"
            )
            .classList
            .add(
                "hidden"
            );


        document
            .getElementById(
                "bezoekenLijst"
            )
            .classList
            .remove(
                "hidden"
            );


        toonBezoeken();

        return;

    }


    /* =============================================
       NIEUW BEZOEK
       ============================================= */

    if(!huidigRestaurant){
        return;
    }


    let bezoek = {

        restaurantId:
            huidigRestaurant.id,

        datum:
            datum,

        score:
            score || "",

        opmerking:
            opmerking || ""

    };


    bezoekOpslaan(
        bezoek,
        function(opgeslagenBezoek){

            huidigBezoek =
                opgeslagenBezoek;


            bezoekBewerkModus =
                false;

            bezoekFormReset();


            document
                .getElementById(
                    "nieuwBezoekForm"
                )
                .classList
                .add(
                    "hidden"
                );


            toonBezoeken();


            /* Bezoek geregistreerd: zaak gaat van
               de wenslijst af (v2.12). */
            let melding = "Bezoek toegevoegd ✅";

            if(
                huidigRestaurant &&
                huidigRestaurant.wenslijst === true
            ){

                huidigRestaurant.wenslijst = false;

                restaurantAanpassen(
                    huidigRestaurant
                );

                let index = restaurants.findIndex(
                    r =>
                        r.id ===
                        huidigRestaurant.id
                );

                if(index !== -1){
                    restaurants[index] =
                        huidigRestaurant;
                }

                if(
                    typeof updateWenslijstKnop ===
                    "function"
                ){
                    updateWenslijstKnop();
                }

                melding += "\n" +
                    t("wenslijstBezocht");

            }

            alert(melding);

        }
    );

}


/* =====================================================
   BEZOEK OPENEN / BEWERKEN
   ===================================================== */

function openBezoek(id){

    if(!huidigRestaurant){
        return;
    }

    if(
        bezoekFormIsVuile() &&
        !bezoekFormulierMagWeg()
    ){
        return;
    }


    bezoekenOphalen(
        huidigRestaurant.id,
        function(bezoeken){

            let bezoek =
                bezoeken.find(
                    function(b){

                        return Number(b.id) ===
                               Number(id);

                    }
                );


            if(!bezoek){

                console.error(
                    "Bezoek niet gevonden:",
                    id
                );

                return;

            }


            huidigBezoek =
                bezoek;


            console.log(
                "Bezoek geopend:",
                huidigBezoek
            );


            document
                .getElementById(
                    "bezoekDatum"
                )
                .value =
                huidigBezoek.datum || "";


document
    .getElementById(
        "bezoekScore"
    )
    .value =
    huidigBezoek.score || "";

scoreSterrenTonen(
    Number(huidigBezoek.score) || 0
);

            document
                .getElementById(
                    "bezoekOpmerking"
                )
                .value =
                huidigBezoek.opmerking || "";


            bezoekBewerkModus =
                true;


            /*
             * Formulier tonen.
             */

            document
                .getElementById(
                    "nieuwBezoekForm"
                )
                .classList
                .remove(
                    "hidden"
                );


            /*
             * Andere bezoeken verbergen.
             */

            document
                .getElementById(
                    "bezoekenLijst"
                )
                .classList
                .add(
                    "hidden"
                );


            /*
             * Fotoknop tonen.
             */

            toonFotoToevoegenKnop(
                huidigBezoek.id
            );


            /*
             * Foto's van dit bezoek tonen.
             *
             * Als de kaart verborgen is, wordt
             * hiervoor de fotocontainer in het
             * formulier gebruikt.
             */

            toonFotoFormulier(
                huidigBezoek.id
            );

            bezoekFormSnapshotNemen();

        }
    );

}


/* =====================================================
   BEZOEK BEWERKEN
   ===================================================== */

function bezoekBewerken(){

    if(!huidigBezoek){
        return;
    }

    if(
        bezoekFormIsVuile() &&
        !bezoekFormulierMagWeg()
    ){
        return;
    }


    bezoekBewerkModus =
        true;


    document
        .getElementById(
            "bezoekDatum"
        )
        .value =
        huidigBezoek.datum || "";


document
    .getElementById(
        "bezoekScore"
    )
    .value =
    huidigBezoek.score || "";

scoreSterrenTonen(
    Number(huidigBezoek.score) || 0
);


    document
        .getElementById(
            "bezoekOpmerking"
        )
        .value =
        huidigBezoek.opmerking || "";


    document
        .getElementById(
            "nieuwBezoekForm"
        )
        .classList
        .remove(
            "hidden"
        );


    document
        .getElementById(
            "bezoekenLijst"
        )
        .classList
        .add(
            "hidden"
        );


    toonFotoToevoegenKnop(
        huidigBezoek.id
    );


    toonFotoFormulier(
        huidigBezoek.id
    );

    bezoekFormSnapshotNemen();

}


/* =====================================================
   FOTO TOEVOEGEN KNOP
   ===================================================== */

function toonFotoToevoegenKnop(bezoekId){

    /*
     * Oude knoppen uit bezoekkaarten verwijderen.
     */

    document
        .querySelectorAll(
            "[id^='fotoActie_']"
        )
        .forEach(
            function(container){

                container.innerHTML = "";

            }
        );


    /*
     * Als de bezoeklijst verborgen is,
     * gebruiken we het formulier.
     */

    let formulier =
        document.getElementById(
            "nieuwBezoekForm"
        );


    if(!formulier){
        return;
    }


    let oude =
        document.getElementById(
            "fotoActieFormulier"
        );


    if(oude){
        oude.remove();
    }


    formulier.insertAdjacentHTML(
        "beforeend",
        `

        <div
            id="fotoActieFormulier"
            class="foto-formulier-actie"
        >

           <label
    for="fotoBezoekInput_${bezoekId}"
    class="foto-toevoegen"
>
    ${t("fotoToevoegen")}
</label>


            <input
                type="file"
                id="fotoBezoekInput_${bezoekId}"
                accept="image/*"
                multiple
                hidden
                onchange="bezoekFotoInput(${bezoekId}, event)"
            >

            <div
                id="fotoFormulier_${bezoekId}"
                class="foto-grid"
            ></div>

        </div>

        `
    );

}


/* =====================================================
   FOTO'S IN FORMULIER TONEN
   ===================================================== */

function toonFotoFormulier(bezoekId){

    let container =
        document.getElementById(
            "fotoFormulier_" + bezoekId
        );


    if(!container){
        return;
    }


    container.innerHTML = "";


    fotosBezoekOphalen(
        bezoekId,
        function(fotos){

            fotos.forEach(
                function(foto){

                    let fotoItem =
                        document.createElement(
                            "div"
                        );


                    fotoItem.className =
                        "foto-item";


                    let afbeelding =
                        document.createElement(
                            "img"
                        );


                    afbeelding.src =
                        foto.data;


afbeelding.alt =
    t("fotoVanBezoek");


                    afbeelding.onclick =
                        function(){

                            toonGroteFoto(
                                foto.data
                            );

                        };


                    let verwijderKnop =
                        document.createElement(
                            "button"
                        );


                    verwijderKnop.type =
                        "button";

                    verwijderKnop.className =
                        "foto-verwijder";

                    verwijderKnop.setAttribute(
                        "aria-label",
                        t("fotoVerwijderen")
                    );


                    verwijderKnop.innerHTML =
                        "🗑";


verwijderKnop.title =
    t("fotoVerwijderen");


                    verwijderKnop.onclick =
                        function(event){

                            event.stopPropagation();


                            bezoekFotoVerwijderen(
                                foto.id,
                                bezoekId
                            );

                        };


                    fotoItem.appendChild(
                        afbeelding
                    );


                    fotoItem.appendChild(
                        verwijderKnop
                    );


                    container.appendChild(
                        fotoItem
                    );

                }
            );

        }
    );

}


/* =====================================================
   BEZOEK VERWIJDEREN
   ===================================================== */

function bezoekVerwijderen(id){

    if(
        typeof syncVerwijderenToegestaan === "function" &&
        !syncVerwijderenToegestaan()
    ){
        return;
    }

let bevestiging =
    confirm(
        t("bezoekVerwijderenBevestiging")
    );


    if(!bevestiging){
        return;
    }

    if(typeof syncVerwijderingGepland === "function"){
        syncVerwijderingGepland("bezoek", id);
    }


    let transaction =
        db.transaction(
            [
                "bezoeken",
                "fotosBezoek"
            ],
            "readwrite"
        );


    let bezoekenStore =
        transaction.objectStore(
            "bezoeken"
        );


    let fotosStore =
        transaction.objectStore(
            "fotosBezoek"
        );


    let index =
        fotosStore.index(
            "bezoekId"
        );


    let request =
        index.openCursor(
            IDBKeyRange.only(id)
        );


    request.onsuccess =
        function(event){

            let cursor =
                event.target.result;


            if(cursor){

                cursor.delete();

                cursor.continue();

            }

        };


    bezoekenStore.delete(
        id
    );


    transaction.oncomplete =
        function(){

            if(
                huidigBezoek &&
                Number(huidigBezoek.id) ===
                Number(id)
            ){

                huidigBezoek =
                    null;

                bezoekBewerkModus =
                    false;

            }


            toonBezoeken();
            toonRestaurants();

            if(typeof lokaalGewijzigd === "function"){
                lokaalGewijzigd();
            }

        };


    transaction.onerror =
        function(event){

            console.error(
                "Fout bij verwijderen bezoek:",
                event.target.error
            );


alert(
    t("bezoekVerwijderenFout")
);

        };

}


/* =====================================================
   FOTO INPUT
   ===================================================== */

function bezoekFotoInput(
    bezoekId,
    event
){

    let bestanden =
        event.target.files;


    if(
        !bestanden ||
        bestanden.length === 0
    ){
        return;
    }


    if(uploadBezig[bezoekId]){

        event.target.value = "";

        return;

    }


    uploadBezig[bezoekId] =
        true;


    let container =
        document.getElementById(
            "fotoActieFormulier"
        );


    if(container){

        container.insertAdjacentHTML(
            "afterbegin",
            `
<div class="foto-laden">
    ${t("fotoWordtToegevoegd")}
</div>
            `
        );

    }


    let bestandenArray =
        Array.from(
            bestanden
        );


    event.target.value = "";


    bezoekFotosOpslaan(
        bezoekId,
        bestandenArray,
        0
    );

}


/* =====================================================
   FOTO'S EEN VOOR EEN OPSLAAN
   ===================================================== */

function bezoekFotosOpslaan(
    bezoekId,
    bestanden,
    positie
){

    if(
        positie >= bestanden.length
    ){

        uploadBezig[bezoekId] =
            false;


        toonFotoFormulier(
            bezoekId
        );


        return;

    }


    let bestand =
        bestanden[positie];


    let reader =
        new FileReader();


    reader.onload =
        function(e){

            let foto = {

                bezoekId:
                    bezoekId,

                data:
                    e.target.result,

                datum:
                    new Date()
                        .toISOString()

            };


            fotoBezoekOpslaan(
                foto,
                function(){

                    bezoekFotosOpslaan(
                        bezoekId,
                        bestanden,
                        positie + 1
                    );

                }
            );

        };


    reader.onerror =
        function(){

            console.error(
                "Foto kon niet worden gelezen."
            );


            bezoekFotosOpslaan(
                bezoekId,
                bestanden,
                positie + 1
            );

        };


    reader.readAsDataURL(
        bestand
    );

}


/* =====================================================
   FOTO'S VAN BEZOEK TONEN
   ===================================================== */

function toonBezoekFotos(bezoekId){

    let container =
        document.getElementById(
            "fotoBezoek_" + bezoekId
        );


    if(!container){
        return;
    }


    container.innerHTML = "";


    fotosBezoekOphalen(
        bezoekId,
        function(fotos){

            fotos.forEach(
                function(foto){

                    let fotoItem =
                        document.createElement(
                            "div"
                        );


                    fotoItem.className =
                        "foto-item";


                    let afbeelding =
                        document.createElement(
                            "img"
                        );


                    afbeelding.src =
                        foto.data;


                    afbeelding.alt =
                        t("fotoVanBezoek");


                    afbeelding.onclick =
                        function(){

                            toonGroteFoto(
                                foto.data
                            );

                        };


                    let verwijderKnop =
                        document.createElement(
                            "button"
                        );


                    verwijderKnop.type =
                        "button";

                    verwijderKnop.className =
                        "foto-verwijder";

                    verwijderKnop.setAttribute(
                        "aria-label",
                        t("fotoVerwijderen")
                    );


                    verwijderKnop.innerHTML =
                        "🗑";


                    verwijderKnop.title =
                        t("fotoVerwijderen");


                    verwijderKnop.onclick =
                        function(event){

                            event.stopPropagation();


                            bezoekFotoVerwijderen(
                                foto.id,
                                bezoekId
                            );

                        };


                    fotoItem.appendChild(
                        afbeelding
                    );


                    fotoItem.appendChild(
                        verwijderKnop
                    );


                    container.appendChild(
                        fotoItem
                    );

                }
            );

        }
    );

}


/* =====================================================
   BEZOEKFOTO VERWIJDEREN
   ===================================================== */

function bezoekFotoVerwijderen(
    fotoId,
    bezoekId
){

    if(
        typeof syncVerwijderenToegestaan === "function" &&
        !syncVerwijderenToegestaan()
    ){
        return;
    }

    let bevestiging =
        confirm(
            t("fotoVerwijderenBevestiging")
        );


    if(!bevestiging){
        return;
    }

    if(typeof syncVerwijderingGepland === "function"){
        syncVerwijderingGepland("foto", "b-" + fotoId);
    }


    let transaction =
        db.transaction(
            ["fotosBezoek"],
            "readwrite"
        );


    let store =
        transaction.objectStore(
            "fotosBezoek"
        );


    store.delete(
        fotoId
    );


    transaction.oncomplete =
        function(){

            /*
             * Als we aan het bewerken zijn,
             * de foto's in het formulier opnieuw laden.
             */

            if(bezoekBewerkModus){

                toonFotoFormulier(
                    bezoekId
                );

            }
            else{

                toonBezoekFotos(
                    bezoekId
                );

            }

            if(typeof lokaalGewijzigd === "function"){
                lokaalGewijzigd();
            }

        };


    transaction.onerror =
        function(){

alert(
    t("fotoVerwijderenFout")
);

        };

}
