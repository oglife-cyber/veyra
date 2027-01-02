import app.veyra.FilterList;

import java.io.StringReader;

public class FilterListTest {
    static void check(boolean ok, String name) {
        if (!ok) throw new AssertionError(name);
    }

    public static void main(String[] args) throws Exception {
        FilterList f = new FilterList();
        f.add(new StringReader("! comment\n||ads.example^\n||track.net^$third-party\n||path.com^/banner\n||img.com^$image\n"
                + "@@||good.ads.example^\n0.0.0.0 bad.host.org\n##.ad-box\n/banner/*\n||UPPER.com^\n"));
        check(f.size() == 4, "size " + f.size());
        check(f.matches("ads.example") && f.matches("x.ads.example"), "domain and subdomain");
        check(f.matches("track.net") && f.matches("bad.host.org") && f.matches("upper.com"), "options, hosts, case");
        check(!f.matches("good.ads.example"), "exception");
        check(!f.matches("path.com") && !f.matches("img.com") && !f.matches("notads.example") && !f.matches(null), "skipped rules");
        System.out.println("FilterList tests passed");
    }
}
