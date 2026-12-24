/* =====================================================
   HORECALOG - CLOUDSYNC (Supabase)
   Login + synchronisatie met het gedeelde huishouden.
   Zonder login blijft de app volledig lokaal werken.
   ===================================================== */

const SYNC_SUPABASE_URL =
    "https://ckxgvhslgofmyylrztpp.supabase.co";

/* Publishable/anon key: dezelfde als in de vocabulaire-app.
   Toegang wordt afgeschermd door RLS, niet door deze sleutel. */
const SYNC_SUPABASE_KEY = "sb_publishable_gAdpyJCQJK3Zad65WCEhwg_Glq5Xs8T";

const SYNC_BUCKET = "horeca-fotos";
const SYNC_WACHTRIJ_KEY = "horecalogSyncWachtrij";
const SYNC_LAATSTE_KEY = "horecalogLaatsteSync";

let syncClient = null;
let syncGebruiker = null;
let syncHuishouden = null;
let syncBezig = false;

/* Rechten (v2.9): een lid mag toevoegen en wijzigen,
   maar niet verwijderen/herstellen; dat kan alleen de
   eigenaar. Uitgelogd (lokaal) blijft verwijderen
   werken zoals voorheen. De database dwingt dit ook
   af zodra supabase-rechten.sql gedraaid is; tot dan
   beschermt deze UI-laag alvast. */
let syncWachtrijGeweigerd = 0;

function syncMagVerwijderen(){

    if(!syncGebruiker){
        return true;
    }

    return !!(
        syncHuishouden &&
        syncHuishouden.rol === "eigenaar"
    );

}

function syncRechtenBijwerken(){

    if(document.body){
        document.body.classList.toggle(
            "geen-verwijderrecht",
            !syncMagVerwijderen()
        );
    }

}

/* Voor verwijderfuncties buiten sync.js: true als het
   mag, anders melding tonen en false. */
function syncVerwijderenToegestaan(){

    if(syncMagVerwijderen()){
        return true;
    }

    alert(t("rechtenAlleenEigenaar"));
    return false;

}

/* Pdf-bijlagen (v2.4): zolang de SQL
   (supabase-bijlagen.sql) niet gedraaid is, bestaat
   de tabel horeca_bijlagen nog niet. Dan degradeert
   alleen het bijlagen-deel: de rest van de sync
   werkt gewoon door en pdf's blijven lokaal tot de
   tabel er is. */
let syncBijlagenTabelOntbreekt = false;

/* Wenslijst-kolom (v2.12): bestaat pas na
   supabase-wenslijst.sql. Tot dan syncen restaurants
   zonder dat veld en blijft de lokale wenslijst
   bewaard; daarna synct hij mee. */
let syncWenslijstKolomOntbreekt = false;
let syncPrullenbakBezig = false;
const SYNC_BIJLAGE_MAX_BYTES = 10 * 1024 * 1024;

/* Toegestane bijlagetypes (v2.5): een menu is soms
   een foto of een Word-document, niet alleen pdf.
   Extensie -> mime + icoon in de lijst. */
const BIJLAGE_TYPES = {
    pdf:  { mime: "application/pdf", icoon: "📄" },
    jpg:  { mime: "image/jpeg", icoon: "🖼️" },
    jpeg: { mime: "image/jpeg", icoon: "🖼️" },
    png:  { mime: "image/png", icoon: "🖼️" },
    webp: { mime: "image/webp", icoon: "🖼️" },
    heic: { mime: "image/heic", icoon: "🖼️" },
    heif: { mime: "image/heif", icoon: "🖼️" },
    gif:  { mime: "image/gif", icoon: "🖼️" },
    doc:  { mime: "application/msword", icoon: "📝" },
    docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", icoon: "📝" },
    xls:  { mime: "application/vnd.ms-excel", icoon: "📊" },
    xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", icoon: "📊" },
    ppt:  { mime: "application/vnd.ms-powerpoint", icoon: "📽️" },
    pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", icoon: "📽️" },
    txt:  { mime: "text/plain", icoon: "📃" },
    csv:  { mime: "text/csv", icoon: "📃" }
};

function bijlageExtensie(bestandsnaam){
    let match = String(bestandsnaam || "")
        .toLowerCase()
        .match(/\.([a-z0-9]+)$/);
    return match ? match[1] : "";
}

function bijlageExtensieVoorMime(mime){
    mime = String(mime || "").toLowerCase();
    for(let ext in BIJLAGE_TYPES){
        if(BIJLAGE_TYPES[ext].mime === mime){
            return ext;
        }
    }
    return "";
}

/* Extensie van een bijlage: uit de bestandsnaam, of
   (naam zonder extensie) uit het opgeslagen pad. */
function bijlageExtensieVan(bijlage){
    let ext = bijlageExtensie(
        bijlage && bijlage.bestandsnaam
    );
    if(BIJLAGE_TYPES[ext]){
        return ext;
    }
    ext = bijlageExtensie(
        bijlage && bijlage.storagePad
    );
    return BIJLAGE_TYPES[ext] ? ext : "pdf";
}

function bijlageMime(bijlage){
    return BIJLAGE_TYPES[
        bijlageExtensieVan(bijlage)
    ].mime;
}

function bijlageIcoon(bestandsnaam){
    let type = BIJLAGE_TYPES[
        bijlageExtensie(bestandsnaam)
    ];
    return type ? type.icoon : "📃";
}
const SYNC_PRULLENBAK_DAGEN = 30;

/* Automatische sync: na een lokale wijziging (met
   debounce, zodat een reeks wijzigingen één sync
   wordt), bij terugkeer naar de app, bij online
   komen en periodiek zolang de app open en zichtbaar
   is. Een volledig gesloten PWA kan niet syncen;
   dat gebeurt dan bij het openen. */
let SYNC_AUTO_DEBOUNCE_MS = 3000;
let SYNC_AUTO_MIN_INTERVAL_MS = 45000;
let SYNC_AUTO_PERIODIEK_MS = 5 * 60 * 1000;

let syncAutoTimer = null;
let syncAutoInWachtrij = false;
let syncLaatsteSyncEinde = 0;


/* =====================================================
   HULP: TEKST MET PLAATSHOUDERS
   ===================================================== */

function syncTekst(sleutel, waarden){

    let tekst = t(sleutel);

    if(waarden){

        Object.keys(waarden).forEach(function(naam){

            tekst = tekst.replace(
                "{" + naam + "}",
                String(waarden[naam])
            );

        });

    }

    return tekst;

}


/* =====================================================
   HULP: STATUS IN DE UI
   ===================================================== */

function syncStatus(tekst, soort){

    let el = document.getElementById("syncStatus");

    if(!el){
        return;
    }

    el.textContent = tekst;

    el.className =
        "sync-status" +
        (soort ? " sync-status-" + soort : "");

}


function syncAantallenTekst(aantallen){

    return syncTekst("syncAantallen", {
        restaurants: aantallen.restaurants,
        bezoeken: aantallen.bezoeken,
        ideeen: aantallen.ideeen,
        fotos: aantallen.fotos,
        bijlagen: aantallen.bijlagen || 0
    });

}


function syncKnoppenBijwerken(){

    syncRechtenBijwerken();

    let ingelogd = !!syncGebruiker;

    let loginBlok =
        document.getElementById("syncLoginBlok");

    let accountBlok =
        document.getElementById("syncAccountBlok");

    if(loginBlok){
        loginBlok.classList.toggle("hidden", ingelogd);
    }

    if(accountBlok){
        accountBlok.classList.toggle("hidden", !ingelogd);
    }

    let accountTekst =
        document.getElementById("syncAccountTekst");

    if(accountTekst && ingelogd){

        accountTekst.textContent =
            syncTekst("syncIngelogdAls", {
                email: syncGebruiker.email
            }) +
            (syncHuishouden
                ? " · " + syncHuishouden.naam
                : "");

    }

    [
        "syncLoginKnop",
        "syncLogoutKnop",
        "syncNuKnop",
        "syncOpruimKnop",
        "syncFotoOpruimKnop",
        "prullenbakVernieuwKnop"
    ].forEach(function(id){

        let knop = document.getElementById(id);

        if(knop){
            knop.disabled = syncBezig;
        }

    });

}


/* =====================================================
   HULP: INDEXEDDB ALS PROMISES
   ===================================================== */

function syncDbKlaar(){

    return new Promise(function(resolve){

        wanneerDatabaseKlaar(resolve);

    });

}


function syncStoreAlles(storeNaam){

    return new Promise(function(resolve, reject){

        let request =
            db.transaction([storeNaam], "readonly")
                .objectStore(storeNaam)
                .getAll();

        request.onsuccess = function(){
            resolve(request.result || []);
        };

        request.onerror = function(){
            reject(request.error);
        };

    });

}


function syncStoreZet(storeNaam, record){

    return new Promise(function(resolve, reject){

        let transactie =
            db.transaction([storeNaam], "readwrite");

        transactie.objectStore(storeNaam).put(record);

        transactie.oncomplete = function(){
            resolve();
        };

        transactie.onerror = function(){
            reject(transactie.error);
        };

    });

}


function syncStoreVerwijder(storeNaam, id){

    return new Promise(function(resolve, reject){

        let transactie =
            db.transaction([storeNaam], "readwrite");

        transactie.objectStore(storeNaam).delete(id);

        transactie.oncomplete = function(){
            resolve();
        };

        transactie.onerror = function(){
            reject(transactie.error);
        };

    });

}


async function syncLokaleData(){

    await syncDbKlaar();

    let resultaten = await Promise.all([
        syncStoreAlles("restaurants"),
        syncStoreAlles("bezoeken"),
        syncStoreAlles("ideeen"),
        syncStoreAlles("fotosRestaurant"),
        syncStoreAlles("fotosBezoek"),
        syncStoreAlles("bijlagen")
    ]);

    return {
        restaurants: resultaten[0],
        bezoeken: resultaten[1],
        ideeen: resultaten[2],
        fotosRestaurant: resultaten[3],
        fotosBezoek: resultaten[4],
        bijlagen: resultaten[5]
    };

}


function syncLokaleAantallen(data){

    return {
        restaurants: data.restaurants.length,
        bezoeken: data.bezoeken.length,
        ideeen: data.ideeen.length,
        fotos:
            data.fotosRestaurant.length +
            data.fotosBezoek.length,
        bijlagen: (data.bijlagen || []).length
    };

}


/* =====================================================
   HULP: ID'S EN DATUMS
   Bestaande id's zijn numeriek; in de cloud staan ze
   als tekst. Bij ophalen zetten we numerieke id's
   terug om, zodat bestaande verwijzingen blijven
   werken.
   ===================================================== */

function syncIdNaarCloud(id){

    return String(id);

}


function syncIdNaarLokaal(id){

    if(id === null || id === undefined){
        return id;
    }

    let tekst = String(id);

    if(/^\d+$/.test(tekst)){

        let nummer = Number(tekst);

        if(Number.isSafeInteger(nummer)){
            return nummer;
        }

    }

    return tekst;

}


/* Foto-id's: fotosRestaurant en fotosBezoek hebben elk
   een eigen autoIncrement-reeks, dus hetzelfde numerieke
   id kan in beide stores bestaan. In de cloud (één tabel,
   één storage-map) krijgt elke foto daarom een prefix:
   "r-<id>" voor restaurantfoto's, "b-<id>" voor
   bezoekfoto's. Ongeprefixte cloud-rijen zijn legacy van
   vóór v15 en kunnen door een botsing bij de verkeerde
   ouder horen: die worden bij de pull genegeerd en na
   geslaagde her-upload soft-deleted (zie syncUploaden). */

function syncFotoCloudId(isRestaurantFoto, id){

    return (isRestaurantFoto ? "r-" : "b-") + String(id);

}

function syncFotoIdUitCloud(cloudId){

    let match = /^([rb])-(.+)$/.exec(String(cloudId));

    if(!match){
        return null;
    }

    return {
        isRestaurantFoto: match[1] === "r",
        lokaalId: syncIdNaarLokaal(match[2])
    };

}


function syncTijd(waarde){

    if(!waarde){
        return 0;
    }

    let tijd = new Date(waarde).getTime();

    return isNaN(tijd) ? 0 : tijd;

}


function syncDatumAlleen(waarde){

    if(!waarde){
        return null;
    }

    let tekst = String(waarde);

    if(/^\d{4}-\d{2}-\d{2}/.test(tekst)){
        return tekst.slice(0, 10);
    }

    let datum = new Date(tekst);

    if(isNaN(datum.getTime())){
        return null;
    }

    return datum.toISOString().slice(0, 10);

}


function syncGetalOfNull(waarde){

    if(
        waarde === null ||
        waarde === undefined ||
        waarde === ""
    ){
        return null;
    }

    let getal = Number(waarde);

    return isNaN(getal) ? null : getal;

}


/* =====================================================
   VERWIJDERWACHTRIJ
   Lokale verwijderingen worden hier genoteerd, ook
   offline of uitgelogd. Bij de volgende sync worden
   ze als soft delete naar de cloud gestuurd.
   ===================================================== */

function syncWachtrij(){

    try{

        let ruw =
            localStorage.getItem(SYNC_WACHTRIJ_KEY);

        let lijst = ruw ? JSON.parse(ruw) : [];

        return Array.isArray(lijst) ? lijst : [];

    }
    catch(e){

        return [];

    }

}


function syncWachtrijBewaren(lijst){

    try{

        localStorage.setItem(
            SYNC_WACHTRIJ_KEY,
            JSON.stringify(lijst)
        );

    }
    catch(e){

        console.error(
            "Sync-wachtrij bewaren mislukt:",
            e
        );

    }

}


function syncVerwijderingGepland(type, id){

    if(id === null || id === undefined){
        return;
    }

    let lijst = syncWachtrij();

    let bestaat = lijst.some(function(item){

        return item.type === type &&
            String(item.id) === String(id);

    });

    if(!bestaat){

        lijst.push({
            type: type,
            id: String(id),
            tijd: new Date().toISOString()
        });

        syncWachtrijBewaren(lijst);

    }

    /* Een lokale verwijdering is een wijziging:
       automatisch syncen (met debounce). De pull
       gebruikt deze functie niet, dus geen lus. */
    syncAutomatischPlannen();

}


/* =====================================================
   SUPABASE-CLIENT EN SESSIE
   ===================================================== */

function syncClientMaken(){

    if(syncClient){
        return syncClient;
    }

    if(
        !window.supabase ||
        !window.supabase.createClient
    ){
        return null;
    }

    syncClient = window.supabase.createClient(
        SYNC_SUPABASE_URL,
        SYNC_SUPABASE_KEY
    );

    return syncClient;

}


async function syncHuishoudenOphalen(){

    syncHuishouden = null;

    if(!syncGebruiker){
        return null;
    }

    let resultaat = await syncClient
        .from("horeca_leden")
        .select(
            "huishouden_id, rol, " +
            "horeca_huishoudens(naam)"
        )
        .eq("gebruiker_id", syncGebruiker.id);

    if(resultaat.error){
        throw resultaat.error;
    }

    if(!resultaat.data || resultaat.data.length === 0){
        return null;
    }

    let lid = resultaat.data[0];

    syncHuishouden = {
        id: lid.huishouden_id,
        rol: lid.rol,
        naam:
            lid.horeca_huishoudens &&
            lid.horeca_huishoudens.naam
                ? lid.horeca_huishoudens.naam
                : ""
    };

    return syncHuishouden;

}


