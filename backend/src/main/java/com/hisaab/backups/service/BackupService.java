package com.hisaab.backups.service;

import com.hisaab.backups.dto.BackupResponse;
import com.hisaab.backups.dto.BackupStatusResponse;
import com.hisaab.settings.model.Feature;
import com.hisaab.common.util.Money;
import com.hisaab.settings.service.FeatureService;
import com.hisaab.settings.service.SettingsService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import com.hisaab.common.exception.BadRequestException;
import com.hisaab.common.exception.NotFoundException;
import java.io.*;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.zip.ZipInputStream;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Automatic backups: one zip per run with the whole database (pg_dump, plain SQL) and every saved statement PDF,
 * plus a RESTORE.txt. Runs nightly (BACKUP_CRON), keeps the newest BACKUP_KEEP, and can be run on demand.
 */
@Service
public class BackupService {
    private static final Logger log = LoggerFactory.getLogger(BackupService.class);
    private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyy-MM-dd-HHmmss");
    static final String PREFIX = "hisaab-";

    private final FeatureService features;
    private final SettingsService settings;
    private final Path dir;
    private final Path storage;
    private final int keep;
    private final String pgDump;
    private final String dbUrl, dbUser, dbPassword;

    public BackupService(FeatureService features, SettingsService settings,
                         @Value("${app.backup.dir:./backups}") String dir,
                         @Value("${app.storage.dir:./data}") String storage,
                         @Value("${app.backup.keep:14}") int keep,
                         @Value("${app.backup.pg-dump:pg_dump}") String pgDump,
                         @Value("${spring.datasource.url}") String dbUrl,
                         @Value("${spring.datasource.username:}") String dbUser,
                         @Value("${spring.datasource.password:}") String dbPassword) {
        this.features = features;
        this.settings = settings;
        this.dir = Path.of(dir).toAbsolutePath().normalize();
        this.storage = Path.of(storage).toAbsolutePath().normalize();
        this.keep = Math.max(1, keep);
        this.pgDump = pgDump;
        this.dbUrl = dbUrl;
        this.dbUser = dbUser;
        this.dbPassword = dbPassword;
    }

    @Scheduled(cron = "${app.backup.cron:0 30 3 * * *}")   // your time zone (TZ)
    public void nightly() {
        if (!features.on(Feature.BACKUPS)) return;
        try {
            run();
        } catch (IOException | RuntimeException e) {
            // run() has already logged it and recorded it for Settings
        }
    }

    /** Makes a backup now, then trims old ones. Synchronized: never two at once. */
    public synchronized BackupResponse run() throws IOException {
        Files.createDirectories(dir);
        String name = PREFIX + LocalDateTime.now(Money.ZONE).format(STAMP) + ".zip";
        Path tmp = dir.resolve(name + ".part");
        try {
            try (ZipOutputStream zip = new ZipOutputStream(new BufferedOutputStream(Files.newOutputStream(tmp)))) {
                zip.putNextEntry(new ZipEntry("database.sql"));
                dumpDatabase(zip);
                zip.closeEntry();
                addFiles(zip, storage.resolve("statements"), "files/statements/");
                zip.putNextEntry(new ZipEntry("RESTORE.txt"));
                zip.write(restoreNote().getBytes(StandardCharsets.UTF_8));
                zip.closeEntry();
            }
            verify(tmp);
            Path target = dir.resolve(name);
            if (Files.exists(target)) throw new IOException("A backup already exists for this second. Try again.");
            Files.move(tmp, target, StandardCopyOption.ATOMIC_MOVE);
            settings.set("backup.lastOk", Instant.now().toString());
            settings.set("backup.lastError", "");
            trim();
            long size = Files.size(target);
            log.info("Backup written: {} ({} KB)", target, size / 1024);
            return new BackupResponse(name, size, Instant.now());
        } catch (IOException | RuntimeException e) {
            Files.deleteIfExists(tmp);
            settings.set("backup.lastError", e.getMessage() == null ? e.toString() : e.getMessage());
            settings.set("backup.lastErrorAt", Instant.now().toString());
            log.error("Backup failed: {}", e.toString());
            throw e;
        }
    }

    private void dumpDatabase(OutputStream out) throws IOException {
        URI u = URI.create(dbUrl.replaceFirst("^jdbc:", ""));
        String db = u.getPath().replaceFirst("^/", "");
        List<String> cmd = new ArrayList<>(List.of(pgDump, "--no-owner", "--no-acl", "--clean", "--if-exists",
                "-h", u.getHost() == null ? "localhost" : u.getHost(), "-p", String.valueOf(u.getPort() > 0 ? u.getPort() : 5432)));
        if (dbUser != null && !dbUser.isBlank()) cmd.addAll(List.of("-U", dbUser));
        cmd.add(db);
        ProcessBuilder pb = new ProcessBuilder(cmd);
        if (dbPassword != null && !dbPassword.isBlank()) pb.environment().put("PGPASSWORD", dbPassword);
        Process p;
        try {
            p = pb.start();
        } catch (IOException e) {
            throw new IOException("Couldn't run pg_dump (" + pgDump + "): " + e.getMessage());
        }
        copyDump(p, out, TimeUnit.MINUTES.toMillis(10));
    }

