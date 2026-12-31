package app.veyra;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.channels.FileChannel;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.zip.DataFormatException;
import java.util.zip.Inflater;

/**
 * On-device file safety check. It looks for known danger signs (zip bombs, disguised programs,
 * scripts in documents, the EICAR test virus). It is not a signature-based antivirus, so a clean
 * result means "no warning signs found", never "guaranteed safe".
 */
public final class Scanner {
    public static final int OK = 0, CAUTION = 1, DANGER = 2;

    public static final class Report {
        public int level = OK;
        public String sha256 = "";
        public final LinkedHashSet<String> findings = new LinkedHashSet<String>();

        void add(int severity, String text) {
            level = Math.max(level, severity);
            findings.add(text);
        }
    }

    /** Random access over a file or an in-memory nested archive. */
    interface Source {
        long size() throws IOException;

        /** Fills as much of b as possible from position p and returns the byte count. */
        int read(long p, byte[] b, int len) throws IOException;
    }

    private static Source of(final FileChannel c) {
        return new Source() {
            public long size() throws IOException {
                return c.size();
            }

            public int read(long p, byte[] b, int len) throws IOException {
                ByteBuffer buf = ByteBuffer.wrap(b, 0, len);
                while (buf.hasRemaining()) {
                    int n = c.read(buf, p + buf.position());
                    if (n < 0) break;
                }
                return buf.position();
            }
        };
    }

    private static Source of(final byte[] data) {
        return new Source() {
            public long size() {
                return data.length;
            }

            public int read(long p, byte[] b, int len) {
                int n = (int) Math.max(0, Math.min(len, data.length - p));
                if (n > 0) System.arraycopy(data, (int) p, b, 0, n);
                return n;
            }
        };
    }

    private static final long GB = 1L << 30, MB = 1L << 20;
    private static final int MAX_DEPTH = 3, NESTED_LIMIT = (int) (12 * MB);
    private static final String EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$" + "EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
    private static final String PROGRAMS = " apk apks xapk exe msi bat cmd scr com jar sh ps1 vbs js dex ";

    private long inflateBudget = 400 * MB; // caps the time spent verifying archives
    private final Report report = new Report();

    public static Report scan(FileChannel file, String name, String url) throws IOException {
        Scanner s = new Scanner();
        s.run(of(file), name == null ? "" : name, url);
        return s.report;
    }