async function syncSessieControleren(autoSync){

    let client = syncClientMaken();

    if(!client){

        syncStatus(t("syncNietBeschikbaar"), "fout");
        syncKnoppenBijwerken();
        return;

    }

    try{

        let resultaat =
            await client.auth.getSession();

        let sessie =
            resultaat.data && resultaat.data.session;

        syncGebruiker =
            sessie ? sessie.user : null;

        if(syncGebruiker){

            await syncHuishoudenOphalen();

            if(!syncHuishouden){

                syncStatus(
                    t("syncGeenHuishouden"),
                    "fout"
                );

            }
            else if(autoSync){

                syncKnoppenBijwerken();
                await synchroniseerNu(true);
                return;

            }
            else{

                syncStatus(
                    syncTekst("syncKlaar", {
                        huishouden: syncHuishouden.naam
                    }),
                    "ok"
                );

            }

        }
        else{

            syncHuishouden = null;
            syncStatus(t("syncNietIngelogd"), "");

        }

    }
    catch(fout){

        console.error("Sync-sessie controleren mislukt:", fout);

        syncStatus(
            syncTekst("syncFout", {
                melding: fout.message || String(fout)
            }),
            "fout"
        );

    }

    syncKnoppenBijwerken();
    prullenbakBijwerken(false);
    bijlagenStatusBijwerken();

}


/* =====================================================
   INLOGGEN / UITLOGGEN
   ===================================================== */

async function syncInloggen(){

    let client = syncClientMaken();

    if(!client){

        syncStatus(t("syncNietBeschikbaar"), "fout");
        return;

    }

    let emailVeld =
        document.getElementById("syncEmail");

    let wachtwoordVeld =
        document.getElementById("syncWachtwoord");

    let email =
        emailVeld ? emailVeld.value.trim() : "";

    let wachtwoord =
        wachtwoordVeld ? wachtwoordVeld.value : "";

    if(!email || !wachtwoord){

        syncStatus(t("syncVulIn"), "fout");
        return;

    }

    syncBezig = true;
    syncKnoppenBijwerken();
    syncStatus(t("syncBezigInloggen"), "");

    try{

        let resultaat =
            await client.auth.signInWithPassword({
                email: email,
                password: wachtwoord
            });

        if(resultaat.error){
            throw resultaat.error;
        }

        syncGebruiker = resultaat.data.user;

        if(wachtwoordVeld){
            wachtwoordVeld.value = "";
        }

        await syncHuishoudenOphalen();

        syncBezig = false;
        syncKnoppenBijwerken();

        if(!syncHuishouden){

            syncStatus(t("syncGeenHuishouden"), "fout");
            return;

        }

        syncStatus(
            syncTekst("syncIngelogd", {
                huishouden: syncHuishouden.naam
            }),
            "ok"
        );

        await synchroniseerNu(true);

    }
    catch(fout){

        console.error("Inloggen mislukt:", fout);

        let melding =
            fout && fout.message
                ? fout.message
                : String(fout);

        if(
            /invalid login credentials/i.test(melding)
        ){

            syncStatus(t("syncFouteLogin"), "fout");

        }
        else{

            syncStatus(
                syncTekst("syncInlogFout", {
                    melding: melding
                }),
                "fout"
            );

        }

    }
    finally{

        syncBezig = false;
        syncKnoppenBijwerken();

    }

}


async function syncUitloggen(){

    let client = syncClientMaken();

    if(!client){
        return;
    }

    syncBezig = true;
    syncKnoppenBijwerken();

    try{

        await client.auth.signOut();

    }
    catch(fout){

        console.error("Uitloggen mislukt:", fout);

    }

    syncGebruiker = null;
    syncHuishouden = null;
    syncBezig = false;
    syncAutoInWachtrij = false;

    if(syncAutoTimer){
        clearTimeout(syncAutoTimer);
        syncAutoTimer = null;
    }

    syncStatus(t("syncUitgelogd"), "");
    syncKnoppenBijwerken();
    prullenbakBijwerken(false);
    bijlagenStatusBijwerken();

}


/* =====================================================
   CLOUD OPHALEN (met paginering)
   ===================================================== */

async function syncCloudTabel(tabel){

    let alles = [];
    let vanaf = 0;
    let pagina = 1000;

    while(true){

        let resultaat = await syncClient
            .from(tabel)
            .select("*")
            .eq("huishouden_id", syncHuishouden.id)
            .range(vanaf, vanaf + pagina - 1);

        if(resultaat.error){
            throw resultaat.error;
        }

        let rijen = resultaat.data || [];

        alles = alles.concat(rijen);

        if(rijen.length < pagina){
            break;
        }

        vanaf += pagina;

    }

    return alles;

}


/* Bestaat de bijlagen-tabel nog niet (SQL nog niet
   gedraaid)? PostgREST geeft dan PGRST205 ("Could
   not find the table ... in the schema cache"),
   Postgres zelf 42P01. Alleen die fout degraderen
   we; andere fouten blijven echte sync-fouten. */
function syncBijlagenTabelFout(fout){

    if(!fout){
        return false;
    }

    let code = String(fout.code || "");
    let melding = String(fout.message || fout);

    return code === "PGRST205" ||
        code === "42P01" ||
        (
            melding.indexOf("horeca_bijlagen") !== -1 &&
            (
                /schema cache/i.test(melding) ||
                /does not exist/i.test(melding) ||
                /could not find/i.test(melding)
            )
        );

}


async function syncCloudBijlagen(){

    try{

        let rijen =
            await syncCloudTabel("horeca_bijlagen");

        syncBijlagenTabelOntbreekt = false;

        return rijen;

    }
    catch(fout){

        if(syncBijlagenTabelFout(fout)){

            syncBijlagenTabelOntbreekt = true;

            console.warn(
                "Tabel horeca_bijlagen bestaat nog niet; " +
                "bijlagen synchroniseren nog niet."
            );

            return [];

        }

        throw fout;

    }

}


async function syncCloudData(){

    let resultaten = await Promise.all([
        syncCloudTabel("horeca_restaurants"),
        syncCloudTabel("horeca_bezoeken"),
        syncCloudTabel("horeca_ideeen"),
        syncCloudTabel("horeca_fotos"),
        syncCloudBijlagen()
    ]);

    if(resultaten[0].length > 0){
        syncWenslijstKolomOntbreekt =
            !("wenslijst" in resultaten[0][0]);
    }

    return {
        restaurants: resultaten[0],
        bezoeken: resultaten[1],
        ideeen: resultaten[2],
        fotos: resultaten[3],
        bijlagen: resultaten[4],
        bijlagenOntbreekt: syncBijlagenTabelOntbreekt,
        wenslijstOntbreekt:
            syncWenslijstKolomOntbreekt
    };

}


function syncCloudAantallen(cloud){

    function actief(rijen){

        return rijen.filter(function(rij){
            return !rij.verwijderd_op;
        }).length;

    }

    return {
        restaurants: actief(cloud.restaurants),
        bezoeken: actief(cloud.bezoeken),
        ideeen: actief(cloud.ideeen),
        fotos: actief(cloud.fotos),
        bijlagen: actief(cloud.bijlagen || [])
    };

}


function syncNaarMap(rijen){

    let map = {};

    rijen.forEach(function(rij){
        map[String(rij.id)] = rij;
    });

    return map;

}


/* =====================================================
   RECORDS OMZETTEN
   ===================================================== */

function syncRestaurantNaarCloud(restaurant, nu){

    return {
        id: syncIdNaarCloud(restaurant.id),
        huishouden_id: syncHuishouden.id,
        naam: restaurant.naam || "",
        gemeente: restaurant.gemeente || null,
        keuken: restaurant.keuken || null,
        favoriet: !!restaurant.favoriet,
        verborgen: !!restaurant.verborgen,
        wenslijst: !!restaurant.wenslijst,
        lat: syncGetalOfNull(restaurant.lat),
        lng: syncGetalOfNull(restaurant.lng),
        score_legacy:
            syncGetalOfNull(restaurant.score),
        bijgewerkt_op:
            restaurant.bijgewerktOp || nu,
        verwijderd_op: null
    };

}


function syncBezoekNaarCloud(bezoek, nu){

    return {
        id: syncIdNaarCloud(bezoek.id),
        huishouden_id: syncHuishouden.id,
        restaurant_id:
            syncIdNaarCloud(bezoek.restaurantId),
        datum: syncDatumAlleen(bezoek.datum),
        score: syncGetalOfNull(bezoek.score),
        opmerking: bezoek.opmerking || null,
        bijgewerkt_op:
            bezoek.bijgewerktOp || nu,
        verwijderd_op: null
    };

}


function syncIdeeNaarCloud(idee, nu){

    return {
        id: syncIdNaarCloud(idee.id),
        huishouden_id: syncHuishouden.id,
        tekst: idee.tekst || "",
        datum: syncDatumAlleen(idee.datum),
        bijgewerkt_op:
            idee.bijgewerktOp || nu,
        verwijderd_op: null
    };

}


function syncRestaurantNaarLokaal(rij){

    let restaurant = {
        id: syncIdNaarLokaal(rij.id),
        naam: rij.naam || "",
        gemeente: rij.gemeente || "",
        keuken: rij.keuken || "",
        favoriet: !!rij.favoriet,
        verborgen: !!rij.verborgen,
        wenslijst: !!rij.wenslijst,
        bijgewerktOp: rij.bijgewerkt_op
    };

    if(rij.lat !== null && rij.lat !== undefined){
        restaurant.lat = rij.lat;
    }

    if(rij.lng !== null && rij.lng !== undefined){
        restaurant.lng = rij.lng;
    }

    if(
        rij.score_legacy !== null &&
        rij.score_legacy !== undefined
    ){
        restaurant.score = rij.score_legacy;
    }

    return restaurant;

}


function syncBezoekNaarLokaal(rij){

    return {
        id: syncIdNaarLokaal(rij.id),
        restaurantId:
            syncIdNaarLokaal(rij.restaurant_id),
        datum: rij.datum || "",
        score:
            rij.score === null ||
            rij.score === undefined
                ? ""
                : rij.score,
        opmerking: rij.opmerking || "",
        bijgewerktOp: rij.bijgewerkt_op
    };

}


function syncIdeeNaarLokaal(rij){

    return {
        id: syncIdNaarLokaal(rij.id),
        tekst: rij.tekst || "",
        datum: rij.datum || "",
        bijgewerktOp: rij.bijgewerkt_op
    };

}


/* Pad bewaart de echte extensie (v2.5); bestaande
   pdf-bijlagen houden zo hun bijlage-<id>.pdf-pad. */
function syncBijlagePad(bijlage){

    let id = bijlage && typeof bijlage === "object"
        ? bijlage.id
        : bijlage;

    return syncHuishouden.id +
        "/bijlage-" +
        syncIdNaarCloud(id) +
        "." +
        bijlageExtensieVan(
            bijlage && typeof bijlage === "object"
                ? bijlage
                : null
        );

}


function syncBijlageNaarCloud(bijlage, nu){

    return {
        id: syncIdNaarCloud(bijlage.id),
        huishouden_id: syncHuishouden.id,
        restaurant_id:
            syncIdNaarCloud(bijlage.restaurantId),
        bestandsnaam: bijlage.bestandsnaam || "bijlage",
        storage_pad:
            bijlage.storagePad ||
            syncBijlagePad(bijlage),
        grootte:
            bijlage.grootte === null ||
            bijlage.grootte === undefined
                ? null
                : Number(bijlage.grootte),
        bijgewerkt_op: bijlage.bijgewerktOp || nu,
        verwijderd_op: null
    };

}


function syncBijlageNaarLokaal(rij, dataUrl){

    let bijlage = {
        id: syncIdNaarLokaal(rij.id),
        restaurantId:
            syncIdNaarLokaal(rij.restaurant_id),
        bestandsnaam: rij.bestandsnaam || "bijlage",
        grootte: rij.grootte,
        storagePad: rij.storage_pad,
        bijgewerktOp: rij.bijgewerkt_op
    };

    if(dataUrl){
        bijlage.data = dataUrl;
    }

    return bijlage;

}


/* =====================================================
   FOTO'S: DATA-URL <-> BLOB
   ===================================================== */

function syncDataUrlNaarBlob(dataUrl){

    let delen = String(dataUrl).split(",");

    if(delen.length < 2){
        throw new Error("Ongeldige foto-data");
    }

    let kop = delen[0];
    let mimeMatch = kop.match(/data:([^;]+)/);
    let mime = mimeMatch ? mimeMatch[1] : "image/jpeg";

    let binair = atob(delen.slice(1).join(","));
    let bytes = new Uint8Array(binair.length);

    for(let i = 0; i < binair.length; i++){
        bytes[i] = binair.charCodeAt(i);
    }

    return {
        blob: new Blob([bytes], { type: mime }),
        mime: mime
    };

}


function syncExtensie(mime, dataUrl){

    let bekend = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
        "image/gif": "gif",
        "image/heic": "heic",
        "image/heif": "heif"
    };

    if(bekend[mime]){
        return bekend[mime];
    }

    let match =
        String(dataUrl).match(/^data:image\/([a-z0-9]+)/i);

    return match ? match[1].toLowerCase() : "jpg";

}


function syncBlobNaarDataUrl(blob){

    return new Promise(function(resolve, reject){

        let reader = new FileReader();

        reader.onload = function(){
            resolve(reader.result);
        };

        reader.onerror = function(){
            reject(reader.error);
        };

        reader.readAsDataURL(blob);

    });

}


/* =====================================================
   VERWIJDERWACHTRIJ VERWERKEN
   ===================================================== */

async function syncSoftDelete(tabel, ids, nu){

    if(ids.length === 0){
        return;
    }

    let resultaat = await syncClient
        .from(tabel)
        .update({ verwijderd_op: nu })
        .eq("huishouden_id", syncHuishouden.id)
        .in("id", ids);

    if(resultaat.error){
        throw resultaat.error;
    }

}


