/* =====================================================
   BACKUP MAKEN
   ===================================================== */

function backupMaken(){

    console.log("BACKUP: gestart");


    alleRestaurantsOphalen(
        function(restaurants){

            console.log(
                "BACKUP: restaurants:",
                restaurants.length
            );


            alleBezoekenOphalen(
                function(bezoeken){

                    console.log(
                        "BACKUP: bezoeken:",
                        bezoeken.length
                    );


                    ideeenOphalen(
                        function(ideeen){

                            console.log(
                                "BACKUP: ideeën:",
                                ideeen.length
                            );


                            alleRestaurantFotosOphalen(
                                function(fotosRestaurant){

                                    console.log(
                                        "BACKUP: restaurantfoto's:",
                                        fotosRestaurant.length
                                    );


                                    alleBezoekFotosOphalen(
                                        function(fotosBezoek){

                                    alleBijlagenOphalen(
                                        function(bijlagen){

                                            console.log(
                                                "BACKUP: bezoekfoto's:",
                                                fotosBezoek.length
                                            );


                                            /* Pdf-bijlagen:
                                               alleen metadata
                                               in de back-up,
                                               geen pdf-inhoud.
                                               Die staat in de
                                               cloud en komt na
                                               inloggen/syncen
                                               terug. */
                                            let bijlagenMetadata =
                                                bijlagen.map(
                                                    function(bijlage){
                                                        return {
                                                            id: bijlage.id,
                                                            restaurantId: bijlage.restaurantId,
                                                            bestandsnaam: bijlage.bestandsnaam,
                                                            grootte: bijlage.grootte,
                                                            storagePad: bijlage.storagePad || null,
                                                            bijgewerktOp: bijlage.bijgewerktOp || null
                                                        };
                                                    }
                                                );


                                            let backup = {

                                                versie: 3,

                                                datum:
                                                    new Date().toISOString(),

                                                restaurants:
                                                    restaurants,

                                                bezoeken:
                                                    bezoeken,

                                                ideeen:
                                                    ideeen,

                                                fotosRestaurant:
                                                    fotosRestaurant,

                                                fotosBezoek:
                                                    fotosBezoek,

                                                bijlagen:
                                                    bijlagenMetadata

                                            };


                                            console.log(
                                                "BACKUP: object aangemaakt",
                                                backup
                                            );


                                            let bestand =
                                                new Blob(
                                                    [
                                                        JSON.stringify(
                                                            backup,
                                                            null,
                                                            2
                                                        )
                                                    ],
                                                    {
                                                        type:
                                                            "application/json"
                                                    }
                                                );


                                            let url =
                                                URL.createObjectURL(
                                                    bestand
                                                );


                                            let link =
                                                document.createElement(
                                                    "a"
                                                );


                                            link.href =
                                                url;


                                            link.download =
                                                "HorecaLog_backup_" +
                                                new Date()
                                                    .toISOString()
                                                    .split("T")[0] +
                                                ".json";


                                            document.body.appendChild(
                                                link
                                            );


                                            link.click();


                                            document.body.removeChild(
                                                link
                                            );


                                            setTimeout(
                                                function(){

                                                    URL.revokeObjectURL(
                                                        url
                                                    );

                                                },
                                                1000
                                            );


                                            console.log(
                                                "BACKUP: download gestart"
                                            );


                                            alert(

                                                t("backupGemaakt") +

                                                restaurants.length +
                                                " " +
                                                t("horecazaken") +
                                                "\n" +

                                                bezoeken.length +
                                                " " +
                                                t("bezoeken") +
                                                "\n" +

                                                ideeen.length +
                                                " " +
                                                t("ideeen") +
                                                "\n" +

                                                fotosRestaurant.length +
                                                " " +
                                                t("restaurantFotos") +
                                                "\n" +

                                                fotosBezoek.length +
                                                " " +
                                                t("bezoekFotos") +
                                                "\n" +

                                                bijlagenMetadata.length +
                                                " " +
                                                t("backupBijlagen") +
                                                "\n\n" +

                                                t("backupBijlagenNietInbegrepen")

                                            );

                                        }
                                    );

                                        }
                                    );

                                }
                            );

                        }
                    );

                }
            );

        }
    );

}


/* =====================================================
   BACKUP HERSTELLEN
   ===================================================== */

