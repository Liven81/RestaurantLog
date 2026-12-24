/* Score/sterren voorlopig niet tonen in de app (beslissing
   Lieven 2026-12-24). De scoregegevens blijven volledig
   bewaard in IndexedDB, back-up en cloudsync; zet dit op
   true om score overal weer te tonen. */
const TOON_SCORE = false;

let db;
let dbReady = false;
let dbCallbacks = [];

/* =====================================================
   SYNC-HULP: UNIEKE ID'S EN TIJDSTEMPELS
   Nieuwe records krijgen een tijd-gebaseerd numeriek
   id, zodat twee toestellen offline geen botsende
   auto-increment id's aanmaken. Bestaande id's blijven
   ongewijzigd.
   ===================================================== */

function nieuwRecordId(){

    return Date.now() * 1000 +
        Math.floor(Math.random() * 1000);

}


function syncStempel(record){

    if(record && typeof record === "object"){

        if(
            record.id === undefined ||
            record.id === null
        ){
            record.id = nieuwRecordId();
        }

        record.bijgewerktOp =
            new Date().toISOString();

    }

    return record;

}


function syncAlleenStempel(record){

    if(record && typeof record === "object"){

        record.bijgewerktOp =
            new Date().toISOString();

    }

    return record;

}


/* Na elke lokale wijziging (toevoegen/wijzigen/
   verwijderen) automatisch syncen plannen.
   sync.js laadt na dit bestand, vandaar de controle.
   De sync zelf schrijft rechtstreeks in IndexedDB
   en gebruikt deze hooks niet, dus geen lus. */

function lokaalGewijzigd(){

    if(typeof syncAutomatischPlannen === "function"){
        syncAutomatischPlannen();
    }

}



/* =====================================================
   DATABASE OPENEN
   ===================================================== */

function openDatabase(){

    /* Versie 9 (v2.4): store "bijlagen" voor
       pdf-bijlagen bij een horecazaak. Bestaande
       stores/data blijven ongewijzigd bewaard. */
    let request =
        indexedDB.open(
            "RestaurantLogDB",
            9
        );


    request.onupgradeneeded =
        function(event){

            db =
                event.target.result;


            /* =================================================
               RESTAURANTS
               ================================================= */

            if(
                !db.objectStoreNames.contains(
                    "restaurants"
                )
            ){

                let store =
                    db.createObjectStore(
                        "restaurants",
                        {
                            keyPath: "id",
                            autoIncrement: true
                        }
                    );


                store.createIndex(
                    "naam",
                    "naam",
                    {
                        unique: false
                    }
                );

            }


            /* =================================================
               BEZOEKEN
               ================================================= */

            if(
                !db.objectStoreNames.contains(
                    "bezoeken"
                )
            ){

                let bezoekStore =
                    db.createObjectStore(
                        "bezoeken",
                        {
                            keyPath: "id",
                            autoIncrement: true
                        }
                    );


                bezoekStore.createIndex(
                    "restaurantId",
                    "restaurantId",
                    {
                        unique: false
                    }
                );

            }


            /* =================================================
               IDEEËN
               ================================================= */

            if(
                !db.objectStoreNames.contains(
                    "ideeen"
                )
            ){

                db.createObjectStore(
                    "ideeen",
                    {
                        keyPath: "id",
                        autoIncrement: true
                    }
                );

            }


            /* =================================================
               FOTO'S RESTAURANT
               ================================================= */

            if(
                !db.objectStoreNames.contains(
                    "fotosRestaurant"
                )
            ){

                let fotoRestaurantStore =
                    db.createObjectStore(
                        "fotosRestaurant",
                        {
                            keyPath: "id",
                            autoIncrement: true
                        }
                    );


                fotoRestaurantStore.createIndex(
                    "restaurantId",
                    "restaurantId",
                    {
                        unique: false
                    }
                );

            }


            /* =================================================
               FOTO'S BEZOEK
               ================================================= */

            if(
                !db.objectStoreNames.contains(
                    "fotosBezoek"
                )
            ){

                let fotoBezoekStore =
                    db.createObjectStore(
                        "fotosBezoek",
                        {
                            keyPath: "id",
                            autoIncrement: true
                        }
                    );


                fotoBezoekStore.createIndex(
                    "bezoekId",
                    "bezoekId",
                    {
                        unique: false
                    }
                );

            }


            /* =================================================
               PDF-BIJLAGEN (v2.4)
               Metadata + pdf-inhoud als data-URL, zodat de
               lijst en het openen ook offline werken.
               ================================================= */

            if(
                !db.objectStoreNames.contains(
                    "bijlagen"
                )
            ){

                let bijlagenStore =
                    db.createObjectStore(
                        "bijlagen",
                        {
                            keyPath: "id",
                            autoIncrement: true
                        }
                    );


                bijlagenStore.createIndex(
                    "restaurantId",
                    "restaurantId",
                    {
                        unique: false
                    }
                );

            }

        };


    request.onsuccess =
        function(event){

            db =
                event.target.result;

            window.db = db;

            dbReady = true;


            console.log(
                "Database geopend"
            );


            dbCallbacks.forEach(
                function(callback){

                    callback();

                }
            );


            dbCallbacks = [];

        };


    request.onerror =
        function(event){

            console.error(
                "Database fout:",
                event.target.error
            );

        };


    request.onblocked =
        function(){

            console.warn(
                "Database upgrade geblokkeerd."
            );

        };

}