async function syncWachtrijVerwerken(cloud, nu, lokaal){

    let wachtrij = syncWachtrij();

    syncWachtrijGeweigerd = 0;

    if(wachtrij.length === 0){
        return 0;
    }

    /* Ingelogd als lid: verwijderingen (bv. lokaal
       gedaan vóór het inloggen) mogen niet door.
       Wachtrij leegmaken in plaats van elke sync
       opnieuw te falen; de pull hieronder haalt de
       records lokaal terug. */
    if(!syncMagVerwijderen()){

        syncWachtrijGeweigerd = wachtrij.length;
        syncWachtrijBewaren([]);
        return 0;

    }

    let restaurantIds = [];
    let bezoekIds = [];
    let ideeIds = [];
    let fotoIds = [];
    let bijlageIds = [];

    wachtrij.forEach(function(item){

        if(item.type === "restaurant"){
            restaurantIds.push(item.id);
        }
        else if(item.type === "bezoek"){
            bezoekIds.push(item.id);
        }
        else if(item.type === "idee"){
            ideeIds.push(item.id);
        }
        else if(item.type === "bijlage"){
            bijlageIds.push(String(item.id));
        }
        else if(item.type === "foto"){

            if(/^[rb]-/.test(String(item.id))){
                fotoIds.push(String(item.id));
            }
            else{

                /* Legacy-wachtrij (vóór v15): alleen het
                   numerieke id, store onbekend. Afleiden
                   uit welke store de foto nog heeft: de
                   andere is de verwijderde. Hebben beide
                   stores hem nog, dan niets geprefixte
                   verwijderen; heeft geen van beide hem,
                   dan beide. De ongeprefixte legacy-rij
                   gaat altijd mee. */

                fotoIds.push(String(item.id));

                let inRestaurant = lokaal &&
                    lokaal.fotosRestaurant.some(
                        function(foto){
                            return String(foto.id) ===
                                String(item.id);
                        }
                    );

                let inBezoek = lokaal &&
                    lokaal.fotosBezoek.some(
                        function(foto){
                            return String(foto.id) ===
                                String(item.id);
                        }
                    );

                if(inRestaurant && !inBezoek){
                    fotoIds.push("b-" + item.id);
                }
                else if(inBezoek && !inRestaurant){
                    fotoIds.push("r-" + item.id);
                }
                else if(!inRestaurant && !inBezoek){
                    fotoIds.push("r-" + item.id);
                    fotoIds.push("b-" + item.id);
                }

            }

        }

    });

    /* Kinderen van verwijderde restaurants/bezoeken
       ook soft-deleten, anders komen ze bij de pull
       als wezen terug. */

    cloud.bezoeken.forEach(function(bezoek){

        if(
            restaurantIds.indexOf(
                String(bezoek.restaurant_id)
            ) !== -1 &&
            bezoekIds.indexOf(String(bezoek.id)) === -1
        ){
            bezoekIds.push(String(bezoek.id));
        }

    });

    cloud.fotos.forEach(function(foto){

        let ouderWeg =
            (
                foto.restaurant_id &&
                restaurantIds.indexOf(
                    String(foto.restaurant_id)
                ) !== -1
            ) ||
            (
                foto.bezoek_id &&
                bezoekIds.indexOf(
                    String(foto.bezoek_id)
                ) !== -1
            );

        if(
            ouderWeg &&
            fotoIds.indexOf(String(foto.id)) === -1
        ){
            fotoIds.push(String(foto.id));
        }

    });

    (cloud.bijlagen || []).forEach(function(bijlage){

        if(
            restaurantIds.indexOf(
                String(bijlage.restaurant_id)
            ) !== -1 &&
            bijlageIds.indexOf(String(bijlage.id)) === -1
        ){
            bijlageIds.push(String(bijlage.id));
        }

    });

    try{

        await syncSoftDelete(
            "horeca_fotos", fotoIds, nu
        );

        /* Bijlagen alleen soft-deleten als de tabel
           bestaat; anders blijven de wachtrij-items
           staan tot de SQL gedraaid is. */
        if(!cloud.bijlagenOntbreekt){

            await syncSoftDelete(
                "horeca_bijlagen", bijlageIds, nu
            );

        }

        await syncSoftDelete(
            "horeca_bezoeken", bezoekIds, nu
        );

        await syncSoftDelete(
            "horeca_restaurants", restaurantIds, nu
        );

        await syncSoftDelete(
            "horeca_ideeen", ideeIds, nu
        );

    }
    catch(fout){

        /* Database weigert (rechten-SQL gedraaid en
           dit account is geen eigenaar, bv. rol net
           gewijzigd): niet eindeloos opnieuw proberen,
           wachtrij leegmaken en melden. */
        let melding = String(
            fout && fout.message || fout
        );

        if(
            /alleen de eigenaar/i.test(melding) ||
            String(fout && fout.code) === "42501"
        ){

            syncWachtrijGeweigerd = wachtrij.length;
            syncWachtrijBewaren([]);
            return 0;

        }

        throw fout;

    }

    /* Lokale cloud-kopie bijwerken zodat de pull
       hieronder de verwijderingen meteen ziet. */

    function markeer(rijen, ids){

        rijen.forEach(function(rij){

            if(ids.indexOf(String(rij.id)) !== -1){
                rij.verwijderd_op = nu;
            }

        });

    }

    markeer(cloud.restaurants, restaurantIds);
    markeer(cloud.bezoeken, bezoekIds);
    markeer(cloud.ideeen, ideeIds);
    markeer(cloud.fotos, fotoIds);

    if(!cloud.bijlagenOntbreekt){
        markeer(cloud.bijlagen || [], bijlageIds);
    }

    /* Wachtrij leegmaken, behalve bijlage-items als
       de bijlagen-tabel nog niet bestaat. */
    syncWachtrijBewaren(
        cloud.bijlagenOntbreekt
            ? wachtrij.filter(function(item){
                return item.type === "bijlage";
            })
            : []
    );

    return wachtrij.length;

}


/* =====================================================
   UPLOADEN (lokaal -> cloud)
   ===================================================== */

function syncMoetUploaden(lokaal, cloudRij){

    if(!cloudRij){
        return true;
    }

    let lokaleTijd = syncTijd(lokaal.bijgewerktOp);
    let cloudTijd = syncTijd(cloudRij.bijgewerkt_op);

    if(cloudRij.verwijderd_op){

        /* Herstellen mag alleen de eigenaar: een lid
           wekt verwijderde records nooit terug tot
           leven, ook niet met een nieuwere lokale
           kopie. De pull verwijdert ze lokaal. */
        if(!syncMagVerwijderen()){
            return false;
        }

        /* Alleen terug tot leven wekken als het lokale
           record aantoonbaar nieuwer is dan de
           verwijdering. */

        return lokaleTijd >
            syncTijd(cloudRij.verwijderd_op);

    }

    if(!lokaleTijd){

        /* Oud record zonder tijdstempel dat al in de
           cloud staat: cloud wint, niets overschrijven. */

        return false;

    }

    return lokaleTijd > cloudTijd;

}


async function syncUpsertInStukken(tabel, rijen, typeSleutel){

    let stuk = 200;
    let aantal = 0;
    let misluktIds = [];
    let fouten = [];

    for(let i = 0; i < rijen.length; i += stuk){

        let deel = rijen.slice(i, i + stuk);

        let resultaat = await syncClient
            .from(tabel)
            .upsert(deel, { onConflict: "id" });

        if(!resultaat.error){
            aantal += deel.length;
            continue;
        }

        /* Eén slecht record mag niet de hele chunk (en
           dus de hele sync) blokkeren: probeer de
           records van deze chunk één voor één en
           rapporteer welke faalden. */

        console.error(
            "Upsert-chunk mislukt, per record opnieuw:",
            tabel,
            resultaat.error
        );

        for(let j = 0; j < deel.length; j++){

            let enkel = await syncClient
                .from(tabel)
                .upsert(deel[j], { onConflict: "id" });

            if(enkel.error){

                misluktIds.push(String(deel[j].id));

                fouten.push(
                    syncTekst("syncRecordUploadFout", {
                        type: t(typeSleutel),
                        id: deel[j].id,
                        melding:
                            enkel.error.message ||
                            String(enkel.error)
                    })
                );

            }
            else{
                aantal++;
            }

        }

    }

    return {
        aantal: aantal,
        misluktIds: misluktIds,
        fouten: fouten
    };

}


async function syncUploaden(lokaal, cloud, nu, voortgang){

    let geupload = {
        restaurants: 0,
        bezoeken: 0,
        ideeen: 0,
        fotos: 0,
        bijlagen: 0
    };

    let fouten = [];

    let cloudRestaurants = syncNaarMap(cloud.restaurants);
    let cloudBezoeken = syncNaarMap(cloud.bezoeken);
    let cloudIdeeen = syncNaarMap(cloud.ideeen);
    let cloudFotos = syncNaarMap(cloud.fotos);
    let cloudBijlagen =
        syncNaarMap(cloud.bijlagen || []);

    let overgeslagen = {
        bezoeken: [],
        fotos: [],
        bijlagen: []
    };

    /* Restaurants eerst (bezoeken verwijzen ernaar). */

    let restaurantRijen = lokaal.restaurants
        .filter(function(restaurant){

            return syncMoetUploaden(
                restaurant,
                cloudRestaurants[String(restaurant.id)]
            );

        })
        .map(function(restaurant){
            return syncRestaurantNaarCloud(restaurant, nu);
        });

    function zonderWenslijst(rijen){

        return rijen.map(function(rij){

            let kopie = Object.assign({}, rij);
            delete kopie.wenslijst;
            return kopie;

        });

    }

    let restaurantResultaat = await syncUpsertInStukken(
        "horeca_restaurants",
        cloud.wenslijstOntbreekt
            ? zonderWenslijst(restaurantRijen)
            : restaurantRijen,
        "syncTypeRestaurant"
    );

    /* Cloud was leeg, dus kolomstatus onbekend:
       faalt alles op de wenslijst-kolom, dan opnieuw
       zonder dat veld. De rest van de sync loopt
       gewoon door. */
    if(
        !cloud.wenslijstOntbreekt &&
        restaurantRijen.length > 0 &&
        restaurantResultaat.aantal === 0 &&
        restaurantResultaat.fouten.some(
            function(f){
                return /wenslijst/i.test(f);
            }
        )
    ){

        syncWenslijstKolomOntbreekt = true;
        cloud.wenslijstOntbreekt = true;

        restaurantResultaat =
            await syncUpsertInStukken(
                "horeca_restaurants",
                zonderWenslijst(restaurantRijen),
                "syncTypeRestaurant"
            );

    }

    geupload.restaurants = restaurantResultaat.aantal;
    fouten = fouten.concat(restaurantResultaat.fouten);

    /* Welke restaurants bestaan straks zeker in de
       cloud? Actieve cloud-restaurants plus lokale
       restaurants waarvan de upload niet faalde.
       Bezoeken die naar iets anders verwijzen zijn
       weesrecords (restaurant lokaal verwijderd):
       overslaan bij upload, lokaal bewaren en melden,
       in plaats van de hele sync op de FK te laten
       stuklopen. */

    let bekendeRestaurantIds = {};

    cloud.restaurants.forEach(function(rij){

        if(!rij.verwijderd_op){
            bekendeRestaurantIds[String(rij.id)] = true;
        }

    });

    lokaal.restaurants.forEach(function(restaurant){

        let id = String(restaurant.id);

        if(
            restaurantResultaat.misluktIds.indexOf(id) === -1 &&
            !(
                cloudRestaurants[id] &&
                cloudRestaurants[id].verwijderd_op &&
                !syncMoetUploaden(
                    restaurant,
                    cloudRestaurants[id]
                )
            )
        ){
            bekendeRestaurantIds[id] = true;
        }

    });

    let geldigeBezoeken = [];

    lokaal.bezoeken.forEach(function(bezoek){

        if(
            bekendeRestaurantIds[
                String(bezoek.restaurantId)
            ]
        ){
            geldigeBezoeken.push(bezoek);
        }
        else{

            overgeslagen.bezoeken.push({
                id: bezoek.id,
                datum: bezoek.datum || "",
                restaurantId: bezoek.restaurantId,
                score: bezoek.score,
                opmerking: bezoek.opmerking || ""
            });

        }

    });

    let bezoekRijen = geldigeBezoeken
        .filter(function(bezoek){

            return syncMoetUploaden(
                bezoek,
                cloudBezoeken[String(bezoek.id)]
            );

        })
        .map(function(bezoek){
            return syncBezoekNaarCloud(bezoek, nu);
        });

    let bezoekResultaat = await syncUpsertInStukken(
        "horeca_bezoeken",
        bezoekRijen,
        "syncTypeBezoek"
    );

    geupload.bezoeken = bezoekResultaat.aantal;
    fouten = fouten.concat(bezoekResultaat.fouten);

    let ideeRijen = lokaal.ideeen
        .filter(function(idee){

            return syncMoetUploaden(
                idee,
                cloudIdeeen[String(idee.id)]
            );

        })
        .map(function(idee){
            return syncIdeeNaarCloud(idee, nu);
        });

    let ideeResultaat = await syncUpsertInStukken(
        "horeca_ideeen",
        ideeRijen,
        "syncTypeIdee"
    );

    geupload.ideeen = ideeResultaat.aantal;
    fouten = fouten.concat(ideeResultaat.fouten);

    /* Bekende bezoeken voor foto-controle hieronder:
       actieve cloud-bezoeken plus geldige lokale
       bezoeken waarvan de upload niet faalde. */

    let bekendeBezoekIds = {};

    cloud.bezoeken.forEach(function(rij){

        if(!rij.verwijderd_op){
            bekendeBezoekIds[String(rij.id)] = true;
        }

    });

    geldigeBezoeken.forEach(function(bezoek){

        let id = String(bezoek.id);

        if(bezoekResultaat.misluktIds.indexOf(id) === -1){
            bekendeBezoekIds[id] = true;
        }

    });

    /* Foto's één voor één, met voortgang. Een fout bij
       één foto stopt de rest niet; opnieuw syncen
       probeert alleen wat nog ontbreekt. */

    let lokaleFotos = [];

    lokaal.fotosRestaurant.forEach(function(foto){

        lokaleFotos.push({
            foto: foto,
            restaurantId: foto.restaurantId,
            bezoekId: null,
            cloudId: syncFotoCloudId(true, foto.id)
        });

    });

    lokaal.fotosBezoek.forEach(function(foto){

        lokaleFotos.push({
            foto: foto,
            restaurantId: null,
            bezoekId: foto.bezoekId,
            cloudId: syncFotoCloudId(false, foto.id)
        });

    });

    /* Weesfoto's (ouder-restaurant/bezoek bestaat
       lokaal noch in de cloud, of het bezoek is zelf
       een weesrecord) overslaan en melden, net als
       weesbezoeken hierboven. */

    let geldigeFotos = lokaleFotos.filter(function(item){

        let ouderBekend =
            item.restaurantId !== null &&
            item.restaurantId !== undefined
                ? !!bekendeRestaurantIds[
                    String(item.restaurantId)
                ]
                : !!bekendeBezoekIds[
                    String(item.bezoekId)
                ];

        if(!ouderBekend){

            overgeslagen.fotos.push({
                id: item.foto.id,
                datum: item.foto.datum || "",
                ouderId:
                    item.restaurantId !== null &&
                    item.restaurantId !== undefined
                        ? item.restaurantId
                        : item.bezoekId
            });

        }

        return ouderBekend;

    });

    let teUploaden = geldigeFotos.filter(function(item){

        /* Op geprefixt cloud-id zoeken: een bestaande
           ongeprefixte legacy-rij telt niet als
           "al aanwezig", zodat elke geldige foto één
           keer opnieuw onder het juiste id uploadt. */

        return syncMoetUploaden(
            item.foto,
            cloudFotos[item.cloudId]
        );

    });

    let fotoUploadMislukt = false;

    for(let i = 0; i < teUploaden.length; i++){

        let item = teUploaden[i];
        let foto = item.foto;

        voortgang(
            syncTekst("syncFotoUpload", {
                huidig: i + 1,
                totaal: teUploaden.length
            })
        );

        try{

            if(!foto.data){
                throw new Error("Foto zonder data");
            }

            let omgezet = syncDataUrlNaarBlob(foto.data);

            let pad =
                syncHuishouden.id +
                "/" +
                item.cloudId +
                "." +
                syncExtensie(omgezet.mime, foto.data);

            let upload = await syncClient.storage
                .from(SYNC_BUCKET)
                .upload(pad, omgezet.blob, {
                    contentType: omgezet.mime,
                    upsert: true
                });

            if(upload.error){
                throw upload.error;
            }

            let rij = {
                id: item.cloudId,
                huishouden_id: syncHuishouden.id,
                restaurant_id:
                    item.restaurantId === null ||
                    item.restaurantId === undefined
                        ? null
                        : syncIdNaarCloud(item.restaurantId),
                bezoek_id:
                    item.bezoekId === null ||
                    item.bezoekId === undefined
                        ? null
                        : syncIdNaarCloud(item.bezoekId),
                storage_pad: pad,
                datum: syncDatumAlleen(foto.datum),
                bijgewerkt_op: foto.bijgewerktOp || nu,
                verwijderd_op: null
            };

            let resultaat = await syncClient
                .from("horeca_fotos")
                .upsert(rij, { onConflict: "id" });

            if(resultaat.error){
                throw resultaat.error;
            }

            geupload.fotos++;

        }
        catch(fout){

            fotoUploadMislukt = true;

            console.error(
                "Foto uploaden mislukt:",
                foto.id,
                fout
            );

            fouten.push(
                syncTekst("syncFotoUploadFout", {
                    id: foto.id,
                    melding:
                        fout.message || String(fout)
                })
            );

        }

    }

    /* Bijlagen één voor één uploaden, net als
       foto's. Bestaat de tabel nog niet, dan slaan we
       dit deel stil over (melding staat in de
       bijlagen-sectie op de detailpagina); de rest
       van de sync gaat gewoon door. */

    if(!cloud.bijlagenOntbreekt){

        let lokaleBijlagen = lokaal.bijlagen || [];

        let geldigeBijlagen = lokaleBijlagen.filter(
            function(bijlage){

                let ouderBekend =
                    !!bekendeRestaurantIds[
                        String(bijlage.restaurantId)
                    ];

                if(!ouderBekend){

                    overgeslagen.bijlagen.push({
                        id: bijlage.id,
                        bestandsnaam:
                            bijlage.bestandsnaam || ""
                    });

                }

                return ouderBekend;

            }
        );

        let teUploadenBijlagen = geldigeBijlagen.filter(
            function(bijlage){

                return syncMoetUploaden(
                    bijlage,
                    cloudBijlagen[String(bijlage.id)]
                );

            }
        );

        for(
            let i = 0;
            i < teUploadenBijlagen.length;
            i++
        ){

            let bijlage = teUploadenBijlagen[i];

            try{

                if(!bijlage.data){

                    /* Alleen metadata lokaal (bv. na een
                       backup-herstel) en niets actiefs in
                       de cloud om de inhoud van te halen:
                       melden, niet uploaden. Staat de
                       bijlage wél actief in de cloud, dan
                       vult de pull de inhoud aan. */

                    let cloudRij =
                        cloudBijlagen[String(bijlage.id)];

                    if(!cloudRij || cloudRij.verwijderd_op){

                        fouten.push(syncTekst(
                            "syncBijlageZonderInhoud",
                            {
                                naam:
                                    bijlage.bestandsnaam ||
                                    String(bijlage.id)
                            }
                        ));

                    }

                    continue;

                }

                let omgezet =
                    syncDataUrlNaarBlob(bijlage.data);

                let pad = syncBijlagePad(bijlage);

                /* Mime uit de extensie (betrouwbaarder
                   dan file.type/data-URL op iOS, bv.
                   heic/docx zonder type). */
                let uploadBlob = new Blob(
                    [omgezet.blob],
                    { type: bijlageMime(bijlage) }
                );

                let upload = await syncClient.storage
                    .from(SYNC_BUCKET)
                    .upload(pad, uploadBlob, {
                        contentType: bijlageMime(bijlage),
                        upsert: true
                    });

                if(upload.error){
                    throw upload.error;
                }

                bijlage.storagePad = pad;

                let resultaat = await syncClient
                    .from("horeca_bijlagen")
                    .upsert(
                        syncBijlageNaarCloud(bijlage, nu),
                        { onConflict: "id" }
                    );

                if(resultaat.error){

                    if(syncBijlagenTabelFout(resultaat.error)){

                        /* Tabel verdween onderweg / bestond
                           toch niet: degraderen. */
                        syncBijlagenTabelOntbreekt = true;
                        cloud.bijlagenOntbreekt = true;
                        break;

                    }

                    throw resultaat.error;

                }

                /* Cloudpad lokaal bewaren, zodat openen
                   via een signed URL kan. Rechtstreeks in
                   de store, zonder tijdstempel-wijziging:
                   geen sync-lus. Niet als de bijlage
                   tijdens deze sync alweer verwijderd is
                   (wachtrij-item), anders komt ze lokaal
                   even terug. */
                let intussenVerwijderd =
                    syncWachtrij().some(function(item){
                        return item.type === "bijlage" &&
                            String(item.id) ===
                            String(bijlage.id);
                    });

                if(!intussenVerwijderd){
                    await syncStoreZet("bijlagen", bijlage);
                }

                geupload.bijlagen++;

            }
            catch(fout){

                console.error(
                    "Bijlage uploaden mislukt:",
                    bijlage.id,
                    fout
                );

                fouten.push(syncTekst(
                    "syncBijlageUploadFout",
                    {
                        naam:
                            bijlage.bestandsnaam ||
                            String(bijlage.id),
                        melding:
                            fout.message || String(fout)
                    }
                ));

            }

        }

    }

    /* Legacy-opruiming: pas als elke geldige lokale
       foto onder zijn geprefixte id in de cloud staat
       (net geüpload of al aanwezig) en er geen foto-
       upload faalde, mogen de ongeprefixte rijen van
       vóór v15 soft-deleted worden. Zo krijgt een
       tweede toestel geen dubbels en gaat er niets
       verloren als de her-upload halverwege stopt:
       dan blijven de legacy-rijen staan en probeert
       de volgende sync opnieuw. Lokaal wordt hier
       nooit iets verwijderd. */

    if(!fotoUploadMislukt && syncMagVerwijderen()){

        let legacyIds = cloud.fotos
            .filter(function(rij){
                return !rij.verwijderd_op &&
                    !syncFotoIdUitCloud(rij.id);
            })
            .map(function(rij){
                return String(rij.id);
            });

        if(legacyIds.length > 0){

            try{

                await syncSoftDelete(
                    "horeca_fotos", legacyIds, nu
                );

                cloud.fotos.forEach(function(rij){

                    if(
                        legacyIds.indexOf(
                            String(rij.id)
                        ) !== -1
                    ){
                        rij.verwijderd_op = nu;
                    }

                });

            }
            catch(fout){

                console.error(
                    "Legacy foto-rijen opruimen mislukt:",
                    fout
                );

                fouten.push(
                    syncTekst("syncFotoUploadFout", {
                        id: legacyIds.join(","),
                        melding:
                            fout.message || String(fout)
                    })
                );

            }

        }

    }

    return {
        geupload: geupload,
        fouten: fouten,
        overgeslagen: overgeslagen,
        wenslijstOntbreekt:
            !!cloud.wenslijstOntbreekt ||
            syncWenslijstKolomOntbreekt
    };

}