function backupHerstellen(event){

    /* Back-up terugzetten vervangt alle lokale data:
       alleen de eigenaar (of uitgelogd lokaal). */
    if(
        typeof syncVerwijderenToegestaan === "function" &&
        !syncVerwijderenToegestaan()
    ){
        event.target.value = "";
        return;
    }

    let bestand =
        event.target.files[0];


    if(!bestand){
        return;
    }


    let reader =
        new FileReader();


    reader.onload =
        function(e){

            let backup;


            try{

                let tekst =
                    e.target.result;


                // BOM verwijderen

                tekst =
                    tekst
                    .replace(/^\uFEFF/, "")
                    .trim();


                // JSON lezen

                backup =
                    JSON.parse(tekst);


                console.log(
                    "Backup gelezen:",
                    backup
                );


            }
            catch(error){

                console.error(
                    "JSON-fout:",
                    error
                );


                alert(
                    t("backupLezenFout") +
                    "\n\n" +
                    error.name +
                    "\n" +
                    error.message
                );


                return;

            }


            /* =========================================
               BACKUP CONTROLEREN
               ========================================= */

            if(
                !backup ||
                !Array.isArray(
                    backup.restaurants
                )
            ){

                alert(
                    t("ongeldigeBackup")
                );

                return;

            }


            let restaurants =
                backup.restaurants;


            let bezoeken =
                Array.isArray(
                    backup.bezoeken
                )
                ? backup.bezoeken
                : [];


            let ideeen =
                Array.isArray(
                    backup.ideeen
                )
                ? backup.ideeen
                : [];


            let fotosRestaurant =
                Array.isArray(
                    backup.fotosRestaurant
                )
                ? backup.fotosRestaurant
                : [];


            let fotosBezoek =
                Array.isArray(
                    backup.fotosBezoek
                )
                ? backup.fotosBezoek
                : [];


            /* Oudere back-ups (versie 2) hebben geen
               bijlagen; dat is geen fout. */
            let bijlagen =
                Array.isArray(
                    backup.bijlagen
                )
                ? backup.bijlagen
                : [];


            /* =========================================
               BEVESTIGING
               ========================================= */

            let bevestiging =
                confirm(

                    t("gegevensVervangen") +

                    restaurants.length +
                    " " +
                    t("horecazaken") +
                    "\n" +

                    bezoeken.length +
                    " " +
                    t("bezoeken") +
                    "\n" +

                    ideeen.length +
                    " " +
                    t("ideeen") +
                    "\n" +

                    fotosRestaurant.length +
                    " " +
                    t("restaurantFotos") +
                    "\n" +

                    fotosBezoek.length +
                    " " +
                    t("bezoekFotos") +
                    "\n" +

                    bijlagen.length +
                    " " +
                    t("backupBijlagen") +
                    "\n\n" +

                    t("backupBijlagenNietInbegrepen") +
                    "\n\n" +

                    t("backupVervangenUitleg")

                );


            if(!bevestiging){
                return;
            }


            /* =========================================
               DATABASE HERSTELLEN
               ========================================= */

            gegevensHerstellen(
                backup,

                function(){

                    console.log(
                        "Backup succesvol hersteld."
                    );


                    /*
                     * Database opnieuw uitlezen.
                     */

                    restaurantsOphalen(
                        function(data){

                            restaurants =
                                data;


                            /*
                             * Eventuele open detailpagina
                             * verlaten.
                             */

                            huidigRestaurant =
                                null;


                            huidigBezoek =
                                null;


                            bezoekBewerkModus =
                                false;


                            bewerkModus =
                                false;


                            /*
                             * Lijst opnieuw tonen
                             */

                            toonPagina(
                                "restaurantsPage"
                            );


                            toonRestaurants();


                            /*
                             * Succesmelding
                             */

                            alert(

                                t("backupHersteld") +

                                restaurants.length +
                                " " +
                                t("horecazaken") +
                                "\n" +

                                bezoeken.length +
                                " " +
                                t("bezoeken") +
                                "\n" +

                                ideeen.length +
                                " " +
                                t("ideeen") +
                                "\n" +

                                fotosRestaurant.length +
                                " " +
                                t("restaurantFotos") +
                                "\n" +

                                fotosBezoek.length +
                                " " +
                                t("bezoekFotos") +
                                "\n" +

                                bijlagen.length +
                                " " +
                                t("backupBijlagen") +
                                "\n\n" +

                                t("backupBijlagenNietInbegrepen")

                            );

                        }
                    );

                }
            );

        };


    reader.onerror =
        function(){

            console.error(
                "FileReader fout:",
                reader.error
            );


            alert(
                t("backupHerstellenFout")
            );

        };


    reader.readAsText(
        bestand,
        "UTF-8"
    );


    /*
     * Input leegmaken zodat hetzelfde bestand
     * opnieuw geselecteerd kan worden.
     */

    event.target.value = "";

}


