package fr.mrkazar.petra;

import com.getcapacitor.BridgeActivity;

/**
 * Version Google Play : aucune mise à jour intégrée. Google Play interdit qu'une appli se mette à jour
 * autrement que par le Play Store, et refuse la permission REQUEST_INSTALL_PACKAGES pour cet usage.
 */
final class StorePlugins {
    private StorePlugins() {}

    static void register(BridgeActivity activity) {}
}