function syncWeesTekst(overgeslagen){

    if(!overgeslagen){
        return "";
    }

    let details = [];

    (overgeslagen.bezoeken || []).forEach(function(item){

        /* Toon wat het weesbezoek wél bevat, zodat
           Lieven kan beslissen of het inhoud heeft.
           Nooit "undefined" of "?" in de UI. */

        let inhoud = [];

        inhoud.push(
            item.datum
                ? syncTekst("syncWeesDatum", {
                    datum: String(item.datum).slice(0, 10)
                })
                : t("syncWeesGeenDatum")
        );

        inhoud.push(
            item.score !== null &&
            item.score !== undefined &&
            item.score !== ""
                ? syncTekst("syncWeesScore", {
                    score: item.score
                })
                : t("syncWeesGeenScore")
        );

        let opmerking =
            String(item.opmerking || "").trim();

        if(opmerking.length > 40){
            opmerking =
                opmerking.slice(0, 40) + "…";
        }

        inhoud.push(
            opmerking
                ? syncTekst("syncWeesOpmerking", {
                    opmerking: opmerking
                })
                : t("syncWeesGeenOpmerking")
        );

        details.push(
            syncTekst("syncWeesBezoek", {
                id: item.id,
                inhoud: inhoud.join(", ")
            })
        );

    });

    let delen = [];

    if(details.length > 0){

        let getoond = details.slice(0, 10).join(" · ");

        if(details.length > 10){
            getoond += " · …";
        }

        delen.push(
            syncTekst("syncWeesBezoeken", {
                aantal: details.length,
                details: getoond
            })
        );

    }

    let fotos = overgeslagen.fotos || [];

    if(fotos.length > 0){

        let ids = fotos.slice(0, 10).map(function(item){
            return item.id;
        }).join(", ");

        if(fotos.length > 10){
            ids += ", …";
        }

        delen.push(
            syncTekst("syncWeesFotos", {
                aantal: fotos.length,
                ids: ids
            })
        );

    }

    let bijlagen = overgeslagen.bijlagen || [];

    if(bijlagen.length > 0){

        let namen = bijlagen.slice(0, 10).map(
            function(item){
                return item.bestandsnaam ||
                    String(item.id);
            }
        ).join(", ");

        if(bijlagen.length > 10){
            namen += ", …";
        }

        delen.push(
            syncTekst("syncWeesBijlagen", {
                aantal: bijlagen.length,
                details: namen
            })
        );

    }

    return delen.join(" ");

}


/* =====================================================
   OPHALEN (cloud -> lokaal)
   ===================================================== */

async function syncLokaalVerwijderenMetKinderen(
    lokaal,
    verwijderdeRestaurantIds,
    verwijderdeBezoekIds
){

    let bezoekIds = {};

    Object.keys(verwijderdeBezoekIds).forEach(function(id){
        bezoekIds[String(id)] = true;
    });

    for(let i = 0; i < lokaal.bezoeken.length; i++){

        let bezoek = lokaal.bezoeken[i];

        if(
            verwijderdeRestaurantIds[
                String(bezoek.restaurantId)
            ]
        ){
            bezoekIds[String(bezoek.id)] = true;
        }

    }

    for(let i = 0; i < lokaal.fotosRestaurant.length; i++){

        let foto = lokaal.fotosRestaurant[i];

        if(
            verwijderdeRestaurantIds[
                String(foto.restaurantId)
            ]
        ){

            await syncStoreVerwijder(
                "fotosRestaurant",
                foto.id
            );

        }

    }

    for(let i = 0; i < lokaal.fotosBezoek.length; i++){

        let foto = lokaal.fotosBezoek[i];

        if(bezoekIds[String(foto.bezoekId)]){

            await syncStoreVerwijder(
                "fotosBezoek",
                foto.id
            );

        }

    }

    for(
        let i = 0;
        i < (lokaal.bijlagen || []).length;
        i++
    ){

        let bijlage = lokaal.bijlagen[i];

        if(
            verwijderdeRestaurantIds[
                String(bijlage.restaurantId)
            ]
        ){

            await syncStoreVerwijder(
                "bijlagen",
                bijlage.id
            );

        }

    }

    let bezoekIdLijst = Object.keys(bezoekIds);

    for(let i = 0; i < bezoekIdLijst.length; i++){

        await syncStoreVerwijder(
            "bezoeken",
            syncIdNaarLokaal(bezoekIdLijst[i])
        );

    }

    let restaurantIdLijst =
        Object.keys(verwijderdeRestaurantIds);

    for(let i = 0; i < restaurantIdLijst.length; i++){

        await syncStoreVerwijder(
            "restaurants",
            syncIdNaarLokaal(restaurantIdLijst[i])
        );

    }

}


