function toonPagina(pagina){

    /* Niet-opgeslagen bezoek: eerst bevestigen bij
       weg navigeren van de detailpagina. */
    if(
        pagina !== "detailPage" &&
        typeof bezoekFormulierMagWeg === "function" &&
        !bezoekFormulierMagWeg()
    ){
        return false;
    }

    document.querySelectorAll("section")
        .forEach(
            x => x.classList.add("hidden")
        );


    document.getElementById(pagina)
        .classList.remove("hidden");


    // Actieve navigatieknop markeren

    document
        .querySelectorAll(".bottom-nav button")
        .forEach(
            knop => knop.classList.remove("actief")
        );


    let actieveKnop =
        document.querySelector(
            `.bottom-nav button[onclick="toonPagina('${pagina}')"]`
        );


    if(actieveKnop){

        actieveKnop.classList.add("actief");

    }

    // Horeca opnieuw laden

if(pagina === "restaurantsPage"){

    toonRestaurants();

}

    // Statistieken laden

    if(pagina === "statistiekenPage"){

        if(typeof toonStatistieken === "function"){
            toonStatistieken();
        }

    }


    // Wenslijst laden

    if(pagina === "wenslijstPage"){

        if(typeof toonWenslijst === "function"){
            toonWenslijst();
        }

    }


    // Favorieten laden

    if(pagina === "favorietenPage"){

        toonFavorieten();

    }


    // Kaart laden

    if(pagina === "kaartPage"){

        toonKaart();

    }

    // Prullenbak laden bij openen Instellingen
    // (laadt de cloudlijst en purged >30 dagen)

    if(pagina === "instellingenPage"){

        if(typeof prullenbakBijwerken === "function"){
            prullenbakBijwerken(true);
        }

    }

    return true;

}


function terugNaarLijst(){

    toonPagina(
        "restaurantsPage"
    );

}