/* =====================================================
   DATABASE KLAAR
   ===================================================== */

function wanneerDatabaseKlaar(
    callback
){

    if(dbReady){

        callback();

    }
    else{

        dbCallbacks.push(
            callback
        );

    }

}


/* =====================================================
   RESTAURANTS OPSLAAN
   ===================================================== */

function restaurantOpslaan(
    restaurant,
    callback
){

    syncStempel(restaurant);

    let transaction =
        db.transaction(
            ["restaurants"],
            "readwrite"
        );


    let store =
        transaction.objectStore(
            "restaurants"
        );


    let request =
        store.add(
            restaurant
        );


    request.onsuccess =
        function(event){

            restaurant.id =
                event.target.result;

            lokaalGewijzigd();

            if(callback){

                callback(
                    restaurant
                );

            }

        };


    request.onerror =
        function(event){

            console.error(
                "Restaurant opslaan mislukt:",
                event.target.error
            );

        };

}


/* =====================================================
   RESTAURANTS OPHALEN
   ===================================================== */

function restaurantsOphalen(
    callback
){

    let transaction =
        db.transaction(
            ["restaurants"],
            "readonly"
        );


    let store =
        transaction.objectStore(
            "restaurants"
        );


    let request =
        store.getAll();


    request.onsuccess =
        function(){

            callback(
                request.result
            );

        };

}


/* =====================================================
   ALLE RESTAURANTS OPHALEN
   ===================================================== */

function alleRestaurantsOphalen(
    callback
){

    restaurantsOphalen(
        callback
    );

}


/* =====================================================
   RESTAURANT AANPASSEN
   ===================================================== */

function restaurantAanpassen(
    restaurant
){

    syncAlleenStempel(restaurant);

    let transaction =
        db.transaction(
            ["restaurants"],
            "readwrite"
        );


    let store =
        transaction.objectStore(
            "restaurants"
        );


    store.put(
        restaurant
    );

    transaction.oncomplete = lokaalGewijzigd;

}


/* =====================================================
   RESTAURANT VERWIJDEREN
   ===================================================== */

