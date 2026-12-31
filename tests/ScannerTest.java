import app.veyra.Scanner;

import java.io.*;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.channels.FileChannel;
import java.nio.file.*;
import java.util.zip.*;

public class ScannerTest {
    static byte[] zip(Object... nameThenBytes) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ZipOutputStream z = new ZipOutputStream(out);
        for (int i = 0; i < nameThenBytes.length; i += 2) {
            z.putNextEntry(new ZipEntry((String) nameThenBytes[i]));
            z.write((byte[]) nameThenBytes[i + 1]);
            z.closeEntry();
        }
        z.close();
        return out.toByteArray();
    }

    static Scanner.Report scan(byte[] data, String name, String url) throws IOException {
        Path p = Files.createTempFile("scan", ".bin");
        Files.write(p, data);
        try (FileChannel c = FileChannel.open(p)) {
            return Scanner.scan(c, name, url);
        } finally {
            Files.delete(p);
        }
    }

    static void expect(int level, String words, byte[] data, String name) throws IOException {
        Scanner.Report r = scan(data, name, "https://example.com/f");
        if (r.level != level || !r.findings.toString().contains(words))
            throw new AssertionError(name + ": level " + r.level + " " + r.findings);
    }

    public static void main(String[] args) throws IOException {
        byte[] text = "hello".getBytes();
        byte[] zeros = new byte[210 << 20];
        expect(Scanner.OK, "[]", text, "note.txt");
        expect(Scanner.OK, "[]", zip("a.txt", text, "dir/b.txt", text), "ok.zip");
        expect(Scanner.OK, "[]", zip("classes.dex", text, "lib/x.so", text), "app.apk");
        expect(Scanner.DANGER, "unpacks to", zip("z.bin", zeros), "bomb.zip");
        expect(Scanner.DANGER, "unpacks to", zip("inner.zip", zip("z.bin", zeros)), "nested.zip");

        // Lie about the unpacked size in both headers: only unpacking can catch it.
        byte[] lie = zip("z.bin", new byte[1 << 20]);
        ByteBuffer b = ByteBuffer.wrap(lie).order(ByteOrder.LITTLE_ENDIAN);
        int directory = b.getInt(lie.length - 22 + 16);
        b.putInt(directory + 24, 10);
        expect(Scanner.DANGER, "bigger than the archive claims", lie, "liar.zip");

        // Two directory records pointing at the same data.
        byte[] two = zip("a", new byte[5000], "b", new byte[5000]);
        b = ByteBuffer.wrap(two).order(ByteOrder.LITTLE_ENDIAN);
        directory = b.getInt(two.length - 22 + 16);
        b.putInt(directory + 47 + 42, 0);
        expect(Scanner.DANGER, "overlap", two, "overlap.zip");

        expect(Scanner.DANGER, "outside the folder", zip("../../evil.txt", text), "slip.zip");
        expect(Scanner.CAUTION, "program or script", zip("setup.exe", text), "tool.zip");
        expect(Scanner.CAUTION, "macros", zip("word/vbaProject.bin", text), "cv.docm");
        byte[] eicar = ("X5O!P%@AP[4\\PZX54(P^)7CC)7}$" + "EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*").getBytes();
        expect(Scanner.DANGER, "EICAR", eicar, "eicar.txt");
        expect(Scanner.DANGER, "EICAR", zip("t.txt", eicar), "eicar.zip");
        expect(Scanner.DANGER, "pretending", "MZ\u0090\u0000program".getBytes("ISO-8859-1"), "photo.jpg");
        expect(Scanner.DANGER, "Double extension", zip("classes.dex", text), "holiday.jpg.apk");
        expect(Scanner.DANGER, "real Android app", text, "game.apk");
        expect(Scanner.CAUTION, "scripts", "%PDF-1.7 << /S /JavaScript >>".getBytes(), "form.pdf");
        expect(Scanner.CAUTION, "can't look inside", text, "a.rar");

        Scanner.Report r = scan("abc".getBytes(), "a.txt", "http://example.com/a.txt");
        if (r.level != Scanner.CAUTION || !r.sha256.equals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"))
            throw new AssertionError("http/sha " + r.findings + r.sha256);
        System.out.println("Scanner tests passed");
    }
}