async function syncDownloaden(lokaal, cloud, voortgang){

    let gedownload = {
        restaurants: 0,
        bezoeken: 0,
        ideeen: 0,
        fotos: 0,
        bijlagen: 0
    };

    let fouten = [];

    let lokaleRestaurants =
        syncNaarMap(lokaal.restaurants);
    let lokaleBezoeken =
        syncNaarMap(lokaal.bezoeken);
    let lokaleIdeeen =
        syncNaarMap(lokaal.ideeen);
    let lokaleBijlagen =
        syncNaarMap(lokaal.bijlagen || []);

    let lokaleFotos = {};

    lokaal.fotosRestaurant.forEach(function(foto){
        lokaleFotos[syncFotoCloudId(true, foto.id)] = foto;
    });

    lokaal.fotosBezoek.forEach(function(foto){
        lokaleFotos[syncFotoCloudId(false, foto.id)] = foto;
    });

    function moetDownloaden(cloudRij, lokaalRecord){

        if(!lokaalRecord){
            return true;
        }

        return syncTijd(cloudRij.bijgewerkt_op) >
            syncTijd(lokaalRecord.bijgewerktOp);

    }

    /* Verwijderingen eerst verwerken. */

    let verwijderdeRestaurants = {};
    let verwijderdeBezoeken = {};

    cloud.restaurants.forEach(function(rij){

        if(rij.verwijderd_op){
            verwijderdeRestaurants[String(rij.id)] = true;
        }

    });

    cloud.bezoeken.forEach(function(rij){

        if(rij.verwijderd_op){
            verwijderdeBezoeken[String(rij.id)] = true;
        }

    });

    await syncLokaalVerwijderenMetKinderen(
        lokaal,
        verwijderdeRestaurants,
        verwijderdeBezoeken
    );

    for(let i = 0; i < cloud.ideeen.length; i++){

        let rij = cloud.ideeen[i];

        if(rij.verwijderd_op){

            await syncStoreVerwijder(
                "ideeen",
                syncIdNaarLokaal(rij.id)
            );

        }

    }

    for(let i = 0; i < cloud.fotos.length; i++){

        let rij = cloud.fotos[i];

        if(rij.verwijderd_op){

            /* Alleen geprefixte rijen verwijderen lokaal,
               en alleen in hun eigen store. Een soft-
               deleted ongeprefixte legacy-rij (opruiming
               na de v15-migratie) mag nooit lokale
               foto's wissen: door de id-botsing is niet
               zeker bij welke store hij hoorde. */

            let ontleed = syncFotoIdUitCloud(rij.id);

            if(ontleed){

                await syncStoreVerwijder(
                    ontleed.isRestaurantFoto
                        ? "fotosRestaurant"
                        : "fotosBezoek",
                    ontleed.lokaalId
                );

            }

        }

    }

    /* Soft-deleted bijlagen lokaal verwijderen,
       zodat ze niet terugkeren vóór een herstel uit
       de prullenbak. Bestaat de tabel nog niet, dan
       raken we lokale bijlagen niet aan. */

    if(!cloud.bijlagenOntbreekt){

        for(
            let i = 0;
            i < (cloud.bijlagen || []).length;
            i++
        ){

            let rij = cloud.bijlagen[i];

            if(rij.verwijderd_op){

                await syncStoreVerwijder(
                    "bijlagen",
                    syncIdNaarLokaal(rij.id)
                );

            }

        }

    }

    /* Actieve records mergen. */

    for(let i = 0; i < cloud.restaurants.length; i++){

        let rij = cloud.restaurants[i];

        if(rij.verwijderd_op){
            continue;
        }

        if(
            moetDownloaden(
                rij,
                lokaleRestaurants[String(rij.id)]
            )
        ){

            let lokaalRestaurant =
                syncRestaurantNaarLokaal(rij);

            /* Kolom bestaat nog niet in de cloud:
               lokale wenslijst niet overschrijven. */
            if(!("wenslijst" in rij)){

                let bestaand =
                    lokaleRestaurants[String(rij.id)];

                lokaalRestaurant.wenslijst = !!(
                    bestaand &&
                    bestaand.wenslijst === true
                );

            }

            await syncStoreZet(
                "restaurants",
                lokaalRestaurant
            );

            gedownload.restaurants++;

        }

    }

    for(let i = 0; i < cloud.bezoeken.length; i++){

        let rij = cloud.bezoeken[i];

        if(
            rij.verwijderd_op ||
            verwijderdeRestaurants[
                String(rij.restaurant_id)
            ]
        ){
            continue;
        }

        if(
            moetDownloaden(
                rij,
                lokaleBezoeken[String(rij.id)]
            )
        ){

            await syncStoreZet(
                "bezoeken",
                syncBezoekNaarLokaal(rij)
            );

            gedownload.bezoeken++;

        }

    }

    for(let i = 0; i < cloud.ideeen.length; i++){

        let rij = cloud.ideeen[i];

        if(rij.verwijderd_op){
            continue;
        }

        if(
            moetDownloaden(
                rij,
                lokaleIdeeen[String(rij.id)]
            )
        ){

            await syncStoreZet(
                "ideeen",
                syncIdeeNaarLokaal(rij)
            );

            gedownload.ideeen++;

        }

    }

    /* Foto's downloaden die lokaal ontbreken of
       nieuwer zijn in de cloud. */

    let teDownloaden = cloud.fotos.filter(function(rij){

        if(rij.verwijderd_op){
            return false;
        }

        /* Ongeprefixte legacy-rijen nooit downloaden:
           door de id-botsing kan de ouder verkeerd
           zijn. De geprefixte her-upload vervangt ze. */

        if(!syncFotoIdUitCloud(rij.id)){
            return false;
        }

        if(
            rij.restaurant_id &&
            verwijderdeRestaurants[
                String(rij.restaurant_id)
            ]
        ){
            return false;
        }

        if(
            rij.bezoek_id &&
            verwijderdeBezoeken[String(rij.bezoek_id)]
        ){
            return false;
        }

        return moetDownloaden(
            rij,
            lokaleFotos[String(rij.id)]
        );

    });

    for(let i = 0; i < teDownloaden.length; i++){

        let rij = teDownloaden[i];

        voortgang(
            syncTekst("syncFotoDownload", {
                huidig: i + 1,
                totaal: teDownloaden.length
            })
        );

        try{

            let download = await syncClient.storage
                .from(SYNC_BUCKET)
                .download(rij.storage_pad);

            if(download.error){
                throw download.error;
            }

            let dataUrl =
                await syncBlobNaarDataUrl(download.data);

            let foto = {
                id: syncFotoIdUitCloud(rij.id).lokaalId,
                data: dataUrl,
                datum: rij.datum || "",
                bijgewerktOp: rij.bijgewerkt_op
            };

            if(rij.restaurant_id){

                foto.restaurantId =
                    syncIdNaarLokaal(rij.restaurant_id);

                await syncStoreZet(
                    "fotosRestaurant",
                    foto
                );

            }
            else{

                foto.bezoekId =
                    syncIdNaarLokaal(rij.bezoek_id);

                await syncStoreZet(
                    "fotosBezoek",
                    foto
                );

            }

            gedownload.fotos++;

        }
        catch(fout){

            console.error(
                "Foto downloaden mislukt:",
                rij.id,
                fout
            );

            fouten.push(
                syncTekst("syncFotoDownloadFout", {
                    id: rij.id,
                    melding:
                        fout.message || String(fout)
                })
            );

        }

    }

    /* Bijlagen downloaden die lokaal ontbreken,
       nieuwer zijn in de cloud, of lokaal alleen als
       metadata bestaan (backup-herstel: inhoud
       aanvullen). */

    if(!cloud.bijlagenOntbreekt){

        let teDownloadenBijlagen =
            (cloud.bijlagen || []).filter(function(rij){

                if(rij.verwijderd_op){
                    return false;
                }

                if(
                    verwijderdeRestaurants[
                        String(rij.restaurant_id)
                    ]
                ){
                    return false;
                }

                let lokaalRecord =
                    lokaleBijlagen[String(rij.id)];

                return moetDownloaden(rij, lokaalRecord) ||
                    !!(lokaalRecord && !lokaalRecord.data);

            });

        for(
            let i = 0;
            i < teDownloadenBijlagen.length;
            i++
        ){

            let rij = teDownloadenBijlagen[i];

            try{

                let download = await syncClient.storage
                    .from(SYNC_BUCKET)
                    .download(rij.storage_pad);

                if(download.error){
                    throw download.error;
                }

                let dataUrl =
                    await syncBlobNaarDataUrl(download.data);

                await syncStoreZet(
                    "bijlagen",
                    syncBijlageNaarLokaal(rij, dataUrl)
                );

                gedownload.bijlagen++;

            }
            catch(fout){

                console.error(
                    "Bijlage downloaden mislukt:",
                    rij.id,
                    fout
                );

                fouten.push(syncTekst(
                    "syncBijlageDownloadFout",
                    {
                        naam:
                            rij.bestandsnaam ||
                            String(rij.id),
                        melding:
                            fout.message || String(fout)
                    }
                ));

            }

        }

    }

    return {
        gedownload: gedownload,
        fouten: fouten
    };

}


/* =====================================================
   UI VERVERSEN NA SYNC
   ===================================================== */

function syncUiVerversen(){

    try{

        restaurantsOphalen(function(data){

            restaurants = data;

            if(typeof toonRestaurants === "function"){
                toonRestaurants();
            }

        });

        if(typeof toonIdeeen === "function"){
            toonIdeeen();
        }

        if(
            typeof huidigRestaurant !== "undefined" &&
            huidigRestaurant
        ){

            if(typeof toonBezoeken === "function"){
                toonBezoeken();
            }

            if(typeof toonRestaurantFotos === "function"){
                toonRestaurantFotos();
            }

            if(typeof toonBijlagen === "function"){
                toonBijlagen();
            }

        }

    }
    catch(fout){

        console.error("UI verversen mislukt:", fout);

    }

}


/* =====================================================
   AUTOMATISCHE SYNC
   ===================================================== */

function syncAutoMagNu(){

    return !!syncGebruiker &&
        (typeof navigator === "undefined" ||
            navigator.onLine !== false) &&
        !document.hidden;

}

/* Na een lokale wijziging: sync over enkele seconden.
   Elke nieuwe wijziging verschuift de timer, zodat
   een reeks wijzigingen één sync wordt. Offline of
   verborgen: onthouden en syncen zodra het weer kan
   (online-event / terugkeer naar de app). */
function syncAutomatischPlannen(){

    if(!syncGebruiker){
        return;
    }

    if(!syncAutoMagNu()){
        syncAutoInWachtrij = true;
        return;
    }

    if(syncAutoTimer){
        clearTimeout(syncAutoTimer);
    }

    syncAutoTimer = setTimeout(function(){

        syncAutoTimer = null;

        if(syncBezig){
            syncAutoInWachtrij = true;
            return;
        }

        if(syncAutoMagNu()){
            synchroniseerNu(true);
        }
        else{
            syncAutoInWachtrij = true;
        }

    }, SYNC_AUTO_DEBOUNCE_MS);

}

/* Terugkeer naar de app, online komen of periodiek:
   syncen, maar niet vaker dan het minimuminterval,
   tenzij er een wijziging in de wachtrij staat. */
function syncAutomatischBijTerugkeer(){

    if(!syncAutoMagNu()){
        return;
    }

    if(syncBezig){
        return;
    }

    if(
        !syncAutoInWachtrij &&
        Date.now() - syncLaatsteSyncEinde <
            SYNC_AUTO_MIN_INTERVAL_MS
    ){
        return;
    }

    syncAutoInWachtrij = false;
    synchroniseerNu(true);

}


/* =====================================================
   LEGE WEESBEZOEKEN OPRUIMEN
   Alleen lokale bezoeken die volledig leeg zijn:
   geen bestaande horecazaak, geen datum, geen score,
   geen opmerking. Bezoeken met enige inhoud blijven
   staan. Foto's die eraan hangen blijven lokaal
   bewaard. Er ontstaan geen verwijderwachtrij-items,
   dus de cloud wordt nooit geraakt.
   ===================================================== */

function syncLegeWeesbezoeken(lokaal){

    let restaurantIds = {};

    lokaal.restaurants.forEach(function(restaurant){
        restaurantIds[String(restaurant.id)] = true;
    });

    return lokaal.bezoeken.filter(function(bezoek){

        let geenZaak =
            bezoek.restaurantId === null ||
            bezoek.restaurantId === undefined ||
            bezoek.restaurantId === "" ||
            !restaurantIds[String(bezoek.restaurantId)];

        let geenDatum =
            !String(bezoek.datum || "").trim();

        let geenScore =
            bezoek.score === null ||
            bezoek.score === undefined ||
            bezoek.score === "" ||
            Number(bezoek.score) === 0;

        let geenOpmerking =
            !String(bezoek.opmerking || "").trim();

        return geenZaak && geenDatum &&
            geenScore && geenOpmerking;

    });

}

function syncFotosVanBezoeken(lokaal, bezoeken){

    let ids = {};

    bezoeken.forEach(function(bezoek){
        ids[String(bezoek.id)] = true;
    });

    return lokaal.fotosBezoek.filter(function(foto){
        return ids[String(foto.bezoekId)];
    });

}

/* =====================================================
   WEESFOTO'S OPRUIMEN
   Foto's waarvan de horecazaak (fotosRestaurant) of
   het bezoek (fotosBezoek) lokaal niet meer bestaat.
   Ze zijn nergens in de app zichtbaar en syncen niet
   mee. Verwijderen gebeurt alleen lokaal, zonder
   verwijderwachtrij-items, dus de cloud wordt nooit
   geraakt.
   ===================================================== */

function syncWeesfotos(lokaal){

    let restaurantIds = {};

    lokaal.restaurants.forEach(function(restaurant){
        restaurantIds[String(restaurant.id)] = true;
    });

    let bezoekIds = {};

    lokaal.bezoeken.forEach(function(bezoek){
        bezoekIds[String(bezoek.id)] = true;
    });

    let wees = [];

    lokaal.fotosRestaurant.forEach(function(foto){

        if(!restaurantIds[String(foto.restaurantId)]){

            wees.push({
                store: "fotosRestaurant",
                foto: foto,
                cloudId: syncFotoCloudId(true, foto.id)
            });

        }

    });

    lokaal.fotosBezoek.forEach(function(foto){

        if(!bezoekIds[String(foto.bezoekId)]){

            wees.push({
                store: "fotosBezoek",
                foto: foto,
                cloudId: syncFotoCloudId(false, foto.id)
            });

        }

    });

    return wees;

}

let syncOpruimTeller = 0;

function syncOpruimBlokBijwerken(
    blokId, uitlegId, knopId,
    uitlegKey, knopKey, aantal
){

    let blok = document.getElementById(blokId);

    if(blok){
        blok.classList.toggle("hidden", aantal === 0);
    }

    let uitleg = document.getElementById(uitlegId);

    if(uitleg){

        uitleg.textContent =
            syncTekst(uitlegKey, { aantal: aantal });

    }

    let knop = document.getElementById(knopId);

    if(knop){

        knop.textContent =
            syncTekst(knopKey, { aantal: aantal });

        knop.disabled = syncBezig;

    }

}

async function syncOpruimKnopBijwerken(){

    if(
        !document.getElementById("syncOpruimBlok") &&
        !document.getElementById("syncFotoOpruimBlok")
    ){
        return;
    }

    let teller = ++syncOpruimTeller;

    try{

        let lokaal = await syncLokaleData();

        if(teller !== syncOpruimTeller){
            return;
        }

        syncOpruimBlokBijwerken(
            "syncOpruimBlok",
            "syncOpruimUitleg",
            "syncOpruimKnop",
            "syncOpruimUitleg",
            "syncOpruimKnop",
            syncLegeWeesbezoeken(lokaal).length
        );

        syncOpruimBlokBijwerken(
            "syncFotoOpruimBlok",
            "syncFotoOpruimUitleg",
            "syncFotoOpruimKnop",
            "syncFotoOpruimUitleg",
            "syncFotoOpruimKnop",
            syncWeesfotos(lokaal).length
        );

    }
    catch(fout){

        console.error(
            "Opruimknop bijwerken mislukt:",
            fout
        );

    }

}

async function syncWeesfotosOpruimen(){

    if(syncBezig || !syncVerwijderenToegestaan()){
        return;
    }

    let lokaal = await syncLokaleData();
    let wees = syncWeesfotos(lokaal);

    if(wees.length === 0){
        syncOpruimKnopBijwerken();
        return;
    }

    if(!confirm(syncTekst(
        "syncFotoOpruimBevestiging",
        { aantal: wees.length }
    ))){
        return;
    }

    /* Alleen lokaal verwijderen, rechtstreeks uit de
       stores. Bewust GEEN syncVerwijderingGepland:
       deze foto's staan niet in de cloud en een
       wachtrij-item zou een cloud-foto met toevallig
       hetzelfde id soft-deleten. Eventuele oude
       wachtrij-items voor deze foto's halen we daarom
       ook weg. Een ongeprefixte legacy-wachtrij-item
       (alleen numeriek id) halen we alleen weg als er
       na het opruimen geen foto met dat id in de
       andere store overblijft, anders is niet zeker
       welke foto dat item bedoelde. */

    let cloudIds = {};
    let weesSleutels = {};

    wees.forEach(function(item){
        cloudIds[item.cloudId] = true;
        weesSleutels[item.store + ":" + String(item.foto.id)] = true;
    });

    let overblijvendeIds = {};

    lokaal.fotosRestaurant.forEach(function(foto){

        if(!weesSleutels["fotosRestaurant:" + String(foto.id)]){
            overblijvendeIds[String(foto.id)] = true;
        }

    });

    lokaal.fotosBezoek.forEach(function(foto){

        if(!weesSleutels["fotosBezoek:" + String(foto.id)]){
            overblijvendeIds[String(foto.id)] = true;
        }

    });

    syncWachtrijBewaren(
        syncWachtrij().filter(function(item){

            if(item.type !== "foto"){
                return true;
            }

            if(cloudIds[String(item.id)]){
                return false;
            }

            /* Legacy-item zonder prefix voor een
               opgeruimde foto, zonder overblijvende
               foto met hetzelfde numerieke id. */

            let isWeesId = wees.some(function(w){
                return String(w.foto.id) === String(item.id);
            });

            return !(isWeesId && !overblijvendeIds[String(item.id)]);

        })
    );

    for(let i = 0; i < wees.length; i++){

        await syncStoreVerwijder(
            wees[i].store,
            wees[i].foto.id
        );

    }

    let melding = syncTekst(
        "syncFotoOpruimKlaar",
        { aantal: wees.length }
    );

    syncStatus(melding, "ok");
    syncUiVerversen();
    syncOpruimKnopBijwerken();

    if(syncGebruiker && syncAutoMagNu()){

        /* Meteen syncen zodat de samenvatting daarna
           lokaal = cloud toont zonder weesnotitie; de
           opruimmelding blijft ervoor staan. */

        await synchroniseerNu(true);

        let statusEl =
            document.getElementById("syncStatus");

        if(statusEl && statusEl.textContent){

            syncStatus(
                melding + " " + statusEl.textContent,
                statusEl.className.indexOf(
                    "sync-status-fout"
                ) !== -1 ? "fout" : ""
            );

        }

    }

}

