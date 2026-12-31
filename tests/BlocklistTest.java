import app.veyra.Blocklist;

public class BlocklistTest {
    static void check(boolean got, boolean want, String name) {
        if (got != want) throw new AssertionError(name);
    }

    public static void main(String[] args) {
        check(Blocklist.matches("stats.g.doubleclick.net"), true, "subdomain");
        check(Blocklist.matches("DoubleClick.net"), true, "case");
        check(Blocklist.matches("notdoubleclick.net"), false, "lookalike");
        check(Blocklist.matches("google.com"), false, "google search stays");
        check(Blocklist.matches(null), false, "null");
        check(Blocklist.shouldBlock("www.google-analytics.com", "news.example"), true, "third party");
        check(Blocklist.shouldBlock("cdn.hotjar.com", "hotjar.com"), false, "own site");
        System.out.println("Blocklist tests passed");
    }
}
