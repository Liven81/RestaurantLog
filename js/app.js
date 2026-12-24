/* BELANGRIJK bij elke nieuwe versie: verhoog APP_VERSIE,
   versie.json in de repo-root én de ?v=-parameters in
   index.html samen. De updatecontrole hieronder vergelijkt
   APP_VERSIE met versie.json; als die niet mee verhoogd
   wordt, zien gebruikers geen update-melding.
   Versieschema sinds 2026-12-24: v2 = GitHub Liven81 +
   Supabase-cloudsync (grote wijziging), decimaal =
   featurefase (v2.4 = fase 3: prullenbak +
   pdf-bijlagen). Daarvoor liep de
   telling tot v20.4. */
const APP_VERSIE = "v2.10";

document.title = "HorecaLog " + APP_VERSIE;

let appVersieElement =
    document.getElementById("appVersieTekst");

if(appVersieElement){
    appVersieElement.textContent = APP_VERSIE;
}

console.log("HorecaLog geladen:", APP_VERSIE);

/* Scoreblok in bezoekformulier alleen tonen als TOON_SCORE. */
let scoreBlokElement = document.getElementById("scoreBlok");
if(scoreBlokElement){
    scoreBlokElement.classList.toggle("hidden", !TOON_SCORE);
}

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

/* Versies vergelijken per deel, zodat v2.4 > v2.3 en
   v2.3 niet als 23 gelezen wordt.
   Hernummering 2026-12-24: de oude telling liep tot
   v20.4; daarna geldt v2.x (v2 = GitHub Liven81 +
   Supabase-cloudsync, decimaal = featurefase). Een
   serverversie 2.x is daarom nieuwer dan een lokale
   20.x, en omgekeerd nooit. */
function versieDelen(versie){
    return String(versie || "")
        .replace(/^v/i, "")
        .split(".")
        .map(function(deel){
            return parseInt(deel, 10) || 0;
        });
}

function versieIsNieuwer(nieuw, huidig){
    let a = versieDelen(nieuw);
    let b = versieDelen(huidig);
    /* Hernummering: 2.x volgt op 20.x. */
    if(a[0] === 2 && b[0] >= 20){
        return true;
    }
    if(b[0] === 2 && a[0] >= 20){
        return false;
    }
    let lengte = Math.max(a.length, b.length);
    for(let i = 0; i < lengte; i++){
        let verschil = (a[i] || 0) - (b[i] || 0);
        if(verschil !== 0){
            return verschil > 0;
        }
    }
    return false;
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
            versieIsNieuwer(
                data.versie,
                APP_VERSIE
            )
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