async function syncLegeWeesbezoekenOpruimen(){

    if(syncBezig || !syncVerwijderenToegestaan()){
        return;
    }

    let lokaal = await syncLokaleData();
    let leeg = syncLegeWeesbezoeken(lokaal);

    if(leeg.length === 0){
        syncOpruimKnopBijwerken();
        return;
    }

    let fotos = syncFotosVanBezoeken(lokaal, leeg);

    let bevestigingTekst =
        syncTekst("syncOpruimBevestiging", {
            aantal: leeg.length
        });

    if(fotos.length > 0){

        bevestigingTekst +=
            syncTekst("syncOpruimBevestigingFotos", {
                aantal: fotos.length
            });

    }

    if(!confirm(bevestigingTekst)){
        return;
    }

    /* Alleen lokaal verwijderen, rechtstreeks uit de
       store. Bewust GEEN syncVerwijderingGepland:
       deze bezoeken staan niet in de cloud en een
       wachtrij-item zou een cloud-bezoek met
       toevallig hetzelfde id soft-deleten. Eventuele
       oude wachtrij-items voor deze ids halen we
       daarom ook weg. Foto's blijven staan. */

    let leegIds = {};

    leeg.forEach(function(bezoek){
        leegIds[String(bezoek.id)] = true;
    });

    syncWachtrijBewaren(
        syncWachtrij().filter(function(item){

            return !(
                item.type === "bezoek" &&
                leegIds[String(item.id)]
            );

        })
    );

    for(let i = 0; i < leeg.length; i++){

        await syncStoreVerwijder(
            "bezoeken",
            leeg[i].id
        );

    }

    let melding =
        syncTekst("syncOpruimKlaar", {
            aantal: leeg.length
        });

    if(fotos.length > 0){

        melding +=
            syncTekst("syncOpruimKlaarFotos", {
                aantal: fotos.length
            });

    }

    syncStatus(melding, "ok");
    syncUiVerversen();
    syncOpruimKnopBijwerken();

    if(syncGebruiker && syncAutoMagNu()){

        /* Meteen syncen zodat de samenvatting daarna
           alleen nog de overblijvende weesfoto's
           meldt; de opruimmelding blijft ervoor staan. */

        await synchroniseerNu(true);

        let statusEl =
            document.getElementById("syncStatus");

        if(statusEl && statusEl.textContent){

            syncStatus(
                melding + " " + statusEl.textContent,
                statusEl.className.indexOf(
                    "sync-status-fout"
                ) !== -1 ? "fout" : ""
            );

        }

    }

}


/* =====================================================
   SYNCHRONISEREN
   ===================================================== */

async function synchroniseerNu(automatisch){

    if(syncBezig){

        if(automatisch){
            syncAutoInWachtrij = true;
        }

        return;
    }

    /* Automatisch alleen ingelogd, online en zichtbaar;
       stil overslaan (wijzigingen blijven in de
       wachtrij tot online/terugkeer). Handmatig mag
       altijd proberen, met duidelijke melding. */

    if(automatisch && !syncAutoMagNu()){

        if(syncGebruiker){
            syncAutoInWachtrij = true;
        }

        return;

    }

    let client = syncClientMaken();

    if(!client){

        syncStatus(t("syncNietBeschikbaar"), "fout");
        return;

    }

    if(!syncGebruiker){

        syncStatus(t("syncEerstInloggen"), "fout");
        return;

    }

    syncAutoInWachtrij = false;

    syncBezig = true;
    syncKnoppenBijwerken();
    syncStatus(t("syncBezig"), "");

    try{

        if(!syncHuishouden){
            await syncHuishoudenOphalen();
        }

        if(!syncHuishouden){

            syncStatus(t("syncGeenHuishouden"), "fout");
            return;

        }

        let nu = new Date().toISOString();

        let lokaalVoor = await syncLokaleData();
        let aantallenLokaalVoor =
            syncLokaleAantallen(lokaalVoor);

        let cloud = await syncCloudData();

        /* Prullenbak: items die langer dan 30 dagen
           soft-deleted zijn, definitief verwijderen
           (rijen + bestanden). Gebeurt bij elke sync,
           dus ook bij het openen van de app. Een fout
           hier blokkeert de sync zelf niet. */
        let purgeResultaat =
            await syncPrullenbakPurgeren(cloud);

        let aantallenCloudVoor =
            syncCloudAantallen(cloud);

        let eersteSync =
            aantallenCloudVoor.restaurants === 0 &&
            aantallenCloudVoor.bezoeken === 0 &&
            aantallenCloudVoor.ideeen === 0 &&
            aantallenCloudVoor.fotos === 0 &&
            aantallenCloudVoor.bijlagen === 0 &&
            (
                aantallenLokaalVoor.restaurants > 0 ||
                aantallenLokaalVoor.bezoeken > 0 ||
                aantallenLokaalVoor.ideeen > 0 ||
                aantallenLokaalVoor.fotos > 0 ||
                aantallenLokaalVoor.bijlagen > 0
            );

        syncStatus(
            (eersteSync
                ? t("syncEersteKeer") + " "
                : "") +
            syncTekst("syncVoor", {
                lokaal:
                    syncAantallenTekst(aantallenLokaalVoor),
                cloud:
                    syncAantallenTekst(aantallenCloudVoor)
            }),
            ""
        );

        await syncWachtrijVerwerken(cloud, nu, lokaalVoor);

        let uploadResultaat = await syncUploaden(
            lokaalVoor,
            cloud,
            nu,
            function(tekst){
                syncStatus(tekst, "");
            }
        );

        /* Cloud opnieuw ophalen zodat de pull de
           zopas geüploade records (met server-
           tijdstempels) ook ziet en lokaal stempelt. */

        cloud = await syncCloudData();

        let lokaalNaUpload = await syncLokaleData();

        let downloadResultaat = await syncDownloaden(
            lokaalNaUpload,
            cloud,
            function(tekst){
                syncStatus(tekst, "");
            }
        );

        let lokaalNa = await syncLokaleData();
        let aantallenLokaalNa =
            syncLokaleAantallen(lokaalNa);
        let aantallenCloudNa =
            syncCloudAantallen(cloud);

        let fouten =
            uploadResultaat.fouten.concat(
                downloadResultaat.fouten
            );

        if(purgeResultaat.fout){
            fouten.push(purgeResultaat.fout);
        }

        try{

            localStorage.setItem(
                SYNC_LAATSTE_KEY,
                new Date().toISOString()
            );

        }
        catch(e){}

        let samenvatting = syncTekst("syncKlaarSamenvatting", {
            geuploadRestaurants:
                uploadResultaat.geupload.restaurants,
            geuploadBezoeken:
                uploadResultaat.geupload.bezoeken,
            geuploadIdeeen:
                uploadResultaat.geupload.ideeen,
            geuploadFotos:
                uploadResultaat.geupload.fotos,
            geuploadBijlagen:
                uploadResultaat.geupload.bijlagen || 0,
            gedownloadRestaurants:
                downloadResultaat.gedownload.restaurants,
            gedownloadBezoeken:
                downloadResultaat.gedownload.bezoeken,
            gedownloadIdeeen:
                downloadResultaat.gedownload.ideeen,
            gedownloadFotos:
                downloadResultaat.gedownload.fotos,
            gedownloadBijlagen:
                downloadResultaat.gedownload.bijlagen || 0,
            lokaal:
                syncAantallenTekst(aantallenLokaalNa),
            cloud:
                syncAantallenTekst(aantallenCloudNa)
        });

        let weesTekst = syncWeesTekst(
            uploadResultaat.overgeslagen
        );

        if(weesTekst){
            samenvatting += " " + weesTekst;
        }

        if(uploadResultaat.wenslijstOntbreekt){

            samenvatting += " " +
                t("syncWenslijstKolomOntbreekt");

        }

        if(syncWachtrijGeweigerd > 0){

            samenvatting += " " + syncTekst(
                "syncVerwijderingGeweigerd",
                { aantal: syncWachtrijGeweigerd }
            );

        }

        if(fouten.length > 0){

            syncStatus(
                samenvatting +
                " " +
                syncTekst("syncMetFouten", {
                    aantal: fouten.length,
                    fouten: fouten.join(" · ")
                }),
                "fout"
            );

        }
        else if(weesTekst){

            /* Sync geslaagd: weesrecords zijn alleen
               een neutrale melding, nooit rood. Alleen
               echte fouten krijgen de foutkleur. */

            syncStatus(samenvatting, "");

        }
        else{

            syncStatus(samenvatting, "ok");

        }

        syncUiVerversen();

    }
    catch(fout){

        console.error("Synchroniseren mislukt:", fout);

        syncStatus(
            syncTekst("syncFout", {
                melding:
                    fout && fout.message
                        ? fout.message
                        : String(fout)
            }),
            "fout"
        );

    }
    finally{

        syncBezig = false;
        syncLaatsteSyncEinde = Date.now();
        syncKnoppenBijwerken();
        syncOpruimKnopBijwerken();
        prullenbakBijwerken(false);

        /* Wijziging tijdens deze sync: nog één
           automatische sync erachteraan. */

        if(syncAutoInWachtrij && syncAutoMagNu()){

            syncAutoInWachtrij = false;
            syncAutomatischPlannen();

        }

    }

}



/* =====================================================
   BIJLAGEN: UI OP DE DETAILPAGINA (v2.4/v2.5)
   ===================================================== */

function bijlageGrootteTekst(bytes){

    if(
        bytes === null ||
        bytes === undefined ||
        isNaN(Number(bytes))
    ){
        return "";
    }

    let getal = Number(bytes);

    if(getal < 1024){
        return getal + " B";
    }

    if(getal < 1024 * 1024){
        return Math.round(getal / 1024) + " KB";
    }

    return (getal / (1024 * 1024))
        .toFixed(1)
        .replace(".", ",") + " MB";

}


/* Controle vóór het inlezen: toegestane types
   (BIJLAGE_TYPES), max. 10 MB. Extensie is leidend
   (file.type is op iOS onbetrouwbaar/leeg); een
   aanwezige maar niet-toegestane extensie wordt
   altijd geweigerd. Zonder extensie mag het mime-
   type het bewijs leveren. Geeft een fouttekst
   terug of null als het mag. */
function bijlageBestandControleren(bestand){

    let ext = bijlageExtensie(
        bestand && bestand.name
    );

    let type = String(
        bestand && bestand.type || ""
    ).toLowerCase();

    let toegestaan = ext
        ? !!BIJLAGE_TYPES[ext]
        : !!bijlageExtensieVoorMime(type);

    if(!toegestaan){
        return t("bijlageTypeNietToegestaan");
    }

    if(
        bestand.size &&
        bestand.size > SYNC_BIJLAGE_MAX_BYTES
    ){

        return syncTekst("bijlageTeGroot", {
            grootte: (
                bestand.size / (1024 * 1024)
            ).toFixed(1).replace(".", ",")
        });

    }

    return null;

}


function bijlagenStatusBijwerken(){

    let el = document.getElementById("bijlagenStatus");

    if(!el){
        return;
    }

    if(syncBijlagenTabelOntbreekt){

        el.textContent = t("bijlagenTabelOntbreekt");
        el.className = "bijlagen-status fout";

    }
    else if(!syncGebruiker){

        el.textContent = t("bijlagenAlleenLokaal");
        el.className = "bijlagen-status";

    }
    else{

        el.textContent = "";
        el.className = "bijlagen-status hidden";

    }

}


function toonBijlagen(){

    bijlagenStatusBijwerken();

    let container =
        document.getElementById("bijlagenLijst");

    if(!container){
        return;
    }

    /* v2.18: geen bijlagen = geen sectie (geen titel,
       geen lege ruimte/status). Sectie verschijnt pas
       zodra er minstens één bijlage is. */
    let sectie =
        document.getElementById("bijlagenSectie");

    if(
        typeof huidigRestaurant === "undefined" ||
        !huidigRestaurant
    ){
        container.innerHTML = "";
        if(sectie){
            sectie.classList.add("hidden");
        }
        return;
    }

    let restaurantId = huidigRestaurant.id;

    bijlagenOphalen(restaurantId, function(bijlagen){

        /* Alleen renderen als we nog op dezelfde
           detailpagina zitten. */
        if(
            !huidigRestaurant ||
            huidigRestaurant.id !== restaurantId
        ){
            return;
        }

        container.innerHTML = "";

        if(sectie){
            sectie.classList.toggle(
                "hidden",
                !bijlagen || bijlagen.length === 0
            );
        }

        if(!bijlagen || bijlagen.length === 0){
            return;
        }

        bijlagen
            .slice()
            .sort(function(a, b){
                return String(a.bestandsnaam || "")
                    .localeCompare(
                        String(b.bestandsnaam || "")
                    );
            })
            .forEach(function(bijlage){

                let item = document.createElement("div");
                item.className = "bijlage-item";

                let info = document.createElement("div");
                info.className = "bijlage-info";

                let naam = document.createElement("span");
                naam.className = "bijlage-naam";
                naam.textContent =
                    bijlageIcoon(bijlage.bestandsnaam) +
                    " " +
                    (bijlage.bestandsnaam || "bijlage");

                let grootte =
                    document.createElement("span");
                grootte.className = "bijlage-grootte";
                grootte.textContent =
                    bijlageGrootteTekst(bijlage.grootte);

                info.appendChild(naam);
                info.appendChild(grootte);

                let knoppen =
                    document.createElement("div");
                knoppen.className = "bijlage-knoppen";

                let openKnop =
                    document.createElement("button");
                openKnop.type = "button";
                openKnop.textContent = t("bijlageOpenen");
                openKnop.onclick = function(){
                    bijlageOpenen(bijlage.id, false);
                };

                let downloadKnop =
                    document.createElement("button");
                downloadKnop.type = "button";
                downloadKnop.textContent =
                    t("bijlageDownloaden");
                downloadKnop.onclick = function(){
                    bijlageOpenen(bijlage.id, true);
                };

                let verwijderKnop =
                    document.createElement("button");
                verwijderKnop.type = "button";
                verwijderKnop.className =
                    "bijlage-verwijder";
                verwijderKnop.textContent = "🗑";
                verwijderKnop.setAttribute(
                    "aria-label",
                    t("verwijderen")
                );
                verwijderKnop.onclick = function(){
                    bijlageVerwijderenKlik(bijlage.id);
                };

                knoppen.appendChild(openKnop);
                knoppen.appendChild(downloadKnop);
                knoppen.appendChild(verwijderKnop);

                item.appendChild(info);
                item.appendChild(knoppen);
                container.appendChild(item);

            });

    });

}


function bijlageToevoegen(event){

    if(
        typeof huidigRestaurant === "undefined" ||
        !huidigRestaurant
    ){
        return;
    }

    let restaurantId = huidigRestaurant.id;
    let bestanden = Array.from(event.target.files || []);

    bestanden.forEach(function(bestand){

        let fout = bijlageBestandControleren(bestand);

        if(fout){
            alert(fout);
            return;
        }

        let reader = new FileReader();

        reader.onload = function(e){

            let bijlage = {
                restaurantId: restaurantId,
                bestandsnaam: bestand.name,
                grootte: bestand.size,
                mimeType: bestand.type || "",
                data: e.target.result
            };

            bijlageOpslaan(bijlage, function(){
                toonBijlagen();
            });

        };

        reader.onerror = function(){
            alert(t("bijlageLezenFout"));
        };

        reader.readAsDataURL(bestand);

    });

    event.target.value = "";

}


async function bijlageRecordOphalen(id){

    let alle = await syncStoreAlles("bijlagen");

    return alle.find(function(bijlage){
        return String(bijlage.id) === String(id);
    }) || null;

}


/* Openen/downloaden: ingelogd en al geüpload -> via
   signed URL uit de private bucket. Anders (offline,
   nog niet gesynct, tabel ontbreekt) de lokale kopie.
   Zonder lokale inhoud en zonder login: melding. */