function restaurantVerwijderen(
    id
){

    if(typeof syncVerwijderingGepland === "function"){
        syncVerwijderingGepland("restaurant", id);
    }

    let transaction =
        db.transaction(
            [
                "restaurants",
                "bezoeken",
                "fotosRestaurant",
                "fotosBezoek",
                "bijlagen"
            ],
            "readwrite"
        );


    let restaurantsStore =
        transaction.objectStore(
            "restaurants"
        );


    let bezoekenStore =
        transaction.objectStore(
            "bezoeken"
        );


    let fotosRestaurantStore =
        transaction.objectStore(
            "fotosRestaurant"
        );


    let fotosBezoekStore =
        transaction.objectStore(
            "fotosBezoek"
        );


    let bijlagenStore =
        transaction.objectStore(
            "bijlagen"
        );


    /* Restaurant verwijderen */

    restaurantsStore.delete(
        id
    );


    /* Restaurantfoto's verwijderen */

    let restaurantFotoIndex =
        fotosRestaurantStore.index(
            "restaurantId"
        );


    let fotoRequest =
        restaurantFotoIndex.openCursor(
            IDBKeyRange.only(id)
        );


    fotoRequest.onsuccess =
        function(event){

            let cursor =
                event.target.result;


            if(cursor){

                cursor.delete();

                cursor.continue();

            }

        };


    /* Pdf-bijlagen verwijderen en per bijlage een
       soft delete plannen, zodat ze in de prullenbak
       belanden (de sync breidt een restaurant-
       verwijdering ook zelf uit naar bijlagen in de
       cloud, als vangnet). */

    let bijlageIndex =
        bijlagenStore.index(
            "restaurantId"
        );


    let bijlageRequest =
        bijlageIndex.openCursor(
            IDBKeyRange.only(id)
        );


    bijlageRequest.onsuccess =
        function(event){

            let cursor =
                event.target.result;


            if(cursor){

                if(
                    typeof syncVerwijderingGepland ===
                    "function"
                ){
                    syncVerwijderingGepland(
                        "bijlage",
                        cursor.value.id
                    );
                }

                cursor.delete();

                cursor.continue();

            }

        };


    /* Bezoeken zoeken */

    let bezoekIndex =
        bezoekenStore.index(
            "restaurantId"
        );


    let bezoekRequest =
        bezoekIndex.openCursor(
            IDBKeyRange.only(id)
        );


    bezoekRequest.onsuccess =
        function(event){

            let cursor =
                event.target.result;


            if(!cursor){

                return;

            }


            let bezoek =
                cursor.value;


            let bezoekId =
                bezoek.id;


            /* Foto's van bezoek verwijderen */

            let fotoIndex =
                fotosBezoekStore.index(
                    "bezoekId"
                );


            let fotoRequest =
                fotoIndex.openCursor(
                    IDBKeyRange.only(
                        bezoekId
                    )
                );


            fotoRequest.onsuccess =
                function(event){

                    let fotoCursor =
                        event.target.result;


                    if(fotoCursor){

                        fotoCursor.delete();

                        fotoCursor.continue();

                    }

                };


            /* Bezoek verwijderen */

            cursor.delete();

            cursor.continue();

        };

    transaction.oncomplete = lokaalGewijzigd;

}


/* =====================================================
   BEZOEK OPSLAAN
   ===================================================== */

function bezoekOpslaan(
    bezoek,
    callback
){

    syncStempel(bezoek);

    let transaction =
        db.transaction(
            ["bezoeken"],
            "readwrite"
        );


    let store =
        transaction.objectStore(
            "bezoeken"
        );


    let request =
        store.add(
            bezoek
        );


    request.onsuccess =
        function(event){

            bezoek.id =
                event.target.result;

            lokaalGewijzigd();

            if(callback){

                callback(
                    bezoek
                );

            }

        };

}


/* =====================================================
   BEZOEKEN VAN RESTAURANT OPHALEN
   ===================================================== */

function bezoekenOphalen(
    restaurantId,
    callback
){

    let transaction =
        db.transaction(
            ["bezoeken"],
            "readonly"
        );


    let store =
        transaction.objectStore(
            "bezoeken"
        );


    let index =
        store.index(
            "restaurantId"
        );


    let request =
        index.getAll(
            restaurantId
        );


    request.onsuccess =
        function(){

            callback(
                request.result
            );

        };

}


