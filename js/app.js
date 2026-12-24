const APP_VERSIE = "v18";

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
