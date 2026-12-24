/* =====================================================
   IDEEËN
===================================================== */


/* =====================================================
   NIEUW IDEE
===================================================== */

function nieuwIdee(){

    let veld =
        document.getElementById(
            "ideeTekst"
        );


    veld.value = "";


    veld.focus();

}


/* =====================================================
   IDEE OPSLAAN
===================================================== */

function ideeOpslaanViaForm(){

    let veld =
        document.getElementById(
            "ideeTekst"
        );


    let tekst =
        veld.value.trim();


    if(tekst === ""){

        return;

    }


    let idee = {

        tekst: tekst,

        datum:
            new Date().toISOString()

    };


    ideeOpslaan(
        idee,
        function(){

            veld.value = "";

            toonIdeeen();

        }
    );

}


/* =====================================================
   IDEEËN TONEN
===================================================== */

function toonIdeeen(){

    let lijst =
        document.getElementById(
            "ideeenLijst"
        );


    if(!lijst){

        return;

    }


    lijst.innerHTML = "";


    ideeenOphalen(
        function(ideeen){

            // Nieuwste eerst

            ideeen.sort(
                function(a,b){

                    return new Date(b.datum)
                        -
                        new Date(a.datum);

                }
            );


            /* =========================================
               GEEN IDEEËN
            ========================================= */

            if(ideeen.length === 0){

                lijst.innerHTML =
                    "<p class='geen-ideeen'>" +
                    t("geenIdeeen") +
                    "</p>";

                return;

            }


            /* =========================================
               IDEEËN TONEN
            ========================================= */

            ideeen.forEach(
                function(idee){

                    let datum =
                        new Date(
                            idee.datum
                        );


                    /*
                     * Datum in de huidige taal.
                     */

                    let taalCode =
                        huidigeTaal === "fr"
                            ? "fr-BE"
                            : huidigeTaal === "en"
                                ? "en-GB"
                                : "nl-BE";


                    let datumTekst =
                        datum.toLocaleDateString(
                            taalCode
                        );


                    let kaart =
                        document.createElement(
                            "div"
                        );


                    kaart.className =
                        "idee-card";


                    kaart.innerHTML = `

                        <div class="idee-inhoud">

                            <div class="idee-tekst">
                                💡 ${idee.tekst}
                            </div>

                            <div class="idee-datum">
                                ${datumTekst}
                            </div>

                        </div>

                        <button
                            class="idee-verwijder"
                            onclick="verwijderIdee(${idee.id})"
                            title="${t("ideeVerwijderen")}"
                        >
                            🗑️
                        </button>

                    `;


                    lijst.appendChild(
                        kaart
                    );

                }
            );

        }
    );

}


/* =====================================================
   IDEE VERWIJDEREN
===================================================== */

function verwijderIdee(id){

    if(
        typeof syncVerwijderenToegestaan === "function" &&
        !syncVerwijderenToegestaan()
    ){
        return;
    }

    let bevestiging =
        confirm(
            t("ideeVerwijderenBevestiging")
        );


    if(!bevestiging){

        return;

    }


    ideeVerwijderen(
        id
    );


    toonIdeeen();

}

/* =====================================================
   IDEEËN KOPIËREN (oudste eerst)
===================================================== */

function ideeenTekstMaken(ideeen){

    let gesorteerd = ideeen.slice().sort(
        function(a,b){
            return new Date(a.datum) - new Date(b.datum);
        }
    );

    return gesorteerd.map(function(idee, index){

        let regel = (index + 1) + ". " + idee.tekst;

        if(idee.datum){
            let datum = String(idee.datum).slice(0, 10);
            if(/^\d{4}-\d{2}-\d{2}$/.test(datum)){
                regel += " (" + datum + ")";
            }
        }

        return regel;

    }).join("\n");

}


function ideeKopieStatus(tekst){

    let el = document.getElementById("ideeenKopieStatus");
    if(el){
        el.textContent = tekst;
    }

}


async function kopieerAlleIdeeen(){

    ideeenOphalen(async function(ideeen){

        if(!ideeen || ideeen.length === 0){
            ideeKopieStatus(t("geenIdeeen"));
            return;
        }

        let tekst = ideeenTekstMaken(ideeen);
        let gelukt = false;

        try{
            if(navigator.clipboard && navigator.clipboard.writeText){
                await navigator.clipboard.writeText(tekst);
                gelukt = true;
            }
        }
        catch(e){
            gelukt = false;
        }

        if(!gelukt){
            try{
                let veld = document.createElement("textarea");
                veld.value = tekst;
                veld.style.position = "fixed";
                veld.style.opacity = "0";
                document.body.appendChild(veld);
                veld.focus();
                veld.select();
                gelukt = document.execCommand("copy");
                document.body.removeChild(veld);
            }
            catch(e){
                gelukt = false;
            }
        }

        if(gelukt){
            ideeKopieStatus(t("ideeGekopieerd"));
            let handmatig = document.getElementById("ideeenKopieTekst");
            if(handmatig){
                handmatig.classList.add("hidden");
            }
        }
        else{
            ideeKopieStatus(t("ideeKopieerFout"));
            let handmatig = document.getElementById("ideeenKopieTekst");
            if(handmatig){
                handmatig.value = tekst;
                handmatig.classList.remove("hidden");
                handmatig.focus();
                handmatig.select();
            }
        }

    });

}