/* =====================================================
   ALLE BEZOEKEN OPHALEN
   ===================================================== */

function alleBezoekenOphalen(
    callback
){

    let transaction =
        db.transaction(
            ["bezoeken"],
            "readonly"
        );


    let store =
        transaction.objectStore(
            "bezoeken"
        );


    let request =
        store.getAll();


    request.onsuccess =
        function(){

            callback(
                request.result
            );

        };

}


/* =====================================================
   BEZOEK AANPASSEN
   ===================================================== */

function bezoekAanpassen(
    bezoek
){

    syncAlleenStempel(bezoek);

    let transaction =
        db.transaction(
            ["bezoeken"],
            "readwrite"
        );


    let store =
        transaction.objectStore(
            "bezoeken"
        );


    store.put(
        bezoek
    );

    transaction.oncomplete = lokaalGewijzigd;

}


/* =====================================================
   IDEE OPSLAAN
   ===================================================== */

function ideeOpslaan(
    idee,
    callback
){

    syncStempel(idee);

    let transaction =
        db.transaction(
            ["ideeen"],
            "readwrite"
        );


    let store =
        transaction.objectStore(
            "ideeen"
        );


    let request =
        store.add(
            idee
        );


    request.onsuccess =
        function(){

            idee.id =
                request.result;

            lokaalGewijzigd();

            if(callback){

                callback(
                    idee
                );

            }

        };

}


/* =====================================================
   IDEEËN OPHALEN
   ===================================================== */

function ideeenOphalen(
    callback
){

    let transaction =
        db.transaction(
            ["ideeen"],
            "readonly"
        );


    let store =
        transaction.objectStore(
            "ideeen"
        );


    let request =
        store.getAll();


    request.onsuccess =
        function(){

            callback(
                request.result
            );

        };

}


/* =====================================================
   IDEE VERWIJDEREN
   ===================================================== */

function ideeVerwijderen(
    id
){

    if(typeof syncVerwijderingGepland === "function"){
        syncVerwijderingGepland("idee", id);
    }

    let transaction =
        db.transaction(
            ["ideeen"],
            "readwrite"
        );


    let store =
        transaction.objectStore(
            "ideeen"
        );


    store.delete(
        id
    );

    transaction.oncomplete = lokaalGewijzigd;

}


/* =====================================================
   RESTAURANTFOTO OPSLAAN
   ===================================================== */

function fotoRestaurantOpslaan(
    foto,
    callback
){

    syncStempel(foto);

    let transaction =
        db.transaction(
            ["fotosRestaurant"],
            "readwrite"
        );


    let store =
        transaction.objectStore(
            "fotosRestaurant"
        );


    let request =
        store.add(
            foto
        );


    request.onsuccess =
        function(event){

            foto.id =
                event.target.result;

        };


    request.onerror =
        function(event){

            console.error(
                "Fout bij opslaan restaurantfoto:",
                event.target.error
            );

        };


    transaction.oncomplete =
        function(){

            console.log(
                "Restaurantfoto definitief opgeslagen:",
                foto.id
            );

            lokaalGewijzigd();


            if(callback){

                callback(
                    foto
                );

            }

        };


    transaction.onerror =
        function(event){

            console.error(
                "Databasefout bij opslaan restaurantfoto:",
                event.target.error
            );


            alert(
                "De foto kon niet worden opgeslagen."
            );

        };

}


/* =====================================================
   RESTAURANTFOTO'S OPHALEN
   ===================================================== */

function fotosRestaurantOphalen(
    restaurantId,
    callback
){

    let transaction =
        db.transaction(
            ["fotosRestaurant"],
            "readonly"
        );


    let store =
        transaction.objectStore(
            "fotosRestaurant"
        );


    let index =
        store.index(
            "restaurantId"
        );


    let request =
        index.getAll(
            restaurantId
        );


    request.onsuccess =
        function(){

            callback(
                request.result
            );

        };

}