async function bijlageOpenen(id, downloaden){

    let bijlage = await bijlageRecordOphalen(id);

    if(!bijlage){
        return;
    }

    /* Venster meteen openen (popup-blockers op iOS),
       daarna pas navigeren. */
    let venster = downloaden
        ? null
        : window.open("", "_blank");

    let url = null;
    let lokaleUrl = null;

    if(
        syncGebruiker &&
        syncHuishouden &&
        bijlage.storagePad &&
        syncClientMaken()
    ){

        try{

            let resultaat = await syncClient.storage
                .from(SYNC_BUCKET)
                .createSignedUrl(
                    bijlage.storagePad,
                    3600,
                    downloaden
                        ? {
                            download:
                                bijlage.bestandsnaam ||
                                "bijlage"
                        }
                        : undefined
                );

            if(
                !resultaat.error &&
                resultaat.data &&
                resultaat.data.signedUrl
            ){
                url = resultaat.data.signedUrl;
            }

        }
        catch(fout){

            console.error(
                "Signed URL maken mislukt:",
                fout
            );

        }

    }

    if(!url && bijlage.data){

        try{

            let omgezet =
                syncDataUrlNaarBlob(bijlage.data);

            /* Mime uit extensie, zodat afbeeldingen/
               pdf inline openen en Office-documenten
               met het juiste type downloaden. */
            lokaleUrl = URL.createObjectURL(
                new Blob([omgezet.blob], {
                    type: bijlageMime(bijlage)
                })
            );

            url = lokaleUrl;

        }
        catch(fout){

            console.error(
                "Lokale bijlage openen mislukt:",
                fout
            );

        }

    }

    if(!url){

        if(venster){
            venster.close();
        }

        alert(t("bijlageNietLokaal"));
        return;

    }

    if(downloaden){

        let link = document.createElement("a");
        link.href = url;
        link.download =
            bijlage.bestandsnaam || "bijlage";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

    }
    else if(venster){

        venster.location.href = url;

    }
    else{

        window.open(url, "_blank");

    }

    if(lokaleUrl){

        setTimeout(function(){
            URL.revokeObjectURL(lokaleUrl);
        }, 60000);

    }

}


function bijlageVerwijderenKlik(id){

    if(!syncVerwijderenToegestaan()){
        return;
    }

    if(!confirm(t("bijlageVerwijderenBevestiging"))){
        return;
    }

    bijlageVerwijderen(id);

    setTimeout(toonBijlagen, 150);

}


/* =====================================================
   PRULLENBAK (v2.4, idee 3)
   Soft-deleted cloudrecords blijven 30 dagen
   herstelbaar; daarna definitief verwijderen
   (rij + bestand). Werkt via de cloud, dus alleen
   ingelogd. Ongeprefixte legacy-foto-rijen (van
   vóór de r-/b-prefix) staan bewust NIET in de
   lijst: door de oude id-botsing is hun ouder
   onzeker. Ze worden na 30 dagen wel mee
   gepurged als opruiming.
   ===================================================== */

function prullenbakDagenResterend(verwijderdOp, nuMs){

    let verstreken = Math.floor(
        (nuMs - syncTijd(verwijderdOp)) /
        (24 * 60 * 60 * 1000)
    );

    let resterend =
        SYNC_PRULLENBAK_DAGEN - verstreken;

    return Math.max(0, Math.min(
        SYNC_PRULLENBAK_DAGEN,
        resterend
    ));

}


function prullenbakItems(cloud, nuMs){

    nuMs = nuMs || Date.now();

    let restaurants = syncNaarMap(cloud.restaurants);
    let bezoeken = syncNaarMap(cloud.bezoeken);
    let items = [];

    function restaurantNaam(id){

        let rij = restaurants[String(id)];

        return rij && rij.naam ? rij.naam : "";

    }

    function voegToe(type, rij, naam, detail){

        items.push({
            type: type,
            id: String(rij.id),
            naam: naam,
            detail: detail || "",
            verwijderdOp: rij.verwijderd_op,
            dagenResterend: prullenbakDagenResterend(
                rij.verwijderd_op,
                nuMs
            )
        });

    }

    cloud.restaurants.forEach(function(rij){

        if(rij.verwijderd_op){

            voegToe(
                "restaurant",
                rij,
                rij.naam || String(rij.id),
                rij.gemeente || ""
            );

        }

    });

    cloud.bezoeken.forEach(function(rij){

        if(rij.verwijderd_op){

            let naam = rij.datum
                ? syncTekst("prullenbakBezoekNaam", {
                    datum: String(rij.datum).slice(0, 10)
                })
                : t("prullenbakBezoekZonderDatum");

            let ouder = restaurantNaam(rij.restaurant_id);

            voegToe(
                "bezoek",
                rij,
                naam,
                ouder
                    ? syncTekst("prullenbakBij", {
                        naam: ouder
                    })
                    : ""
            );

        }

    });

    cloud.ideeen.forEach(function(rij){

        if(rij.verwijderd_op){

            let tekst = String(rij.tekst || "").trim();

            if(tekst.length > 80){
                tekst = tekst.slice(0, 80) + "…";
            }

            voegToe(
                "idee",
                rij,
                tekst || String(rij.id),
                ""
            );

        }

    });

    cloud.fotos.forEach(function(rij){

        /* Legacy-rijen zonder prefix: niet tonen. */
        if(
            !rij.verwijderd_op ||
            !syncFotoIdUitCloud(rij.id)
        ){
            return;
        }

        let naam = rij.datum
            ? syncTekst("prullenbakFotoNaam", {
                datum: String(rij.datum).slice(0, 10)
            })
            : t("prullenbakFotoZonderDatum");

        let ouder = "";

        if(rij.restaurant_id){
            ouder = restaurantNaam(rij.restaurant_id);
        }
        else if(rij.bezoek_id){

            let bezoek = bezoeken[String(rij.bezoek_id)];

            if(bezoek){
                ouder =
                    restaurantNaam(bezoek.restaurant_id);
            }

        }

        voegToe(
            "foto",
            rij,
            naam,
            ouder
                ? syncTekst("prullenbakBij", {
                    naam: ouder
                })
                : ""
        );

    });

    (cloud.bijlagen || []).forEach(function(rij){

        if(rij.verwijderd_op){

            let ouder = restaurantNaam(rij.restaurant_id);

            voegToe(
                "bijlage",
                rij,
                rij.bestandsnaam || String(rij.id),
                ouder
                    ? syncTekst("prullenbakBij", {
                        naam: ouder
                    })
                    : ""
            );

        }

    });

    items.sort(function(a, b){
        return syncTijd(b.verwijderdOp) -
            syncTijd(a.verwijderdOp);
    });

    return items;

}


/* Welke rijen herstellen mee?
   - Horecazaak: ook bezoeken/foto's/bijlagen die
     tegelijk met de zaak verwijderd zijn (zelfde
     verwijderd_op: de verwijderwachtrij zet één
     tijdstempel voor zaak + kinderen). Eerder apart
     verwijderde kinderen blijven in de prullenbak.
   - Bezoek: ook de zaak als die verwijderd is
     (alleen de zaak, geen andere bezoeken), plus
     foto's die tegelijk met het bezoek weggingen.
   - Foto/bijlage: ook de ouder(s) als die
     verwijderd zijn, anders blijft het herstelde
     item onzichtbaar.
   - Idee: alleen zichzelf. */
function prullenbakHerstelSet(cloud, type, id){

    let set = {
        restaurants: [],
        bezoeken: [],
        ideeen: [],
        fotos: [],
        bijlagen: []
    };

    function voegToe(lijst, rijId){

        if(lijst.indexOf(String(rijId)) === -1){
            lijst.push(String(rijId));
        }

    }

    let restaurants = syncNaarMap(cloud.restaurants);
    let bezoeken = syncNaarMap(cloud.bezoeken);
    let ideeen = syncNaarMap(cloud.ideeen);
    let fotos = syncNaarMap(cloud.fotos);
    let bijlagen = syncNaarMap(cloud.bijlagen || []);

    function zelfdeTijd(rij, tijd){

        return rij.verwijderd_op &&
            syncTijd(rij.verwijderd_op) ===
            syncTijd(tijd);

    }

    function restaurantHerstellen(rij, metKinderen){

        voegToe(set.restaurants, rij.id);

        if(!metKinderen){
            return;
        }

        let bezoekIds = [];

        cloud.bezoeken.forEach(function(bezoek){

            if(
                String(bezoek.restaurant_id) ===
                    String(rij.id) &&
                zelfdeTijd(bezoek, rij.verwijderd_op)
            ){

                voegToe(set.bezoeken, bezoek.id);
                bezoekIds.push(String(bezoek.id));

            }

        });

        cloud.fotos.forEach(function(foto){

            let kind =
                String(foto.restaurant_id) ===
                    String(rij.id) ||
                bezoekIds.indexOf(
                    String(foto.bezoek_id)
                ) !== -1;

            if(
                kind &&
                zelfdeTijd(foto, rij.verwijderd_op)
            ){
                voegToe(set.fotos, foto.id);
            }

        });

        (cloud.bijlagen || []).forEach(function(bijlage){

            if(
                String(bijlage.restaurant_id) ===
                    String(rij.id) &&
                zelfdeTijd(bijlage, rij.verwijderd_op)
            ){
                voegToe(set.bijlagen, bijlage.id);
            }

        });

    }

    function bezoekHerstellen(rij, metFotos){

        voegToe(set.bezoeken, rij.id);

        let ouder = restaurants[String(rij.restaurant_id)];

        if(ouder && ouder.verwijderd_op){
            voegToe(set.restaurants, ouder.id);
        }

        if(metFotos){

            cloud.fotos.forEach(function(foto){

                if(
                    String(foto.bezoek_id) ===
                        String(rij.id) &&
                    zelfdeTijd(foto, rij.verwijderd_op)
                ){
                    voegToe(set.fotos, foto.id);
                }

            });

        }

    }

    if(type === "restaurant"){

        let rij = restaurants[String(id)];

        if(rij){
            restaurantHerstellen(rij, true);
        }

    }
    else if(type === "bezoek"){

        let rij = bezoeken[String(id)];

        if(rij){
            bezoekHerstellen(rij, true);
        }

    }
    else if(type === "idee"){

        if(ideeen[String(id)]){
            voegToe(set.ideeen, id);
        }

    }
    else if(type === "foto"){

        let rij = fotos[String(id)];

        if(rij){

            voegToe(set.fotos, rij.id);

            if(rij.bezoek_id){

                let bezoek =
                    bezoeken[String(rij.bezoek_id)];

                if(bezoek && bezoek.verwijderd_op){
                    bezoekHerstellen(bezoek, false);
                }
                else if(bezoek){

                    let ouder = restaurants[
                        String(bezoek.restaurant_id)
                    ];

                    if(ouder && ouder.verwijderd_op){
                        voegToe(set.restaurants, ouder.id);
                    }

                }

            }

            if(rij.restaurant_id){

                let ouder =
                    restaurants[String(rij.restaurant_id)];

                if(ouder && ouder.verwijderd_op){
                    voegToe(set.restaurants, ouder.id);
                }

            }

        }

    }
    else if(type === "bijlage"){

        let rij = bijlagen[String(id)];

        if(rij){

            voegToe(set.bijlagen, rij.id);

            let ouder =
                restaurants[String(rij.restaurant_id)];

            if(ouder && ouder.verwijderd_op){
                voegToe(set.restaurants, ouder.id);
            }

        }

    }

    return set;

}


/* Wachtrij-items voor herstelde/definitief
   verwijderde ids weghalen, zodat een nog niet
   gesyncte verwijdering op dit toestel het item
   niet meteen opnieuw soft-delete. */
function prullenbakWachtrijOpschonen(set){

    let perType = {
        restaurant: set.restaurants,
        bezoek: set.bezoeken,
        idee: set.ideeen,
        foto: set.fotos,
        bijlage: set.bijlagen
    };

    syncWachtrijBewaren(
        syncWachtrij().filter(function(item){

            let ids = perType[item.type];

            return !ids ||
                ids.indexOf(String(item.id)) === -1;

        })
    );

}


function prullenbakStatus(tekst, soort){

    let el =
        document.getElementById("prullenbakStatus");

    if(!el){
        return;
    }

    el.textContent = tekst || "";
    el.className =
        "sync-status" +
        (soort ? " sync-status-" + soort : "");

}


/* Definitief verwijderen van een set rijen:
   eerst bestanden uit de bucket, dan rijen in
   FK-volgorde (kinderen eerst). Lokale kopieën en
   wachtrij-items gaan mee weg; de meegegeven
   cloud-snapshot wordt bijgewerkt. */
async function syncHardVerwijderen(cloud, set){

    let fotoRijen = cloud.fotos.filter(function(rij){
        return set.fotos.indexOf(String(rij.id)) !== -1;
    });

    let bijlageRijen = (cloud.bijlagen || []).filter(
        function(rij){
            return set.bijlagen.indexOf(
                String(rij.id)
            ) !== -1;
        }
    );

    let paden = fotoRijen
        .concat(bijlageRijen)
        .map(function(rij){
            return rij.storage_pad;
        })
        .filter(function(pad){
            return !!pad;
        });

    for(let i = 0; i < paden.length; i += 100){

        let resultaat = await syncClient.storage
            .from(SYNC_BUCKET)
            .remove(paden.slice(i, i + 100));

        if(resultaat.error){
            throw resultaat.error;
        }

    }

    async function verwijderRijen(tabel, ids){

        if(ids.length === 0){
            return;
        }

        let resultaat = await syncClient
            .from(tabel)
            .delete()
            .eq("huishouden_id", syncHuishouden.id)
            .in("id", ids);

        if(resultaat.error){
            throw resultaat.error;
        }

    }

    await verwijderRijen("horeca_fotos", set.fotos);

    if(!cloud.bijlagenOntbreekt){
        await verwijderRijen(
            "horeca_bijlagen",
            set.bijlagen
        );
    }

    await verwijderRijen("horeca_bezoeken", set.bezoeken);
    await verwijderRijen("horeca_ideeen", set.ideeen);
    await verwijderRijen(
        "horeca_restaurants",
        set.restaurants
    );

    prullenbakWachtrijOpschonen(set);

    /* Lokale kopieën weg (zouden er al niet meer
       mogen zijn na de pull, maar zeker is zeker). */

    for(let i = 0; i < set.fotos.length; i++){

        let ontleed = syncFotoIdUitCloud(set.fotos[i]);

        if(ontleed){

            await syncStoreVerwijder(
                ontleed.isRestaurantFoto
                    ? "fotosRestaurant"
                    : "fotosBezoek",
                ontleed.lokaalId
            );

        }

    }

    let lokaleStores = [
        ["bijlagen", set.bijlagen],
        ["bezoeken", set.bezoeken],
        ["ideeen", set.ideeen],
        ["restaurants", set.restaurants]
    ];

    for(let i = 0; i < lokaleStores.length; i++){

        let store = lokaleStores[i][0];
        let ids = lokaleStores[i][1];

        for(let j = 0; j < ids.length; j++){

            await syncStoreVerwijder(
                store,
                syncIdNaarLokaal(ids[j])
            );

        }

    }

    function filterWeg(rijen, ids){

        return rijen.filter(function(rij){
            return ids.indexOf(String(rij.id)) === -1;
        });

    }

    cloud.restaurants =
        filterWeg(cloud.restaurants, set.restaurants);
    cloud.bezoeken =
        filterWeg(cloud.bezoeken, set.bezoeken);
    cloud.ideeen =
        filterWeg(cloud.ideeen, set.ideeen);
    cloud.fotos =
        filterWeg(cloud.fotos, set.fotos);
    cloud.bijlagen =
        filterWeg(cloud.bijlagen || [], set.bijlagen);

    return set.restaurants.length +
        set.bezoeken.length +
        set.ideeen.length +
        set.fotos.length +
        set.bijlagen.length;

}


