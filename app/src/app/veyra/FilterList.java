package app.veyra;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.Reader;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/** The domain rules of an EasyList-style or hosts-style filter list. Other rule types are skipped. */
public final class FilterList {
    private static final Pattern DOMAIN = Pattern.compile("[a-z0-9_-]+(\\.[a-z0-9_-]+)+");
    private final Set<String> blocked = new HashSet<String>(), allowed = new HashSet<String>();

    public void add(Reader source) throws IOException {
        BufferedReader in = new BufferedReader(source);
        String line;
        while ((line = in.readLine()) != null && blocked.size() < 300000) {
            line = line.trim().toLowerCase(Locale.ROOT);
            boolean allow = line.startsWith("@@");
            if (allow) line = line.substring(2);
            if (line.startsWith("||")) {
                int end = line.indexOf('^');
                if (end < 0) continue;
                String options = line.substring(end + 1);
                if (!(options.length() == 0 || options.equals("$third-party") || options.equals("$3p"))) continue;
                String domain = line.substring(2, end);
                if (DOMAIN.matcher(domain).matches()) (allow ? allowed : blocked).add(domain);
            } else if (line.startsWith("0.0.0.0 ") || line.startsWith("127.0.0.1 ")) {
                String domain = line.substring(line.indexOf(' ') + 1).trim();
                if (DOMAIN.matcher(domain).matches()) blocked.add(domain);
            }
        }
    }

    public int size() {
        return blocked.size();
    }

    public boolean matches(String host) {
        if (host == null) return false;
        String h = host.toLowerCase(Locale.ROOT);
        boolean hit = false;
        while (h.indexOf('.') > 0) {
            if (allowed.contains(h)) return false;
            hit |= blocked.contains(h);
            h = h.substring(h.indexOf('.') + 1);
        }
        return hit;
    }
}