/* =====================================================
   RESTAURANTFOTO VERWIJDEREN
   ===================================================== */

function fotoRestaurantVerwijderen(
    id
){

    if(typeof syncVerwijderingGepland === "function"){
        syncVerwijderingGepland("foto", "r-" + id);
    }

    let transaction =
        db.transaction(
            ["fotosRestaurant"],
            "readwrite"
        );


    let store =
        transaction.objectStore(
            "fotosRestaurant"
        );


    store.delete(
        id
    );

    transaction.oncomplete = lokaalGewijzigd;

}


/* =====================================================
   BEZOEKFOTO OPSLAAN
   ===================================================== */

function fotoBezoekOpslaan(
    foto,
    callback
){

    syncStempel(foto);

    let transaction =
        db.transaction(
            ["fotosBezoek"],
            "readwrite"
        );


    let store =
        transaction.objectStore(
            "fotosBezoek"
        );


    let request =
        store.add(
            foto
        );


    request.onsuccess =
        function(event){

            foto.id =
                event.target.result;

        };


    request.onerror =
        function(event){

            console.error(
                "Fout bij opslaan bezoekfoto:",
                event.target.error
            );

        };


    transaction.oncomplete =
        function(){

            console.log(
                "Bezoekfoto definitief opgeslagen:",
                foto.id
            );

            lokaalGewijzigd();


            if(callback){

                callback(
                    foto
                );

            }

        };


    transaction.onerror =
        function(event){

            console.error(
                "Databasefout bij opslaan bezoekfoto:",
                event.target.error
            );


            alert(
                "De foto kon niet worden opgeslagen."
            );

        };

}


/* =====================================================
   BEZOEKFOTO'S OPHALEN
   ===================================================== */

function fotosBezoekOphalen(
    bezoekId,
    callback
){

    let transaction =
        db.transaction(
            ["fotosBezoek"],
            "readonly"
        );


    let store =
        transaction.objectStore(
            "fotosBezoek"
        );


    let index =
        store.index(
            "bezoekId"
        );


    let request =
        index.getAll(
            bezoekId
        );


    request.onsuccess =
        function(){

            console.log(
                "Foto's bezoek",
                bezoekId,
                ":",
                request.result.length
            );


            callback(
                request.result
            );

        };


    request.onerror =
        function(event){

            console.error(
                "Fout bij ophalen bezoekfoto's:",
                event.target.error
            );


            callback([]);

        };

}



/* =====================================================
   ALLES WISSEN
   ===================================================== */

function allesWissen(){

    if(
        typeof syncVerwijderenToegestaan === "function" &&
        !syncVerwijderenToegestaan()
    ){
        return;
    }

    let bevestiging =
        confirm(
            "Ben je zeker dat je ALLE restaurants, bezoeken, ideeën, foto's en bijlagen wilt verwijderen?"
        );


    if(!bevestiging){

        return;

    }


    let transaction =
        db.transaction(
            [
                "restaurants",
                "bezoeken",
                "ideeen",
                "fotosRestaurant",
                "fotosBezoek",
                "bijlagen"
            ],
            "readwrite"
        );


    transaction.objectStore(
        "restaurants"
    ).clear();


    transaction.objectStore(
        "bezoeken"
    ).clear();


    transaction.objectStore(
        "ideeen"
    ).clear();


    transaction.objectStore(
        "fotosRestaurant"
    ).clear();


    transaction.objectStore(
        "fotosBezoek"
    ).clear();


    transaction.objectStore(
        "bijlagen"
    ).clear();


    transaction.oncomplete =
        function(){

            alert(
                "Alle gegevens zijn gewist"
            );


            location.reload();

        };


    transaction.onerror =
        function(event){

            console.error(
                "Fout bij alles wissen:",
                event.target.error
            );

        };

}

