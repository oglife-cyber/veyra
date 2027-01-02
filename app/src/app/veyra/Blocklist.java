package app.veyra;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/** A compact built-in list of well known ad and tracking domains. Not a full filter list. */
public final class Blocklist {
    private static final Set<String> HOSTS = new HashSet<String>(Arrays.asList(
        "doubleclick.net", "googlesyndication.com", "googleadservices.com", "google-analytics.com",
        "googletagmanager.com", "googletagservices.com", "adservice.google.com", "analytics.google.com",
        "connect.facebook.net", "an.facebook.com", "amazon-adsystem.com", "adnxs.com", "adsrvr.org",
        "adform.net", "rubiconproject.com", "pubmatic.com", "openx.net", "criteo.com", "criteo.net",
        "taboola.com", "outbrain.com", "scorecardresearch.com", "quantserve.com", "hotjar.com",
        "mixpanel.com", "segment.io", "api.segment.io", "amplitude.com", "fullstory.com", "mouseflow.com",
        "clarity.ms", "bat.bing.com", "ads-twitter.com", "analytics.twitter.com", "ads.linkedin.com",
        "px.ads.linkedin.com", "analytics.tiktok.com", "moatads.com", "adsafeprotected.com", "casalemedia.com",
        "smartadserver.com", "media.net", "popads.net", "propellerads.com", "exoclick.com", "mgid.com",
        "revcontent.com", "adcolony.com", "applovin.com", "unityads.unity3d.com", "inmobi.com",
        "branch.io", "appsflyer.com", "adjust.com", "chartbeat.com", "newrelic.com", "nr-data.net",
        "mc.yandex.ru", "zedo.com", "teads.tv", "bidswitch.net", "3lift.com"));

    private static volatile FilterList extra; // downloaded list, when the user asks for one

    private Blocklist() {}

    static void setExtra(FilterList list) {
        extra = list;
    }

    /** True when the host, or a parent domain of it, is listed. */
    public static boolean matches(String host) {
        if (host == null) return false;
        FilterList more = extra;
        if (more != null && more.matches(host)) return true;
        String h = host.toLowerCase(Locale.ROOT);
        while (h.indexOf('.') > 0) {
            if (HOSTS.contains(h)) return true;
            h = h.substring(h.indexOf('.') + 1);
        }
        return false;
    }

    /** Sites you open yourself are never blocked from their own resources. */
    public static boolean shouldBlock(String requestHost, String pageHost) {
        if (!matches(requestHost)) return false;
        if (pageHost == null) return true;
        return !(requestHost.equalsIgnoreCase(pageHost) || requestHost.endsWith("." + pageHost));
    }
}