/* =====================================================
   DATABASE HERSTELLEN
   ===================================================== */

function gegevensHerstellen(
    backup,
    callback
){

    let transaction;


    try{

        transaction =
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


        let restaurantsStore =
            transaction.objectStore(
                "restaurants"
            );


        let bezoekenStore =
            transaction.objectStore(
                "bezoeken"
            );


        let ideeenStore =
            transaction.objectStore(
                "ideeen"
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


        /* =========================================
           BESTAANDE GEGEVENS WISSEN
           ========================================= */

        restaurantsStore.clear();

        bezoekenStore.clear();

        ideeenStore.clear();

        fotosRestaurantStore.clear();

        fotosBezoekStore.clear();

        bijlagenStore.clear();


        /* =========================================
           RESTAURANTS
           ========================================= */

        if(
            Array.isArray(
                backup.restaurants
            )
        ){

            backup.restaurants.forEach(
                function(restaurant){

                    restaurantsStore.put(
                        restaurant
                    );

                }
            );

        }


        /* =========================================
           BEZOEKEN
           ========================================= */

        if(
            Array.isArray(
                backup.bezoeken
            )
        ){

            backup.bezoeken.forEach(
                function(bezoek){

                    bezoekenStore.put(
                        bezoek
                    );

                }
            );

        }


        /* =========================================
           IDEEËN
           ========================================= */

        if(
            Array.isArray(
                backup.ideeen
            )
        ){

            backup.ideeen.forEach(
                function(idee){

                    ideeenStore.put(
                        idee
                    );

                }
            );

        }


        /* =========================================
           RESTAURANTFOTO'S
           ========================================= */

        if(
            Array.isArray(
                backup.fotosRestaurant
            )
        ){

            backup.fotosRestaurant.forEach(
                function(foto){

                    fotosRestaurantStore.put(
                        foto
                    );

                }
            );

        }


        /* =========================================
           BEZOEKFOTO'S
           ========================================= */

        if(
            Array.isArray(
                backup.fotosBezoek
            )
        ){

            backup.fotosBezoek.forEach(
                function(foto){

                    fotosBezoekStore.put(
                        foto
                    );

                }
            );

        }


        /* =========================================
           PDF-BIJLAGEN (alleen metadata; de inhoud
           komt na inloggen/synchroniseren uit de
           cloud terug)
           ========================================= */

        if(
            Array.isArray(
                backup.bijlagen
            )
        ){

            backup.bijlagen.forEach(
                function(bijlage){

                    let record = {
                        id: bijlage.id,
                        restaurantId: bijlage.restaurantId,
                        bestandsnaam: bijlage.bestandsnaam,
                        grootte: bijlage.grootte,
                        bijgewerktOp:
                            bijlage.bijgewerktOp || null
                    };

                    if(bijlage.storagePad){
                        record.storagePad =
                            bijlage.storagePad;
                    }

                    bijlagenStore.put(
                        record
                    );

                }
            );

        }


        /* =========================================
           TRANSACTIE SUCCESVOL
           ========================================= */

        transaction.oncomplete =
            function(){

                console.log(
                    "Database succesvol hersteld."
                );


                if(callback){

                    callback();

                }

            };


        /* =========================================
           TRANSACTIE FOUT
           ========================================= */

        transaction.onerror =
            function(event){

                console.error(
                    "Database restore fout:",
                    event.target.error
                );


                alert(
                    t("databaseBackupFout") +
                    event.target.error
                );

            };


        transaction.onabort =
            function(event){

                console.error(
                    "Database restore afgebroken:",
                    event.target.error
                );


                alert(
                    t("backupAfgebroken")
                );

            };

    }
    catch(error){

        console.error(
            "Herstellen mislukt:",
            error
        );


        alert(
            t("herstellenMislukt") +
            error.name +
            "\n" +
            error.message
        );

    }

}


/* =====================================================
   BACKUP INPUT
   ===================================================== */

let backupInput =
    document.getElementById(
        "backupInput"
    );


if(backupInput){

    backupInput.addEventListener(
        "change",
        backupHerstellen
    );

}