    static String extension(String name) {
        int dot = name.lastIndexOf('.');
        return dot < 0 ? "" : name.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    private void run(Source src, String name, String url) throws IOException {
        if (url != null && url.startsWith("http://"))
            report.add(CAUTION, "Downloaded over an unencrypted connection, so it could have been changed on the way.");
        if (name.indexOf('\u202E') >= 0) report.add(DANGER, "The file name uses a hidden trick to disguise its real type.");
        String[] parts = name.toLowerCase(Locale.ROOT).split("\\.");
        if (parts.length > 2 && PROGRAMS.contains(" " + parts[parts.length - 1] + " ")
                && " jpg jpeg png gif pdf doc docx mp4 mp3 txt zip ".contains(" " + parts[parts.length - 2].trim() + " "))
            report.add(DANGER, "Double extension: it looks like a ." + parts[parts.length - 2] + " but is a program.");

        String ext = extension(name);
        byte[] head = new byte[8];
        int n = src.read(0, head, 8);
        boolean zip = n >= 4 && head[0] == 'P' && head[1] == 'K' && (head[2] == 3 || head[2] == 5);
        boolean windows = n >= 2 && head[0] == 'M' && head[1] == 'Z';
        boolean linux = n >= 4 && head[0] == 0x7f && head[1] == 'E' && head[2] == 'L' && head[3] == 'F';
        boolean dex = n >= 4 && head[0] == 'd' && head[1] == 'e' && head[2] == 'x' && head[3] == '\n';
        if ((windows || linux || dex) && " jpg jpeg png gif webp pdf mp4 mkv mp3 txt doc docx zip ".contains(" " + ext + " "))
            report.add(DANGER, "This is a program pretending to be a ." + ext + " file.");
        else if (windows) report.add(CAUTION, "Windows program. It won't run on this phone, but don't pass it on unless you trust it.");
        else if (linux || dex) report.add(CAUTION, "Contains program code.");
        if (ext.equals("apk") && !zip) report.add(DANGER, "Named .apk but isn't a real Android app.");

        boolean pdf = n >= 5 && new String(head, 0, 5, "ISO-8859-1").equals("%PDF-");
        hashAndSearch(src, pdf);

        if (zip) archive(src, 1, ext);
        else if (" zip apk jar ".contains(" " + ext + " ") && !ext.equals("apk"))
            report.add(CAUTION, "The file is damaged or is not really a ." + ext + ".");
        else if (" rar 7z gz xz bz2 tar tgz ".contains(" " + ext + " "))
            report.add(CAUTION, "Veyra can't look inside ." + ext + " archives, so its contents are unchecked.");
    }

    /** One pass for the fingerprint, the EICAR test string and active content in PDFs. */
    private void hashAndSearch(Source src, boolean pdf) throws IOException {
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[64 * 1024];
            String tail = "";
            long pos = 0;
            int n;
            while ((n = src.read(pos, buf, buf.length)) > 0) {
                sha.update(buf, 0, n);
                if (pos < 64 * MB) {
                    String text = tail + new String(buf, 0, n, "ISO-8859-1");
                    if (text.contains(EICAR)) report.add(DANGER, "Matches the EICAR antivirus test file.");
                    if (pdf && (text.contains("/JavaScript") || text.contains("/Launch")))
                        report.add(CAUTION, "This PDF contains scripts or can launch other programs.");
                    tail = text.substring(Math.max(0, text.length() - 80));
                }
                pos += n;
            }
            StringBuilder hex = new StringBuilder();
            for (byte b : sha.digest()) hex.append(String.format("%02x", b & 0xff));
            report.sha256 = hex.toString();
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
    }

    private static final class Entry {
        String name;
        int method, flags;
        long packed, size, offset;
    }

    private static ByteBuffer block(Source src, long pos, int len) throws IOException {
        byte[] b = new byte[len];
        int n = src.read(pos, b, len);
        return ByteBuffer.wrap(b, 0, n).slice().order(ByteOrder.LITTLE_ENDIAN);
    }

    /** Reads the zip's table of contents ourselves, so hostile values are seen, not trusted. */
    private List<Entry> entries(Source src) throws IOException {
        long size = src.size();
        int tailLen = (int) Math.min(size, 65557);
        ByteBuffer tail = block(src, size - tailLen, tailLen);
        int end = -1;
        for (int i = tail.limit() - 22; i >= 0; i--) {
            if (tail.getInt(i) == 0x06054b50) {
                end = i;
                break;
            }
        }
        if (end < 0) return null;
        long count = tail.getShort(end + 10) & 0xffff;
        long dirSize = tail.getInt(end + 12) & 0xffffffffL;
        long dirPos = tail.getInt(end + 16) & 0xffffffffL;
        long endAt = size - tailLen + end;
        if (count == 0xffff || dirPos == 0xffffffffL || dirSize == 0xffffffffL) { // zip64
            ByteBuffer locator = block(src, endAt - 20, 20);
            if (locator.limit() < 20 || locator.getInt(0) != 0x07064b50) return null;
            ByteBuffer z = block(src, locator.getLong(8), 56);
            if (z.limit() < 56 || z.getInt(0) != 0x06064b50) return null;
            count = z.getLong(32);
            dirSize = z.getLong(40);
            dirPos = z.getLong(48);
        }
        if (count > 100000 || dirSize > 16 * MB) {
            report.add(DANGER, "Possible zip bomb: an enormous number of files inside.");
            return new ArrayList<Entry>();
        }
        if (dirPos < 0 || dirSize < 0 || dirPos + dirSize > size) return null;
        ByteBuffer d = block(src, dirPos, (int) dirSize);
        List<Entry> list = new ArrayList<Entry>();
        int p = 0;
        while (p + 46 <= d.limit() && d.getInt(p) == 0x02014b50) {
            Entry e = new Entry();
            e.flags = d.getShort(p + 8) & 0xffff;
            e.method = d.getShort(p + 10) & 0xffff;
            e.packed = d.getInt(p + 20) & 0xffffffffL;
            e.size = d.getInt(p + 24) & 0xffffffffL;
            int nameLen = d.getShort(p + 28) & 0xffff, extraLen = d.getShort(p + 30) & 0xffff, commentLen = d.getShort(p + 32) & 0xffff;
            e.offset = d.getInt(p + 42) & 0xffffffffL;
            if (p + 46 + nameLen + extraLen > d.limit()) return null;
            byte[] raw = new byte[nameLen];
            for (int i = 0; i < nameLen; i++) raw[i] = d.get(p + 46 + i);
            e.name = new String(raw, "UTF-8");
            int x = p + 46 + nameLen, stop = x + extraLen;
            while (x + 4 <= stop) {
                int id = d.getShort(x) & 0xffff, len = d.getShort(x + 2) & 0xffff, v = x + 4;
                if (id == 1 && v + len <= stop) { // zip64 sizes, present only for saturated fields
                    if (e.size == 0xffffffffL && v + 8 <= x + 4 + len) { e.size = d.getLong(v); v += 8; }
                    if (e.packed == 0xffffffffL && v + 8 <= x + 4 + len) { e.packed = d.getLong(v); v += 8; }
                    if (e.offset == 0xffffffffL && v + 8 <= x + 4 + len) e.offset = d.getLong(v);
                }
                x += 4 + len;
            }
            list.add(e);
            p += 46 + nameLen + extraLen + commentLen;
        }
        return list.size() == count ? list : null;
    }

    private void archive(Source src, int depth, String ext) throws IOException {
        List<Entry> list = entries(src);
        if (list == null) {
            report.add(CAUTION, "The archive is damaged or unusual, so it couldn't be fully checked.");
            return;
        }
        boolean app = ext.equals("apk") || ext.equals("jar") || ext.equals("xapk") || ext.equals("apks");
        boolean office = " docx docm xlsx xlsm pptx pptm ".contains(" " + ext + " ");
        Collections.sort(list, new Comparator<Entry>() {
            public int compare(Entry a, Entry b) {
                return a.offset < b.offset ? -1 : a.offset > b.offset ? 1 : 0;
            }
        });
        long total = 0, packed = 0, previousEnd = 0;
        for (Entry e : list) {
            if (e.offset < previousEnd) report.add(DANGER, "Possible zip bomb: files inside overlap each other.");
            previousEnd = e.offset + 30 + e.name.length() + e.packed;
            total += Math.min(Math.max(e.size, 0), 1L << 50);
            packed += Math.max(e.packed, 0);
        }
        if (total > 4 * GB || (total > 200 * MB && total / Math.max(1, packed) > 100))
            report.add(DANGER, "Possible zip bomb: it unpacks to " + human(total) + " from " + human(packed) + ".");
        if (list.size() > 50000) report.add(CAUTION, "Contains a very large number of files (" + list.size() + ").");

        for (Entry e : list) {
            String lower = e.name.toLowerCase(Locale.ROOT), inner = extension(lower);
            if (lower.startsWith("/") || lower.equals("..") || lower.startsWith("../") || lower.contains("/../"))
                report.add(DANGER, "Contains paths that try to write outside the folder it is unpacked into.");
            if ((e.flags & 1) != 0) {
                report.add(CAUTION, "Has password-protected files that can't be checked.");
                continue;
            }
            if (office && lower.endsWith("vbaproject.bin")) report.add(CAUTION, "This Office document contains macros.");
            if (!app && !office && PROGRAMS.contains(" " + inner + " ")) report.add(CAUTION, "Contains a program or script: " + shorten(e.name));
            boolean nested = " zip jar apk ".contains(" " + inner + " ");
            byte[] content = verify(src, e, nested && depth < MAX_DEPTH);
            if (nested) {
                if (content != null) archive(of(content), depth + 1, inner);
                else report.add(CAUTION, "Has archives inside that were too large or deep to check.");
            }
            if (report.level == DANGER) return; // one proof is enough
        }
    }

    /** Unpacks an entry to confirm its declared size, returning the bytes when asked and small. */
    private byte[] verify(Source src, Entry e, boolean keep) throws IOException {
        ByteBuffer local = block(src, e.offset, 30);
        if (local.limit() < 30 || local.getInt(0) != 0x04034b50) return null;
        long pos = e.offset + 30 + (local.getShort(26) & 0xffff) + (local.getShort(28) & 0xffff);
        ByteArrayOutputStream kept = keep && e.size <= NESTED_LIMIT ? new ByteArrayOutputStream() : null;
        byte[] in = new byte[32 * 1024];
        if (e.method == 0) {
            if (kept == null || e.packed > NESTED_LIMIT) return null;
            byte[] all = new byte[(int) e.packed];
            return src.read(pos, all, all.length) == all.length ? all : null;
        }
        if (e.method != 8) {
            report.add(CAUTION, "Uses an unusual compression method that can't be checked.");
            return null;
        }
        Inflater inflater = new Inflater(true);
        try {
            byte[] out = new byte[64 * 1024];
            long left = e.packed, made = 0;
            String seen = "";
            while (!inflater.finished()) {
                if (inflateBudget <= 0) {
                    report.add(CAUTION, "Too large to unpack completely, so only part was verified.");
                    return null;
                }
                if (inflater.needsInput()) {
                    int n = src.read(pos, in, (int) Math.min(in.length, left));
                    if (n <= 0) break;
                    inflater.setInput(in, 0, n);
                    pos += n;
                    left -= n;
                }
                int got = inflater.inflate(out);
                if (got == 0 && (inflater.needsDictionary())) break;
                made += got;
                inflateBudget -= got;
                if (made > e.size) {
                    report.add(DANGER, "Possible zip bomb: a file inside is bigger than the archive claims.");
                    return null;
                }
                if (kept != null) kept.write(out, 0, got);
                if (made <= MB) { // the test virus is tiny, so the start of each file is enough
                    String part = seen + new String(out, 0, got, "ISO-8859-1");
                    if (part.contains(EICAR)) report.add(DANGER, "Matches the EICAR antivirus test file.");
                    seen = part.substring(Math.max(0, part.length() - 80));
                }
            }
        } catch (DataFormatException bad) {
            report.add(CAUTION, "The archive is damaged, so it couldn't be fully checked.");
            return null;
        } finally {
            inflater.end();
        }
        return kept == null ? null : kept.toByteArray();
    }

    private static String shorten(String s) {
        return s.length() > 60 ? "…" + s.substring(s.length() - 59) : s;
    }

    public static String human(long bytes) {
        if (bytes < 1024) return bytes + " B";
        String[] units = {"KB", "MB", "GB", "TB", "PB"};
        double v = bytes;
        int u = -1;
        do {
            v /= 1024;
            u++;
        } while (v >= 1024 && u < units.length - 1);
        return String.format(Locale.ROOT, "%.1f %s", v, units[u]);
    }
}