/* =====================================================
   ALLE RESTAURANTFOTO'S OPHALEN
   ===================================================== */

function alleRestaurantFotosOphalen(callback){

    let transaction =
        db.transaction(
            ["fotosRestaurant"],
            "readonly"
        );


    let store =
        transaction.objectStore(
            "fotosRestaurant"
        );


    let request =
        store.getAll();


    request.onsuccess =
        function(){

            callback(
                request.result
            );

        };


    request.onerror =
        function(event){

            console.error(
                "Fout bij ophalen restaurantfoto's:",
                event.target.error
            );


            callback([]);

        };

}


/* =====================================================
   ALLE BEZOEKFOTO'S OPHALEN
   ===================================================== */

function alleBezoekFotosOphalen(callback){

    let transaction =
        db.transaction(
            ["fotosBezoek"],
            "readonly"
        );


    let store =
        transaction.objectStore(
            "fotosBezoek"
        );


    let request =
        store.getAll();


    request.onsuccess =
        function(){

            callback(
                request.result
            );

        };


    request.onerror =
        function(event){

            console.error(
                "Fout bij ophalen bezoekfoto's:",
                event.target.error
            );


            callback([]);

        };

}

/* =====================================================
   PDF-BIJLAGEN (v2.4)
   Record: { id, restaurantId, bestandsnaam, grootte,
   data (pdf als data-URL, kan ontbreken na een
   backup-herstel: dan alleen metadata), storagePad
   (cloudpad zodra bekend), bijgewerktOp }
   ===================================================== */

function bijlageOpslaan(
    bijlage,
    callback
){

    syncStempel(bijlage);

    let transaction =
        db.transaction(
            ["bijlagen"],
            "readwrite"
        );


    let store =
        transaction.objectStore(
            "bijlagen"
        );


    let request =
        store.put(
            bijlage
        );


    request.onsuccess =
        function(event){

            bijlage.id =
                event.target.result;

        };


    transaction.oncomplete =
        function(){

            lokaalGewijzigd();

            if(callback){

                callback(
                    bijlage
                );

            }

        };


    transaction.onerror =
        function(event){

            console.error(
                "Databasefout bij opslaan bijlage:",
                event.target.error
            );


            alert(
                "De bijlage kon niet worden opgeslagen."
            );

        };

}


function bijlagenOphalen(
    restaurantId,
    callback
){

    let transaction =
        db.transaction(
            ["bijlagen"],
            "readonly"
        );


    let store =
        transaction.objectStore(
            "bijlagen"
        );


    let index =
        store.index(
            "restaurantId"
        );


    let request =
        index.getAll(
            restaurantId
        );


    request.onsuccess =
        function(){

            callback(
                request.result
            );

        };


    request.onerror =
        function(event){

            console.error(
                "Fout bij ophalen bijlagen:",
                event.target.error
            );


            callback([]);

        };

}


function alleBijlagenOphalen(callback){

    let transaction =
        db.transaction(
            ["bijlagen"],
            "readonly"
        );


    let store =
        transaction.objectStore(
            "bijlagen"
        );


    let request =
        store.getAll();


    request.onsuccess =
        function(){

            callback(
                request.result
            );

        };


    request.onerror =
        function(event){

            console.error(
                "Fout bij ophalen bijlagen:",
                event.target.error
            );


            callback([]);

        };

}


function bijlageVerwijderen(
    id
){

    /* Soft delete via de verwijderwachtrij: de bijlage
       belandt na de sync in de prullenbak. */

    if(typeof syncVerwijderingGepland === "function"){
        syncVerwijderingGepland("bijlage", id);
    }

    let transaction =
        db.transaction(
            ["bijlagen"],
            "readwrite"
        );


    let store =
        transaction.objectStore(
            "bijlagen"
        );


    store.delete(
        id
    );

    transaction.oncomplete = lokaalGewijzigd;

}
