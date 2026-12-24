/* BELANGRIJK bij elke nieuwe versie: verhoog APP_VERSIE,
   versie.json in de repo-root én de ?v=-parameters in
   index.html samen. De updatecontrole hieronder vergelijkt
   APP_VERSIE met versie.json; als die niet mee verhoogd
   wordt, zien gebruikers geen update-melding. */
const APP_VERSIE = "v20";

document.title = "HorecaLog " + APP_VERSIE;

let appVersieElement =
    document.getElementById("appVersieTekst");

if(appVersieElement){
    appVersieElement.textContent = APP_VERSIE;
}

console.log("HorecaLog geladen:", APP_VERSIE);

openDatabase();

let restaurants = [];
let huidigRestaurant = null;
let bewerkModus = false;
let huidigBezoek = null;
let bezoekBewerkModus = false;


wanneerDatabaseKlaar(function(){

    restaurantsOphalen(function(data){

        restaurants = data;

        toonRestaurants();

    });


    // Ideeën opnieuw laden bij het openen
    toonIdeeen();

});


/* =====================================================
   AUTOMATISCHE UPDATECONTROLE
   Vergelijkt APP_VERSIE met versie.json op de server
   (cache omzeild). Nieuwere versie: banner met
   "Vernieuw nu". Wegklikken verbergt alleen voor deze
   sessie. Offline of fout: stil niets tonen.
   ===================================================== */

let updateLaatsteControle = 0;
let updateWeggeklikt = false;
let updateNieuweVersie = null;

function versieNummer(versie){
    let match = String(versie || "").match(/(\d+)/);
    return match ? parseInt(match[1], 10) : 0;
}

function updateVernieuwUrl(){
    return window.location.pathname +
        "?vernieuwd=" + Date.now();
}

function updateBannerVerbergen(){
    let banner = document.getElementById("updateBanner");
    if(banner){
        banner.remove();
    }
}

function updateBannerTonen(versie){
    updateNieuweVersie = versie;
    if(updateWeggeklikt){
        return;
    }
    updateBannerVerbergen();

    let banner = document.createElement("div");
    banner.id = "updateBanner";
    banner.className = "update-banner";

    let tekst = document.createElement("span");
    tekst.textContent = t("updateBeschikbaar")
        .replace("{versie}", versie);

    let vernieuwKnop = document.createElement("button");
    vernieuwKnop.type = "button";
    vernieuwKnop.textContent = t("updateVernieuw");
    vernieuwKnop.onclick = function(){
        window.location.replace(updateVernieuwUrl());
    };

    let sluitKnop = document.createElement("button");
    sluitKnop.type = "button";
    sluitKnop.className = "update-banner-sluit";
    sluitKnop.textContent = "✕";
    sluitKnop.setAttribute("aria-label", t("sluiten"));
    sluitKnop.onclick = function(){
        updateWeggeklikt = true;
        updateBannerVerbergen();
    };

    banner.appendChild(tekst);
    banner.appendChild(vernieuwKnop);
    banner.appendChild(sluitKnop);
    document.body.appendChild(banner);
}

async function updateControleren(){
    let nu = Date.now();
    if(nu - updateLaatsteControle < 60000){
        return;
    }
    updateLaatsteControle = nu;

    try{
        let antwoord = await fetch(
            "versie.json?t=" + nu,
            {cache: "no-store"}
        );
        if(!antwoord.ok){
            return;
        }
        let data = await antwoord.json();
        if(
            data && data.versie &&
            versieNummer(data.versie) >
                versieNummer(APP_VERSIE)
        ){
            updateBannerTonen(data.versie);
        }
    }
    catch(e){
        /* Offline of serverfout: stil overslaan. */
    }
}

document.addEventListener(
    "visibilitychange",
    function(){
        if(!document.hidden){
            updateControleren();
        }
    }
);

window.addEventListener("focus", updateControleren);

updateControleren();
