# Start a simulation from railway search

You can inspect a recorded milestone on the [Android map](development.md#get-started) before using it as the device's location. Selecting a point leaves the device's location unchanged.

## Find PK 509+000

1. Open **Rechercher un point**. Enter `893000` and select **Ligne de Collonges-Fontaines à Lyon-Guillotière**. The form selects **Section 1** because this line has only one section. For other lines, enter the beginning of the code or at least two letters of the name, then choose a section if prompted.
2. Enter `509` in the kilometre field and `000` in the metric field, or paste `509+000`. Wait for **Point résolu**. The app checks the section's recorded range, then looks up the exact PK in SQLite. A [gap in the records](railway-domain.md#read-a-sections-limits) can leave **Utiliser ce point** unavailable even within that range.
3. Choose **Utiliser ce point**. If the keyboard hid the button, dismiss it and drag the sheet up. The sheet closes, the milestone layer becomes visible and the map opens the point's card. Check for **PK 509+000** at **45.74744 N, 4.85933 E**.

## Start and stop the simulation

You can also start here after choosing **Utiliser ce point** on a [milestone card](map-interactivity.md#explore-from-the-card).

1. Enable Android location services and grant AROW approximate or precise location access. In Developer options, open **Select mock location app** and choose **AROW-mobile**.
2. Choose **Démarrer la simulation**. AROW checks these settings and reports `running` only after Android confirms the first mock location fix. Look for **Arrêter la simulation** and the target coordinates in the location bar. If AROW reports a missing setting, correct it and choose **Réessayer la simulation**.
3. Choose **Arrêter la simulation** when you finish. With the same point selected, **Démarrer la simulation** returns. If you see **Réessayer l’arrêt**, the simulation may still be active. Tap it to retry the stop.