    static void copyDump(Process p, OutputStream out, long timeoutMillis) throws IOException {
        // pg_dump can stall before closing stdout. Start the deadline before reading a single byte.
        AtomicBoolean timedOut = new AtomicBoolean();
        Thread watchdog = Thread.ofVirtual().start(() -> {
            try {
                if (!p.waitFor(timeoutMillis, TimeUnit.MILLISECONDS)) {
                    timedOut.set(true);
                    p.destroyForcibly().waitFor();
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        ByteArrayOutputStream err = new ByteArrayOutputStream();
        Thread drain = Thread.ofVirtual().start(() -> {
            try (InputStream es = p.getErrorStream()) {
                es.transferTo(err);
            } catch (IOException e) {
                log.debug("Error stream closed while stopping pg_dump", e);
            }
        });
        try (InputStream in = p.getInputStream()) {
            long bytes = in.transferTo(out);
            watchdog.join();
            drain.join();
            if (timedOut.get()) throw new IOException("pg_dump timed out");
            if (p.exitValue() != 0) throw new IOException("pg_dump failed: " + err.toString(StandardCharsets.UTF_8).trim());
            if (bytes == 0) throw new IOException("pg_dump returned an empty database backup");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException("Backup interrupted", e);
        } finally {
            if (p.isAlive()) p.destroyForcibly();
            watchdog.interrupt();
        }
    }

    /** Read every entry to verify its checksum before replacing or rotating any backups. */
    static void verify(Path file) throws IOException {
        boolean database = false, instructions = false;
        try (var zip = new ZipInputStream(new BufferedInputStream(Files.newInputStream(file)))) {
            for (ZipEntry entry; (entry = zip.getNextEntry()) != null;) {
                long size = zip.transferTo(OutputStream.nullOutputStream());
                if (entry.getName().equals("database.sql")) database = size > 0;
                if (entry.getName().equals("RESTORE.txt")) instructions = size > 0;
            }
        }
        if (!database || !instructions) throw new IOException("Backup is incomplete");
    }

    private static void addFiles(ZipOutputStream zip, Path root, String prefix) throws IOException {
        if (!Files.isDirectory(root)) return;
        try (Stream<Path> files = Files.walk(root)) {
            for (Path path : files.filter(Files::isRegularFile).sorted().toList()) {
                zip.putNextEntry(new ZipEntry(prefix + root.relativize(path).toString().replace('\\', '/')));
                Files.copy(path, zip);
                zip.closeEntry();
            }
        }
    }

    private static String restoreNote() {
        return """
                Hisaab backup
                ====================
                database.sql        the whole database (plain SQL; it drops and recreates every table)
                files/statements/   saved statement PDFs

                Restore with Docker (from the folder with compose.yaml):
                  docker compose stop app
                  unzip hisaab-<date>.zip -d restore
                  docker compose exec -T db psql -U hisaab -d hisaab < restore/database.sql
                  docker compose cp restore/files/. app:/data/
                  docker compose start app
                """;
    }

    private void trim() throws IOException {
        List<Path> all = list().stream().map(b -> dir.resolve(b.file())).toList();
        for (int i = keep; i < all.size(); i++) Files.deleteIfExists(all.get(i));
    }

    /** Newest first. */
    public List<BackupResponse> list() throws IOException {
        if (!Files.isDirectory(dir)) return List.of();
        try (Stream<Path> s = Files.list(dir)) {
            return s.filter(p -> p.getFileName().toString().startsWith(PREFIX) && p.getFileName().toString().endsWith(".zip"))
                    .map(p -> {
                        try {
                            return new BackupResponse(p.getFileName().toString(), Files.size(p), Files.getLastModifiedTime(p).toInstant());
                        } catch (IOException e) {
                            return null;
                        }
                    })
                    .filter(Objects::nonNull)
                    .sorted(Comparator.comparing(BackupResponse::file).reversed())
                    .toList();
        }
    }

    public Path file(String name) {
        if (!name.matches(PREFIX + "[0-9-]+\\.zip")) throw new BadRequestException("Not a backup file");
        Path path = dir.resolve(name).normalize();
        if (!path.startsWith(dir) || !Files.isRegularFile(path)) throw new NotFoundException("Backup not found");
        return path;
    }

    public BackupStatusResponse status() throws IOException {
        Instant ok = settings.get("backup.lastOk").filter(s -> !s.isBlank()).map(Instant::parse).orElse(null);
        String err = settings.get("backup.lastError").filter(s -> !s.isBlank()).orElse(null);
        Instant errAt = err == null ? null : settings.get("backup.lastErrorAt").filter(s -> !s.isBlank()).map(Instant::parse).orElse(null);
        boolean on = features.on(Feature.BACKUPS);
        boolean stale = on && (ok == null || ok.isBefore(Instant.now().minusSeconds(48 * 3600)));
        return new BackupStatusResponse(on, dir.toString(), keep, ok, err, errAt, stale, list());
    }

    /** True when Home should nag: the feature is on and the last run failed or nothing succeeded in two days. */
    public boolean needsAttention() {
        try {
            BackupStatusResponse backupStatus = status();
            boolean failedLast = backupStatus.lastError() != null && (backupStatus.lastOk() == null || (backupStatus.lastErrorAt() != null && backupStatus.lastErrorAt().isAfter(backupStatus.lastOk())));
            return backupStatus.enabled() && (failedLast || (backupStatus.stale() && backupStatus.lastOk() != null));
        } catch (IOException e) {
            return true;
        }
    }
}