/* Set voor handmatig definitief verwijderen:
   een zaak/bezoek neemt álle kinderen mee (ook
   actieve of recenter verwijderde), anders zou de
   FK-cascade dat alsnog doen zonder de bestanden
   op te ruimen. De bevestigingstekst zegt dat. */
function prullenbakHardSet(cloud, type, id){

    let set = {
        restaurants: [],
        bezoeken: [],
        ideeen: [],
        fotos: [],
        bijlagen: []
    };

    function voegToe(lijst, rijId){

        if(lijst.indexOf(String(rijId)) === -1){
            lijst.push(String(rijId));
        }

    }

    if(type === "restaurant"){

        voegToe(set.restaurants, id);

        cloud.bezoeken.forEach(function(bezoek){

            if(
                String(bezoek.restaurant_id) ===
                String(id)
            ){
                voegToe(set.bezoeken, bezoek.id);
            }

        });

        cloud.fotos.forEach(function(foto){

            if(
                String(foto.restaurant_id) ===
                    String(id) ||
                set.bezoeken.indexOf(
                    String(foto.bezoek_id)
                ) !== -1
            ){
                voegToe(set.fotos, foto.id);
            }

        });

        (cloud.bijlagen || []).forEach(function(bijlage){

            if(
                String(bijlage.restaurant_id) ===
                String(id)
            ){
                voegToe(set.bijlagen, bijlage.id);
            }

        });

    }
    else if(type === "bezoek"){

        voegToe(set.bezoeken, id);

        cloud.fotos.forEach(function(foto){

            if(String(foto.bezoek_id) === String(id)){
                voegToe(set.fotos, foto.id);
            }

        });

    }
    else if(type === "idee"){
        voegToe(set.ideeen, id);
    }
    else if(type === "foto"){
        voegToe(set.fotos, id);
    }
    else if(type === "bijlage"){
        voegToe(set.bijlagen, id);
    }

    return set;

}


/* Automatische purge: soft-deleted langer dan
   30 dagen definitief verwijderen. Een zaak/bezoek
   wacht als er nog een kind is dat niet zelf
   verlopen is (recenter verwijderd of nog actief),
   zodat dat kind zijn volle 30 dagen houdt en de
   FK-cascade niets vroegtijdig meeneemt. Legacy-
   foto-rijen purgen mee als opruiming. */
async function syncPrullenbakPurgeren(cloud, nuMs){

    /* Definitief verwijderen kan alleen de eigenaar;
       bij een lid blijft alles in de prullenbak staan
       tot de eigenaar weer synct. */
    if(!syncMagVerwijderen()){
        return { aantal: 0, fout: null };
    }

    nuMs = nuMs || Date.now();

    let grens = nuMs -
        SYNC_PRULLENBAK_DAGEN * 24 * 60 * 60 * 1000;

    function verlopen(rij){

        return !!rij.verwijderd_op &&
            syncTijd(rij.verwijderd_op) < grens;

    }

    let set = {
        restaurants: cloud.restaurants
            .filter(verlopen)
            .map(function(rij){ return String(rij.id); }),
        bezoeken: cloud.bezoeken
            .filter(verlopen)
            .map(function(rij){ return String(rij.id); }),
        ideeen: cloud.ideeen
            .filter(verlopen)
            .map(function(rij){ return String(rij.id); }),
        fotos: cloud.fotos
            .filter(verlopen)
            .map(function(rij){ return String(rij.id); }),
        bijlagen: (cloud.bijlagen || [])
            .filter(verlopen)
            .map(function(rij){ return String(rij.id); })
    };

    function inSet(lijst, id){
        return lijst.indexOf(String(id)) !== -1;
    }

    let veranderd = true;

    while(veranderd){

        veranderd = false;

        /* Bezoek wacht op niet-verlopen foto's. */
        set.bezoeken = set.bezoeken.filter(
            function(bezoekId){

                let blokkeert = cloud.fotos.some(
                    function(foto){

                        return String(foto.bezoek_id) ===
                                bezoekId &&
                            !inSet(set.fotos, foto.id);

                    }
                );

                if(blokkeert){
                    veranderd = true;
                }

                return !blokkeert;

            }
        );

        /* Zaak wacht op niet-verlopen kinderen. */
        set.restaurants = set.restaurants.filter(
            function(restaurantId){

                let bezoekIds = cloud.bezoeken
                    .filter(function(bezoek){
                        return String(
                            bezoek.restaurant_id
                        ) === restaurantId;
                    })
                    .map(function(bezoek){
                        return String(bezoek.id);
                    });

                let blokkeert =
                    bezoekIds.some(function(bezoekId){
                        return !inSet(
                            set.bezoeken,
                            bezoekId
                        );
                    }) ||
                    cloud.fotos.some(function(foto){

                        let kind =
                            String(foto.restaurant_id) ===
                                restaurantId ||
                            bezoekIds.indexOf(
                                String(foto.bezoek_id)
                            ) !== -1;

                        return kind &&
                            !inSet(set.fotos, foto.id);

                    }) ||
                    (cloud.bijlagen || []).some(
                        function(bijlage){

                            return String(
                                    bijlage.restaurant_id
                                ) === restaurantId &&
                                !inSet(
                                    set.bijlagen,
                                    bijlage.id
                                );

                        }
                    );

                if(blokkeert){
                    veranderd = true;
                }

                return !blokkeert;

            }
        );

    }

    let totaal = set.restaurants.length +
        set.bezoeken.length +
        set.ideeen.length +
        set.fotos.length +
        set.bijlagen.length;

    if(totaal === 0){
        return { aantal: 0, fout: null };
    }

    try{

        let aantal =
            await syncHardVerwijderen(cloud, set);

        console.log(
            "Prullenbak-purge: " + aantal +
            " record(s) definitief verwijderd."
        );

        return { aantal: aantal, fout: null };

    }
    catch(fout){

        console.error(
            "Prullenbak-purge mislukt:",
            fout
        );

        return {
            aantal: 0,
            fout: syncTekst("prullenbakFout", {
                melding:
                    fout.message || String(fout)
            })
        };

    }

}


async function prullenbakHerstellen(type, id, naam){

    if(
        syncPrullenbakBezig ||
        !syncGebruiker ||
        !syncVerwijderenToegestaan()
    ){
        return;
    }

    syncPrullenbakBezig = true;
    prullenbakStatus(t("prullenbakLaden"), "");

    try{

        let cloud = await syncCloudData();
        let set = prullenbakHerstelSet(cloud, type, id);

        /* Ouders eerst herstellen. De update-trigger
           zet bijgewerkt_op op nu, zodat het andere
           toestel het herstelde record bij de pull
           opnieuw downloadt. */
        async function herstelRijen(tabel, ids){

            if(ids.length === 0){
                return;
            }

            let resultaat = await syncClient
                .from(tabel)
                .update({ verwijderd_op: null })
                .eq("huishouden_id", syncHuishouden.id)
                .in("id", ids);

            if(resultaat.error){
                throw resultaat.error;
            }

        }

        await herstelRijen(
            "horeca_restaurants",
            set.restaurants
        );
        await herstelRijen(
            "horeca_bezoeken",
            set.bezoeken
        );
        await herstelRijen("horeca_ideeen", set.ideeen);
        await herstelRijen("horeca_fotos", set.fotos);

        if(!cloud.bijlagenOntbreekt){
            await herstelRijen(
                "horeca_bijlagen",
                set.bijlagen
            );
        }

        prullenbakWachtrijOpschonen(set);

        syncPrullenbakBezig = false;

        /* Meteen syncen: haalt het herstelde lokaal
           terug en zet het klaar voor het andere
           toestel. */
        await synchroniseerNu(false);

        /* Liep er al een sync, dan deed de oproep
           hierboven niets: plan er één achteraan
           zodat het herstelde ook lokaal terugkomt. */
        if(syncBezig){
            syncAutomatischPlannen();
        }

        prullenbakStatus(
            syncTekst("prullenbakHersteld", {
                naam: naam
            }),
            "ok"
        );

        await prullenbakBijwerken(true);

    }
    catch(fout){

        console.error("Herstellen mislukt:", fout);

        prullenbakStatus(
            syncTekst("prullenbakFout", {
                melding:
                    fout.message || String(fout)
            }),
            "fout"
        );

    }
    finally{

        syncPrullenbakBezig = false;

    }

}


async function prullenbakDefinitiefVerwijderen(
    type, id, naam
){

    if(
        syncPrullenbakBezig ||
        !syncGebruiker ||
        !syncVerwijderenToegestaan()
    ){
        return;
    }

    let sleutel = type === "restaurant"
        ? "prullenbakDefinitiefRestaurantBevestiging"
        : type === "bezoek"
            ? "prullenbakDefinitiefBezoekBevestiging"
            : "prullenbakDefinitiefBevestiging";

    if(!confirm(syncTekst(sleutel, { naam: naam }))){
        return;
    }

    syncPrullenbakBezig = true;
    prullenbakStatus(t("prullenbakLaden"), "");

    try{

        let cloud = await syncCloudData();
        let set = prullenbakHardSet(cloud, type, id);

        await syncHardVerwijderen(cloud, set);

        syncPrullenbakBezig = false;

        prullenbakStatus(
            syncTekst("prullenbakDefinitiefVerwijderd", {
                naam: naam
            }),
            "ok"
        );

        syncUiVerversen();
        await prullenbakBijwerken(true);

    }
    catch(fout){

        console.error(
            "Definitief verwijderen mislukt:",
            fout
        );

        prullenbakStatus(
            syncTekst("prullenbakFout", {
                melding:
                    fout.message || String(fout)
            }),
            "fout"
        );

    }
    finally{

        syncPrullenbakBezig = false;

    }

}


let prullenbakTeller = 0;

/* Lijst (opnieuw) laden. Zonder forceer alleen als
   de instellingenpagina zichtbaar is, zodat een
   sync op de achtergrond geen extra cloud-oproep
   doet. Bij het openen van Instellingen en na
   herstel/purge wordt geforceerd geladen; dat is
   ook een purge-moment. */
async function prullenbakBijwerken(forceer){

    let container =
        document.getElementById("prullenbakLijst");

    if(!container){
        return;
    }

    let pagina =
        document.getElementById("instellingenPage");

    if(
        !forceer &&
        pagina &&
        pagina.classList.contains("hidden")
    ){
        return;
    }

    if(!syncGebruiker || !syncHuishouden){

        container.innerHTML = "";

        let uitleg = document.createElement("p");
        uitleg.className = "sync-uitleg";
        uitleg.textContent =
            t("prullenbakNietIngelogd");
        container.appendChild(uitleg);
        return;

    }

    let teller = ++prullenbakTeller;

    container.innerHTML = "";

    let laden = document.createElement("p");
    laden.className = "sync-uitleg";
    laden.textContent = t("prullenbakLaden");
    container.appendChild(laden);

    try{

        let cloud = await syncCloudData();

        await syncPrullenbakPurgeren(cloud);

        if(teller !== prullenbakTeller){
            return;
        }

        let items = prullenbakItems(cloud);

        container.innerHTML = "";

        if(cloud.bijlagenOntbreekt){

            let nota = document.createElement("p");
            nota.className = "bijlagen-status fout";
            nota.textContent =
                t("bijlagenTabelOntbreekt");
            container.appendChild(nota);

        }

        if(!syncMagVerwijderen()){

            let nota = document.createElement("p");
            nota.className = "sync-uitleg";
            nota.textContent =
                t("prullenbakAlleenEigenaar");
            container.appendChild(nota);

        }

        if(items.length === 0){

            let leeg = document.createElement("p");
            leeg.className = "sync-uitleg";
            leeg.textContent = t("prullenbakLeeg");
            container.appendChild(leeg);
            return;

        }

        let typeSleutels = {
            restaurant: "prullenbakTypeRestaurant",
            bezoek: "prullenbakTypeBezoek",
            idee: "prullenbakTypeIdee",
            foto: "prullenbakTypeFoto",
            bijlage: "prullenbakTypeBijlage"
        };

        items.forEach(function(item){

            let blok = document.createElement("div");
            blok.className = "prullenbak-item";

            let info = document.createElement("div");
            info.className = "prullenbak-info";

            let naam = document.createElement("span");
            naam.className = "prullenbak-naam";
            naam.textContent =
                t(typeSleutels[item.type]) +
                ": " + item.naam;

            let detail = document.createElement("span");
            detail.className = "prullenbak-detail";

            let datumTekst = syncTekst(
                "prullenbakVerwijderdOp",
                {
                    datum: String(item.verwijderdOp)
                        .slice(0, 10),
                    dagen: item.dagenResterend
                }
            );

            detail.textContent = item.detail
                ? item.detail + " · " + datumTekst
                : datumTekst;

            info.appendChild(naam);
            info.appendChild(detail);

            let knoppen = document.createElement("div");
            knoppen.className = "prullenbak-knoppen";

            let herstelKnop =
                document.createElement("button");
            herstelKnop.type = "button";
            herstelKnop.textContent =
                t("prullenbakHerstellen");
            herstelKnop.onclick = function(){
                prullenbakHerstellen(
                    item.type,
                    item.id,
                    item.naam
                );
            };

            let definitiefKnop =
                document.createElement("button");
            definitiefKnop.type = "button";
            definitiefKnop.className =
                "prullenbak-definitief";
            definitiefKnop.textContent =
                t("prullenbakDefinitief");
            definitiefKnop.onclick = function(){
                prullenbakDefinitiefVerwijderen(
                    item.type,
                    item.id,
                    item.naam
                );
            };

            if(syncMagVerwijderen()){

                knoppen.appendChild(herstelKnop);
                knoppen.appendChild(definitiefKnop);
                blok.appendChild(info);
                blok.appendChild(knoppen);

            }
            else{

                blok.appendChild(info);

            }
            container.appendChild(blok);

        });

    }
    catch(fout){

        console.error("Prullenbak laden mislukt:", fout);

        if(teller !== prullenbakTeller){
            return;
        }

        container.innerHTML = "";

        let melding = document.createElement("p");
        melding.className = "sync-uitleg";
        melding.textContent = syncTekst(
            "prullenbakFout",
            {
                melding:
                    fout.message || String(fout)
            }
        );
        container.appendChild(melding);

    }

}


/* =====================================================
   START
   ===================================================== */

document.addEventListener(
    "DOMContentLoaded",
    function(){

        syncKnoppenBijwerken();
        syncOpruimKnopBijwerken();
        syncSessieControleren(true);

        /* Terugkeer naar de app (bv. iPad/iPhone
           wisselen of app weer naar voren halen). */

        document.addEventListener(
            "visibilitychange",
            function(){

                if(!document.hidden){
                    syncAutomatischBijTerugkeer();
                }

            }
        );

        window.addEventListener(
            "focus",
            syncAutomatischBijTerugkeer
        );

        window.addEventListener(
            "online",
            syncAutomatischBijTerugkeer
        );

        /* Periodiek zolang de app open is, zodat
           wijzigingen van het andere toestel ook
           binnenkomen zonder heropenen. Verborgen
           app: syncAutoMagNu blokkeert. */

        setInterval(function(){

            if(!document.hidden){
                syncAutomatischBijTerugkeer();
            }

        }, SYNC_AUTO_PERIODIEK_MS);

    }
);
