package fr.mrkazar.petra;

import com.getcapacitor.BridgeActivity;

/** Version GitHub (APK des releases) : PETRA se met à jour toute seule depuis GitHub. */
final class StorePlugins {
    private StorePlugins() {}

    static void register(BridgeActivity activity) {
        activity.registerPlugin(ApkUpdaterPlugin.class);
    }
}
